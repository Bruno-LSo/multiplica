-- Multiplica 11: as 4 funções públicas (sem login). security definer, search_path fixo.
-- Resposta sempre em jsonb: {"ok": true, ...} ou {"ok": false, "erro": código estável, "mensagem": texto em português}.
-- O erro volta como resposta, não como exceção, para o limite de tentativas ficar gravado.
-- Chamar por POST (supabase-js rpc): convite_abrir e convite_cadastrar gravam.

-- Origem da requisição pelo cabeçalho do PostgREST. Guarda só o hash.
create or replace function multiplica.origem_hash()
returns text language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  h jsonb;
  ip text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  ip := coalesce(nullif(btrim(h ->> 'cf-connecting-ip'), ''),
                 nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''),
                 nullif(btrim(h ->> 'x-real-ip'), ''),
                 'sem-origem');
  return encode(extensions.digest('multiplica|' || ip, 'sha256'), 'hex');
end $$;

-- Soma 1 tentativa na janela de 10 minutos. Devolve falso quando passa do máximo.
create or replace function multiplica.limite(p_funcao text, p_maximo integer)
returns boolean language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  q integer;
begin
  insert into tentativa (origem_hash, funcao, janela, quantas)
  values (origem_hash(), p_funcao, date_bin('10 minutes', now(), timestamptz '2000-01-01'), 1)
  on conflict (origem_hash, funcao, janela) do update set quantas = tentativa.quantas + 1
  returning quantas into q;
  if random() < 0.01 then
    delete from tentativa where janela < now() - interval '1 day';
  end if;
  return q <= p_maximo;
end $$;

create or replace function multiplica.falha(p_codigo text, p_mensagem text, p_extra jsonb default '{}')
returns jsonb language sql immutable
set search_path = pg_catalog
as $$ select jsonb_build_object('ok', false, 'erro', p_codigo, 'mensagem', p_mensagem) || coalesce(p_extra, '{}') $$;

create or replace function multiplica.falha_muitas()
returns jsonb language sql immutable
set search_path = multiplica, pg_temp
as $$ select falha('muitas_tentativas', 'Muitas tentativas a partir desta conexão. Espere 10 minutos e tente de novo.') $$;

-- Link de convite pronto para uso, ou erro claro.
create or replace function multiplica.link_ativo(p_slug text)
returns multiplica.link language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  l link;
  sit text;
begin
  select * into l from link where slug = lower(btrim(coalesce(p_slug, '')));
  if l.slug is null then
    perform erro('slug_nao_existe', 'Este convite não existe. Confira o endereço.');
  end if;
  if not l.ativo then
    perform erro('link_inativo', 'Este convite foi desativado. Peça um novo a quem chamou você.');
  end if;
  if l.validade is not null and l.validade < now() then
    perform erro('link_vencido', 'Este convite venceu. Peça um novo a quem chamou você.');
  end if;
  if l.campanha_id is not null then
    select situacao into sit from campanha where id = l.campanha_id;
    if sit <> 'ativa' then
      perform erro('campanha_inativa', 'Esta candidatura não recebe cadastros agora.');
    end if;
  elsif not exists (select 1 from organizacao where id = l.organizacao_id and ativo) then
    perform erro('link_inativo', 'Este convite foi desativado.');
  end if;
  return l;
end $$;

-- Versão vigente do termo de cada finalidade.
create or replace function multiplica.termo_vigente(p_tipo text)
returns smallint language sql stable
set search_path = multiplica, pg_temp
as $$ select max(versao) from termo where tipo = p_tipo and vigente_desde <= now() $$;

-- A campanha está sob alguma organização ativa? Só então o consentimento "organizacao" é oferecido.
create or replace function multiplica.campanha_tem_organizacao(p_campanha uuid)
returns boolean language sql stable
set search_path = multiplica, pg_temp
as $$
  select exists (select 1 from organizacao_campanha oc join organizacao o on o.id = oc.organizacao_id
                  where oc.campanha_id = p_campanha and oc.situacao = 'ativa' and o.ativo)
$$;

-- Primeiro nome para comparar: sem acento, minúsculo, sem espaço sobrando.
create or replace function multiplica.primeiro_nome(p text)
returns text language sql immutable parallel safe
set search_path = multiplica, pg_temp
as $$ select split_part(regexp_replace(btrim(sem_acento(coalesce(p, ''))), '\s+', ' ', 'g'), ' ', 1) $$;

-- ---------- convite_abrir ----------
create or replace function multiplica.convite_abrir(p_slug text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  l link;
  c campanha;
  dono pessoa;
  cod text;
  msg text;
  com_org boolean;
begin
  if not limite('convite_abrir', 120) then
    return falha_muitas();
  end if;
  begin
    l := link_ativo(p_slug);
    select * into c from campanha where id = l.campanha_id;
    select * into dono from pessoa where id = l.dono_pessoa and removido_em is null;
    insert into link_dia (slug, dia, visitas) values (l.slug, dia_br(now()), 1)
    on conflict (slug, dia) do update set visitas = link_dia.visitas + 1;
    com_org := c.id is not null and campanha_tem_organizacao(c.id);
    return jsonb_build_object(
      'ok', true,
      'slug', l.slug,
      'tipo', l.tipo,
      'rotulo', case when l.tipo = 'nomeado' then l.rotulo end,
      'quem_chamou', case when dono.papel = 'candidato' then c.nome_urna else split_part(dono.nome, ' ', 1) end,
      'trazidas', case when l.tipo = 'pessoal' then
                    (select count(*) from pessoa f where f.indicado_por = dono.id and f.removido_em is null) end,
      'apresentacao', apresentacao(l.slug),
      'campos', to_jsonb(coalesce(c.campos_cadastro, '{}')),
      'termos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', t.tipo, 'versao', t.versao, 'texto', t.texto,
                                                                'obrigatorio', t.tipo = 'cadastro') order by t.tipo), '[]')
                   from termo t
                  where t.versao = termo_vigente(t.tipo) and (t.tipo <> 'organizacao' or com_org)),
      'exclusao', 'Para sair da rede ou pedir a exclusão do cadastro, fale com a campanha pelo seu link. A campanha atende em até 48 horas.');
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return falha(cod, msg);
  end;
