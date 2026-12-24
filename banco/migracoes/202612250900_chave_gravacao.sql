-- Multiplica 42: a mesma gravação não grava 2 vezes (defeito B1).
-- A tela manda 1 UUID novo por ação no cabeçalho x-multiplica-chave. A 2ª chamada com a mesma chave, da mesma sessão
-- (ou da mesma origem, no convite público), em 24 horas, não grava e responde gravacao_repetida.
-- Sem o cabeçalho, tudo segue como antes. A chave entra na mesma transação da gravação: se a gravação falha, a chave
-- sai junto e a tela pode repetir. 2 chamadas ao mesmo tempo: a 2ª espera a 1ª terminar.
-- 1 lugar só: conta_atual, por onde toda função com login passa. As 2 públicas que gravam cadastro chamam direto.

create table multiplica.gravacao_chave (
  chave_hash text not null check (chave_hash ~ '^[0-9a-f]{64}$'),
  dono text not null check (dono ~ '^[0-9a-f]{64}$'),   -- hash da sessão ou da origem; nunca o valor
  quando timestamptz not null default now(),
  primary key (chave_hash, dono)
);
create index gravacao_chave_quando_idx on multiplica.gravacao_chave (quando);
alter table multiplica.gravacao_chave enable row level security;
revoke all on multiplica.gravacao_chave from public, anon, authenticated;

-- Hash da chave do cabeçalho; nulo sem o cabeçalho. Chave fora do formato UUID é erro da tela, com código próprio.
create or replace function multiplica.chave_cabecalho()
returns text language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  h jsonb;
  k text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  k := lower(btrim(h ->> 'x-multiplica-chave'));
  if coalesce(k, '') = '' then
    return null;
  end if;
  if k !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    perform erro('chave_invalida', 'A chave da gravação veio fora do formato. Atualize a página e tente de novo.');
  end if;
  return encode(extensions.digest('multiplica|chave|' || k, 'sha256'), 'hex');
end $$;

-- Verdadeiro quando esta chave já gravou para este dono nas últimas 24 horas. Senão, guarda a chave.
-- Funções que chamam outras passam aqui mais de 1 vez na mesma transação: a marca local evita recusar a si mesma.
create or replace function multiplica.chave_repetida(p_dono text)
returns boolean language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  k text := chave_cabecalho();
  n integer;
begin
  if k is null or p_dono is null or current_setting('transaction_read_only') = 'on'
     or current_setting('multiplica.chave_vista', true) = k || p_dono then
    return false;
  end if;
  insert into gravacao_chave (chave_hash, dono) values (k, p_dono)
  on conflict (chave_hash, dono) do update set quando = now() where gravacao_chave.quando < now() - interval '24 hours';
  get diagnostics n = row_count;
  if n = 0 then
    return true;
  end if;
  perform set_config('multiplica.chave_vista', k || p_dono, true);
  if random() < 0.01 then
    delete from gravacao_chave where quando < now() - interval '24 hours';
  end if;
  return false;
end $$;

create or replace function multiplica.exigir_chave(p_dono text)
returns void language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
begin
  if chave_repetida(p_dono) then
    perform erro('gravacao_repetida', 'Esta gravação já foi feita. Atualize a tela para ver o resultado.');
  end if;
end $$;

-- Solta a chave quando a função pública responde sem gravar: a pessoa corrige o dado e repete.
create or replace function multiplica.chave_soltar(p_dono text)
returns void language sql volatile
set search_path = multiplica, extensions, pg_temp
as $$
  delete from gravacao_chave where chave_hash = chave_cabecalho() and dono = p_dono;
$$;

CREATE OR REPLACE FUNCTION multiplica.conta_atual(p_aceita_troca boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  th text := sessao_cabecalho();
  v_conta uuid;
  v_usada timestamptz;
  v_trocar boolean;
begin
  if th is null then
    perform erro('sessao_invalida', 'Entre de novo com o seu e-mail e a sua senha.');
  end if;
  select s.conta_id, s.usada_em, c.trocar_senha into v_conta, v_usada, v_trocar
    from sessao s join conta c on c.id = s.conta_id
   where s.token_hash = th and s.encerrada_em is null and s.expira_em > now()
     and s.usada_em > now() - interval '12 hours' and c.ativo;
  if v_conta is null then
    perform erro('sessao_invalida', 'Entre de novo com o seu e-mail e a sua senha.');
  end if;
  if v_trocar and not coalesce(p_aceita_troca, false) then
    perform erro('trocar_senha', 'Troque a senha inicial antes de continuar.');
  end if;
  if v_usada < now() - interval '1 minute' and current_setting('transaction_read_only') <> 'on' then
    update sessao set usada_em = now() where token_hash = th;
  end if;
  perform exigir_chave(th);
  return v_conta;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.convite_cadastrar(p_slug text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  l link;
  c campanha;
  d jsonb := coalesce(p_dados, '{}');
  campos text[];
  cel text;
  existe record;
  indicador uuid;
  cpf_cifrado bytea;
  cpf_hash text;
  nova pessoa;
  r jsonb;
  t text;
  meu_slug text;
  h text := origem_hash();
  cod text;
  msg text;
  restricao text;
  repetida boolean;
begin
  if not limite('convite_cadastrar', 20) then
    return falha_muitas();
  end if;
  begin
    l := link_ativo(p_slug);
    if l.tipo = 'candidatura' then
      perform erro('link_de_candidatura', 'Este convite é para candidaturas. Entre pela área de acesso.');
    end if;
    select * into c from campanha where id = l.campanha_id;
    campos := c.campos_cadastro;
    if jsonb_typeof(d) <> 'object' then
      perform erro('dados_invalidos', 'Dados do cadastro em formato inválido.');
    end if;
    if coalesce(d -> 'consentimentos' ->> 'cadastro', 'false') <> 'true' then
      perform erro('consentimento_obrigatorio', 'Para entrar na rede, marque a autorização do cadastro.');
    end if;
    if coalesce(d ->> 'municipio', '') = '' then
      perform erro('municipio_vazio', 'Escolha a cidade na lista.');
    end if;
    if d ? 'segmento' and 'segmento' = any (campos) and coalesce(d ->> 'segmento', '') <> ''
       and not exists (select 1 from segmento where chave = d ->> 'segmento') then
      perform erro('segmento_invalido', 'Escolha a área de atuação na lista.');
    end if;

    cel := norm_celular(coalesce(d ->> 'pais', 'BR'), d ->> 'celular');
    repetida := chave_repetida(h);
    -- Celular já cadastrado: o link de quem já está só volta quando o primeiro nome também bate.
    -- Só o celular não basta: ninguém descobre o nome nem o link de outra pessoa pelo número.
    select p.id, p.removido_em, p.nome, k.slug, k.ativo into existe
      from pessoa p left join link k on k.dono_pessoa = p.id and k.tipo = 'pessoal'
     where p.campanha_id = c.id and p.celular_e164 = cel;
    if existe.id is not null then
      if not repetida then
        perform chave_soltar(h);
      end if;
      if existe.removido_em is null and existe.ativo
         and primeiro_nome(existe.nome) = primeiro_nome(d ->> 'nome') and primeiro_nome(d ->> 'nome') <> '' then
        return falha(case when repetida then 'gravacao_repetida' else 'celular_ja_na_rede' end,
                     case when repetida then 'O seu cadastro já foi feito.'
                          else 'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.' end,
                     jsonb_build_object('link', existe.slug));
      end if;
      return falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.');
    end if;

    if repetida then
      return falha('gravacao_repetida', 'Este cadastro já foi enviado.');
    end if;

    indicador := coalesce(l.dono_pessoa,
      (select id from pessoa where campanha_id = c.id and papel = 'candidato' and removido_em is null
        order by entrada_em limit 1));
    if 'cpf' = any (campos) and coalesce(d ->> 'cpf', '') <> '' then
      select x.cifrado, x.hash into cpf_cifrado, cpf_hash from cpf_proteger(d ->> 'cpf') x;
    end if;

    insert into pessoa (campanha_id, nome, nome_exibicao, pais_iso2, celular_e164, email, cpf_cifrado, cpf_hash, nascimento, segmento,
                        cep, logradouro, numero, sem_numero, complemento, bairro, municipio_cod,
                        titulo_eleitor, zona, secao, papel, indicado_por, canal, link_slug)
    values (c.id, d ->> 'nome', d ->> 'nome_exibicao', coalesce(d ->> 'pais', 'BR'), cel,
            case when 'email' = any (campos) then d ->> 'email' end,
            cpf_cifrado, cpf_hash,
            case when 'nascimento' = any (campos) then nullif(d ->> 'nascimento', '')::date end,
            case when 'segmento' = any (campos) then nullif(d ->> 'segmento', '') end,
            case when 'endereco' = any (campos) then d ->> 'cep' end,
            case when 'endereco' = any (campos) then d ->> 'logradouro' end,
            case when 'endereco' = any (campos) then d ->> 'numero' end,
            case when 'endereco' = any (campos) then coalesce((d ->> 'sem_numero')::boolean, false) else false end,
            case when 'endereco' = any (campos) then d ->> 'complemento' end,
            case when 'endereco' = any (campos) then d ->> 'bairro' end,
            d ->> 'municipio',
            case when 'titulo' = any (campos) then d ->> 'titulo_eleitor' end,
            case when 'titulo' = any (campos) then d ->> 'zona' end,
            case when 'titulo' = any (campos) then d ->> 'secao' end,
            'apoiador', indicador,
            case when d ->> 'canal' in ('link', 'qr') then d ->> 'canal' else 'link' end,
            l.slug)
    returning * into nova;

    if 'redes' = any (campos) and jsonb_typeof(d -> 'redes') = 'array' then
      if jsonb_array_length(d -> 'redes') > 9 then
        perform erro('redes_demais', 'Informe até 9 redes sociais.');
      end if;
      for r in select * from jsonb_array_elements(d -> 'redes') loop
        insert into pessoa_rede (pessoa_id, rede, identificador) values (nova.id, r ->> 'rede', r ->> 'conta');
      end loop;
    end if;

    -- O consentimento "organizacao" deixou de existir como trava (seção 8.6): a organização vê sempre.
    foreach t in array array['cadastro', 'mensagens'] loop
      if coalesce(d -> 'consentimentos' ->> t, 'false') = 'true' then
        insert into consentimento (pessoa_id, tipo, termo_versao, link_slug, origem_hash)
        values (nova.id, t, termo_vigente(t), l.slug, h);
      end if;
    end loop;

    select slug into meu_slug from link where dono_pessoa = nova.id and tipo = 'pessoal';
    return jsonb_build_object('ok', true, 'slug', meu_slug, 'nome', nome_mostrar(nova.nome, nova.nome_exibicao), 'nivel', nova.nivel,
                              'situacao', nova.situacao);
  exception
    when sqlstate 'P0001' then
      get stacked diagnostics cod = message_text, msg = pg_exception_detail;
      return falha(cod, msg);
    when unique_violation then
      get stacked diagnostics restricao = constraint_name;
      return case restricao
        when 'pessoa_celular_unico' then falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.')
        when 'pessoa_email_unico' then falha('email_ja_na_rede', 'Este e-mail já está no cadastro de outra pessoa.')
        when 'pessoa_cpf_unico' then falha('cpf_ja_na_rede', 'Este CPF já está no cadastro de outra pessoa.')
        when 'pessoa_rede_unica' then falha('rede_ja_na_rede', 'Esta conta de rede social já está no cadastro de outra pessoa.')
        when 'pessoa_rede_uma_por_rede' then falha('rede_repetida', 'Informe 1 conta por rede social.')
        else falha('dado_repetido', 'Um dado já está no cadastro de outra pessoa.') end;
    when invalid_datetime_format or datetime_field_overflow then
      return falha('nascimento_invalido', 'Confira a data de nascimento.');
    when invalid_text_representation then
      return falha('dados_invalidos', 'Um campo veio em formato inválido.');
    when foreign_key_violation then
      get stacked diagnostics restricao = constraint_name;
      return case
        when restricao like '%municipio%' then falha('municipio_invalido', 'Escolha a cidade na lista.')
        when restricao like '%pais%' then falha('pais_invalido', 'Escolha o país do celular na lista.')
        when restricao like '%rede%' then falha('rede_invalida', 'Escolha a rede social na lista.')
        else falha('dados_invalidos', 'Um campo veio fora da lista.') end;
    when check_violation or not_null_violation then
      get stacked diagnostics restricao = constraint_name;
      return falha('dados_invalidos', 'Um campo veio fora do formato.', jsonb_build_object('campo', restricao));
  end;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.titular_pedir(p_slug text, p_pais text, p_celular text, p_tipo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  v_tipo text := lower(btrim(coalesce(p_tipo, '')));
  cel text;
  l link;
  p pessoa;
  novo uuid;
  h text := origem_hash();
  resposta jsonb;
begin
  if not limite('titular_pedir', 10) then
    return falha_muitas();
  end if;
  -- A organização vê o cadastro sempre (seção 8.6). O pedido antigo devolve erro com código estável.
  if v_tipo = 'revogar_organizacao' then
    return falha('tipo_indisponivel', 'A organização da candidatura vê o cadastro, como diz o convite. Para sair, peça a exclusão do cadastro.');
  end if;
  if v_tipo not in ('excluir', 'parar_mensagens') then
    return falha('tipo_invalido', 'Escolha o pedido: excluir o cadastro ou parar as mensagens.');
  end if;
  begin
    perform exigir_chave(h);
  exception when sqlstate 'P0001' then
    return falha(sqlerrm, case sqlerrm when 'gravacao_repetida' then 'Este pedido já foi enviado.'
                                       else 'Atualize a página e tente de novo.' end);
  end;
  resposta := jsonb_build_object('ok', true, 'tipo', v_tipo, 'mensagem',
    case v_tipo
      when 'excluir' then 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, a campanha apaga os seus dados em até 48 horas.'
      when 'parar_mensagens' then 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, as mensagens param a partir de agora.'
      else 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, a organização deixa de ver os seus dados a partir de agora.'
    end);

  begin
    cel := norm_celular(p_pais, p_celular);
  exception when sqlstate 'P0001' then
    cel := null;
  end;
  select * into l from link where slug = lower(btrim(coalesce(p_slug, ''))) and tipo = 'pessoal';
  if l.slug is not null then
    select * into p from pessoa where id = l.dono_pessoa;
  end if;
  if p.id is null or cel is null or p.celular_e164 is distinct from cel then
    perform auditar(null, l.campanha_id, null, 'titular_pedir_sem_par', 'pedido_titular', null,
                    jsonb_build_object('tipo', v_tipo));
    return resposta;
  end if;

  if v_tipo = 'excluir' then
    select t.id into novo from pedido_titular t
     where t.pessoa_id = p.id and t.tipo = 'excluir' and t.atendido_em is null;
    if novo is null then
      insert into pedido_titular (campanha_id, pessoa_id, tipo, origem_hash)
      values (p.campanha_id, p.id, 'excluir', h) returning id into novo;
    end if;
  else
    update consentimento k set revogado_em = now()
     where k.pessoa_id = p.id and k.revogado_em is null
       and k.tipo = case v_tipo when 'parar_mensagens' then 'mensagens' else 'organizacao' end;
    insert into pedido_titular (campanha_id, pessoa_id, tipo, origem_hash, atendido_em)
    values (p.campanha_id, p.id, v_tipo, h, now()) returning id into novo;
  end if;
  perform auditar(null, p.campanha_id, null, 'titular_pedir', 'pedido_titular', novo::text,
                  jsonb_build_object('tipo', v_tipo, 'pessoa', p.id));
  return resposta;
end $function$;

revoke execute on function multiplica.chave_cabecalho(),
  multiplica.chave_repetida(text),
  multiplica.exigir_chave(text),
  multiplica.chave_soltar(text)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