end $$;

-- ---------- convite_cadastrar ----------
create or replace function multiplica.convite_cadastrar(p_slug text, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
    -- Celular já cadastrado: o link de quem já está só volta quando o primeiro nome também bate.
    -- Só o celular não basta: ninguém descobre o nome nem o link de outra pessoa pelo número.
    select p.id, p.removido_em, p.nome, k.slug, k.ativo into existe
      from pessoa p left join link k on k.dono_pessoa = p.id and k.tipo = 'pessoal'
     where p.campanha_id = c.id and p.celular_e164 = cel;
    if existe.id is not null then
      if existe.removido_em is null and existe.ativo
         and primeiro_nome(existe.nome) = primeiro_nome(d ->> 'nome') and primeiro_nome(d ->> 'nome') <> '' then
        return falha('celular_ja_na_rede',
                     'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.',
                     jsonb_build_object('link', existe.slug));
      end if;
      return falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.');
    end if;

    indicador := coalesce(l.dono_pessoa,
      (select id from pessoa where campanha_id = c.id and papel = 'candidato' and removido_em is null
        order by entrada_em limit 1));
    if 'cpf' = any (campos) and coalesce(d ->> 'cpf', '') <> '' then
      select x.cifrado, x.hash into cpf_cifrado, cpf_hash from cpf_proteger(d ->> 'cpf') x;
    end if;

    insert into pessoa (campanha_id, nome, pais_iso2, celular_e164, email, cpf_cifrado, cpf_hash, nascimento, segmento,
                        cep, logradouro, numero, sem_numero, complemento, bairro, municipio_cod,
                        titulo_eleitor, zona, secao, papel, indicado_por, canal, link_slug)
    values (c.id, d ->> 'nome', coalesce(d ->> 'pais', 'BR'), cel,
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

    foreach t in array array['cadastro', 'mensagens', 'organizacao'] loop
      if coalesce(d -> 'consentimentos' ->> t, 'false') = 'true'
         and (t <> 'organizacao' or campanha_tem_organizacao(c.id)) then
        insert into consentimento (pessoa_id, tipo, termo_versao, link_slug, origem_hash)
        values (nova.id, t, termo_vigente(t), l.slug, h);
      end if;
    end loop;

    select slug into meu_slug from link where dono_pessoa = nova.id and tipo = 'pessoal';
    return jsonb_build_object('ok', true, 'slug', meu_slug, 'nome', nova.nome, 'nivel', nova.nivel,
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
end $$;

-- ---------- listas_cadastro ----------
create or replace function multiplica.listas_cadastro()
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
begin
  if not limite('listas_cadastro', 60) then
    return falha_muitas();
  end if;
  return jsonb_build_object(
    'ok', true,
    'paises', (select jsonb_agg(jsonb_build_object('iso2', iso2, 'nome', nome, 'ddi', ddi) order by ordem, nome) from pais),
    'ddds', (select jsonb_agg(jsonb_build_object('ddd', ddd, 'uf', uf) order by ddd) from ddd),
    'ufs', (select jsonb_agg(jsonb_build_object('sigla', sigla, 'nome', nome) order by nome) from uf),
    'redes', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome, 'prefixo', prefixo, 'dica', dica,
                                                  'exemplo', exemplo, 'regra', regra_texto) order by ordem)
                from rede_social where ativa),
    'segmentos', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome) order by ordem) from segmento));
end $$;

-- ---------- municipios_buscar ----------
create or replace function multiplica.municipios_buscar(p_texto text, p_uf text default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  t text := btrim(sem_acento(p_texto));
begin
  if not limite('municipios_buscar', 300) then
    return falha_muitas();
  end if;
  if length(t) < 2 then
    return jsonb_build_object('ok', true, 'municipios', '[]'::jsonb);
  end if;
  return jsonb_build_object('ok', true, 'municipios', coalesce((
    select jsonb_agg(jsonb_build_object('cod', x.cod_ibge, 'nome', x.nome, 'uf', x.uf) order by x.ordem)
      from (select m.cod_ibge, m.nome, m.uf,
                   row_number() over (order by (m.nome_busca like like_seguro(t) || '%') desc,
                                               m.populacao desc nulls last, m.nome) as ordem
              from municipio m
             where (p_uf is null or m.uf = upper(btrim(p_uf)))
               and m.nome_busca like '%' || like_seguro(t) || '%'
             order by ordem
             limit 20) x), '[]'::jsonb));
end $$;

-- ---------- titular_pedir ----------
-- Pedido do titular (LGPD, art. 18; Resolução TSE 23.610, arts. 10 e 33). O slug é o link pessoal da própria
-- pessoa e o celular tem de ser o dela. parar_mensagens e revogar_organizacao valem na hora; excluir abre o pedido,
-- que a campanha atende em até 48 horas. A resposta é a mesma quando os dados não batem: ela não diz se o celular existe.
create or replace function multiplica.titular_pedir(p_slug text, p_pais text, p_celular text, p_tipo text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
  if v_tipo not in ('excluir', 'parar_mensagens', 'revogar_organizacao') then
    return falha('tipo_invalido', 'Escolha o pedido: excluir o cadastro, parar as mensagens ou revogar a autorização da organização.');
  end if;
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
end $$;
