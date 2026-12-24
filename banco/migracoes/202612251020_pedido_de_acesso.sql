-- Multiplica 50: quem entra por um link de equipe pede o acesso, e a coordenação decide.
-- Antes, o link prometia acesso e criava só uma pessoa na rede. Agora cria a pessoa e 1 pedido aberto. A conta nasce na
-- aprovação, com a senha inicial mostrada 1 vez e a troca obrigatória. O endereço do link, sozinho, não abre nada.
-- Quem decide tem o destino Equipe e edita, e não aprova perfil que abre mais do que o próprio.

create table multiplica.pedido_acesso (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  pessoa_id uuid not null references multiplica.pessoa (id),
  link_slug text not null references multiplica.link (slug) on update cascade,
  perfil_id uuid not null references multiplica.perfil (id),
  email text check (length(email) <= 120),
  ja_estava boolean not null default false,   -- a pessoa já estava na rede: a equipe confere antes de aprovar
  pedido_em timestamptz not null default now(),
  situacao text not null default 'aberto' check (situacao in ('aberto', 'aprovado', 'recusado')),
  decidido_em timestamptz,
  decidido_por uuid references multiplica.membro (id),
  membro_id uuid references multiplica.membro (id),
  constraint pedido_acesso_decidido check ((situacao = 'aberto') = (decidido_em is null)),
  constraint pedido_acesso_aprovado check ((situacao = 'aprovado') = (membro_id is not null))
);
create unique index pedido_acesso_aberto_unico on multiplica.pedido_acesso (pessoa_id) where situacao = 'aberto';
create index pedido_acesso_campanha_idx on multiplica.pedido_acesso (campanha_id, pedido_em);
alter table multiplica.pedido_acesso enable row level security;
revoke all on multiplica.pedido_acesso from public, anon, authenticated;

create or replace function multiplica.perfil_cabe(c multiplica.contexto, p_perfil uuid)
returns boolean language sql stable
set search_path = multiplica, pg_temp
as $$
  select c.perfil_tipo = 'acesso_total' or not exists (
    select 1 from perfil pf
     where pf.id = p_perfil
       and (pf.tipo = 'acesso_total'
            or not pf.destinos <@ (c.destinos || case when 'pessoas' = any (c.destinos) then array['minha_rede'] else '{}' end)
            or (pf.ver_dados_pessoais and not c.ver_dados) or (pf.editar and not c.editar)
            or (pf.financeiro and not c.financeiro)));
$$;

-- 1 pedido aberto por pessoa. Outro envio não troca o e-mail do pedido que já está aberto: a equipe decide o 1º.
create or replace function multiplica.acesso_pedir(l multiplica.link, p_pessoa uuid, p_email text, p_ja_estava boolean)
returns void language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
declare
  novo uuid;
begin
  if l.tipo is distinct from 'equipe'
     or exists (select 1 from membro m where m.campanha_id = l.campanha_id and m.pessoa_id = p_pessoa and m.ativo) then
    return;
  end if;
  insert into pedido_acesso (campanha_id, pessoa_id, link_slug, perfil_id, email, ja_estava)
  values (l.campanha_id, p_pessoa, l.slug, l.perfil_id, p_email, p_ja_estava)
  on conflict do nothing returning id into novo;
  if novo is not null then
    perform auditar(null, l.campanha_id, null, 'equipe_pedir', 'pedido_acesso', novo::text,
                    jsonb_build_object('pessoa', p_pessoa, 'perfil', l.perfil_id, 'ja_estava', p_ja_estava));
  end if;
end $$;

-- O pedido aberto, travado, para decidir. Pedido de outra candidatura responde como se não existisse.
create or replace function multiplica.pedido_acesso_travar(c multiplica.contexto, p_pedido uuid)
returns multiplica.pedido_acesso language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
declare
  t pedido_acesso;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'equipe', true);
  select * into t from pedido_acesso where id = p_pedido and campanha_id = c.campanha_id for update;
  if t.id is null then
    perform erro('pedido_nao_existe', 'Este pedido não existe nesta campanha.');
  end if;
  if t.situacao <> 'aberto' then
    perform erro('pedido_ja_decidido', 'Este pedido já foi decidido.');
  end if;
  return t;
end $$;

create or replace function multiplica.equipe_pedido_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'equipe', false);
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'pedido', t.id, 'pessoa_id', t.pessoa_id, 'pedido_em', t.pedido_em,
           'perfil_id', t.perfil_id, 'perfil', pf.nome, 'ja_estava', t.ja_estava,
           'link', slug_de_entrada(c, t.link_slug), 'tem_email', t.email is not null,
           'pode_decidir', c.editar and not c.so_rede and not c.preso_regiao and perfil_cabe(c, t.perfil_id),
           'nome', case when c.ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when c.ver_dados then p.nome end,
           'celular', case when c.ver_dados then p.celular_e164 end,
           'email', case when c.ver_dados then t.email end)) order by t.pedido_em, t.id), '[]')
    into linhas
    from pedido_acesso t join pessoa p on p.id = t.pessoa_id and p.removido_em is null join perfil pf on pf.id = t.perfil_id
   where t.campanha_id = c.campanha_id and t.situacao = 'aberto' and no_escopo(c, p.id);
  return jsonb_build_object('total', jsonb_array_length(linhas), 'linhas', linhas);
end $$;

-- p_dados, tudo opcional: email (troca ou completa o do pedido), perfil (outro no lugar do link) e regiao.
create or replace function multiplica.equipe_pedido_aprovar(p_acesso uuid, p_pedido uuid, p_dados jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  t pedido_acesso := pedido_acesso_travar(c, p_pedido);
  d jsonb := coalesce(p_dados, '{}');
  p pessoa;
  v_perfil uuid;
  v_regiao uuid;
  g record;
  novo uuid;
begin
  if jsonb_typeof(d) <> 'object' or d - 'email' - 'perfil' - 'regiao' <> '{}' then
    perform erro('dados_invalidos', 'Na aprovação, informe só e-mail, perfil e região.');
  end if;
  begin
    v_perfil := coalesce(nullif(d ->> 'perfil', '')::uuid, t.perfil_id);
    v_regiao := nullif(d ->> 'regiao', '')::uuid;
  exception when invalid_text_representation then
    perform erro('dados_invalidos', 'Confira o perfil e a região.');
  end;
  select * into p from pessoa where id = t.pessoa_id and removido_em is null;
  if p.id is null then
    perform erro('pessoa_fora_da_rede', 'Esta pessoa saiu da rede. Recuse o pedido.');
  end if;
  perform exigir_perfil_que_cabe(c, v_perfil);
  select * into g from conta_garantir(p.nome, coalesce(norm_email(d ->> 'email'), t.email), c.conta_id, c.membro_id, c.campanha_id, null);
  begin
    insert into membro (usuario, campanha_id, perfil_id, regiao_id, pessoa_id, criado_por)
    values (g.conta_id, c.campanha_id, v_perfil, v_regiao, p.id, c.membro_id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Esta conta já está na equipe.');
  end;
  update pedido_acesso set situacao = 'aprovado', decidido_em = now(), decidido_por = c.membro_id, membro_id = novo where id = t.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'equipe_pedido_aprovar', 'pedido_acesso', t.id::text,
                  jsonb_build_object('pessoa', p.id, 'perfil', v_perfil, 'membro', novo, 'conta', g.conta_id, 'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('pedido', t.id, 'situacao', 'aprovado', 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $$;

create or replace function multiplica.equipe_pedido_recusar(p_acesso uuid, p_pedido uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  t pedido_acesso := pedido_acesso_travar(c, p_pedido);
begin
  update pedido_acesso set situacao = 'recusado', decidido_em = now(), decidido_por = c.membro_id, email = null where id = t.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'equipe_pedido_recusar', 'pedido_acesso', t.id::text,
                  jsonb_build_object('pessoa', t.pessoa_id, 'perfil', t.perfil_id));
  return jsonb_build_object('pedido', t.id, 'situacao', 'recusado');
end $$;

CREATE OR REPLACE FUNCTION multiplica.convite_abrir(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  l link;
  c campanha;
  dono pessoa;
  cod text;
  msg text;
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
    return jsonb_build_object(
      'ok', true,
      'slug', l.slug,
      'tipo', case when l.tipo = 'repetido' then 'pessoal' else l.tipo end,
      'rotulo', case when l.tipo = 'nomeado' then l.rotulo end,
      'quem_chamou', case when l.tipo = 'repetido' then nome_mostrar(split_part(l.repetido_nome, ' ', 1), null)
                          when dono.papel = 'candidato' then c.nome_urna else nome_mostrar(split_part(dono.nome, ' ', 1), dono.nome_exibicao) end,
      'trazidas', case when l.tipo = 'pessoal' then
                    (select count(*) from pessoa f where f.indicado_por = dono.id and f.removido_em is null)
                       -- Conta só quem entrou por este link: a conta da pessoa diria que ela já estava na rede.
                       when l.tipo = 'repetido' then
                    (select count(*) from pessoa f where f.campanha_id = c.id and f.link_slug = l.slug and f.removido_em is null) end,
      'apresentacao', apresentacao(l.slug),
      -- No link de equipe, o e-mail é o login de quem for aprovado: o campo aparece mesmo com ele desligado em Ajustes.
      'campos', to_jsonb(coalesce(c.campos_cadastro, '{}')
                         || case when l.tipo = 'equipe' and not 'email' = any (coalesce(c.campos_cadastro, '{}')) then array['email'] else '{}' end),
      'espera_aprovacao', l.tipo = 'equipe',
      'texto', c.convite_texto,
      'termos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', t.tipo, 'versao', t.versao, 'texto', t.texto,
                                                                'obrigatorio', t.tipo = 'cadastro') order by t.tipo), '[]')
                   from termo t
                  where t.versao = termo_vigente(t.tipo) and t.tipo <> 'organizacao'),
      'quem_ve', quem_ve(l.slug),
      'exclusao', 'Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados.');
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return falha(cod, msg);
  end;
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
  v_email text;
  v_cpf text;
  email_login text;
  redes jsonb := '[]';
  outra record;
  mesma uuid;
  ja_esta uuid;
  dados_repetidos text[] := '{}';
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
    if l.tipo = 'equipe' then
      email_login := norm_email(d ->> 'email');
    end if;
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
        if not repetida then
          perform acesso_pedir(l, existe.id, email_login, true);
        end if;
        return falha(case when repetida then 'gravacao_repetida' else 'celular_ja_na_rede' end,
                     case when repetida then 'O seu cadastro já foi feito.'
                          else 'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.' end,
                     jsonb_build_object('link', existe.slug) || case when l.tipo = 'equipe' then '{"espera_aprovacao": true}'::jsonb else '{}' end);
      end if;
      return falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.');
    end if;

    -- O mesmo envio, de quem já recebeu um link do tipo repetido: a mesma resposta do celular que já está na rede.
    select k.slug, k.ativo, k.repetido_nome into outra
      from link k where k.campanha_id = c.id and k.tipo = 'repetido' and k.repetido_celular_hash = celular_hash(c.id, cel)
     order by k.criado_em limit 1;
    if outra.slug is not null then
      if not repetida then
        perform chave_soltar(h);
      end if;
      if outra.ativo and primeiro_nome(outra.repetido_nome) = primeiro_nome(d ->> 'nome') and primeiro_nome(d ->> 'nome') <> '' then
        return falha(case when repetida then 'gravacao_repetida' else 'celular_ja_na_rede' end,
                     case when repetida then 'O seu cadastro já foi feito.'
                          else 'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.' end,
                     jsonb_build_object('link', outra.slug) || case when l.tipo = 'equipe' then '{"espera_aprovacao": true}'::jsonb else '{}' end);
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

    v_email := case when 'email' = any (campos) then d ->> 'email' end;
    if 'redes' = any (campos) and jsonb_typeof(d -> 'redes') = 'array' then
      redes := d -> 'redes';
      if jsonb_array_length(redes) > 9 then
        perform erro('redes_demais', 'Informe até 9 redes sociais.');
      end if;
      if (select count(*) <> count(distinct lower(btrim(x ->> 'rede'))) from jsonb_array_elements(redes) x where x ->> 'rede' is not null) then
        perform erro('rede_repetida', 'Informe 1 conta por rede social.');
      end if;
    end if;

    -- Cada volta grava o cadastro inteiro. Dado que já está com outra pessoa sai, e a volta seguinte confere o resto.
    -- Quando é a mesma pessoa, a última volta também se desfaz (MP001): só o link do tipo repetido fica.
    v_cpf := cpf_hash;
    loop
      ja_esta := null;
      begin
        insert into pessoa (campanha_id, nome, nome_exibicao, pais_iso2, celular_e164, email, cpf_cifrado, cpf_hash, nascimento, segmento,
                            cep, logradouro, numero, sem_numero, complemento, bairro, municipio_cod,
                            titulo_eleitor, zona, secao, papel, indicado_por, canal, link_slug)
        values (c.id, d ->> 'nome', d ->> 'nome_exibicao', coalesce(d ->> 'pais', 'BR'), cel,
                v_email,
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

        for r in select * from jsonb_array_elements(redes) loop
          select pr.pessoa_id into ja_esta from pessoa_rede pr
           where pr.campanha_id = c.id and pr.rede = lower(btrim(r ->> 'rede'))
             and pr.identificador = norm_rede(lower(btrim(r ->> 'rede')), r ->> 'conta') ->> 'identificador';
          insert into pessoa_rede (pessoa_id, rede, identificador) values (nova.id, r ->> 'rede', r ->> 'conta');
        end loop;
        foreach t in array array['cadastro', 'mensagens'] loop
          if coalesce(d -> 'consentimentos' ->> t, 'false') = 'true' then
            insert into consentimento (pessoa_id, tipo, termo_versao, link_slug, origem_hash)
            values (nova.id, t, termo_vigente(t), l.slug, h);
          end if;
        end loop;
        if mesma is not null then
          raise exception using errcode = 'MP001', message = 'mesma_pessoa';
        end if;
        exit;
      exception
        when sqlstate 'MP001' then
          exit;
        when unique_violation then
          get stacked diagnostics restricao = constraint_name;
          if restricao = 'pessoa_email_unico' then
            dados_repetidos := dados_repetidos || 'email'::text;
            select p.id into ja_esta from pessoa p where p.campanha_id = c.id and p.email = norm_email(v_email);
            v_email := null;
          elsif restricao = 'pessoa_cpf_unico' then
            dados_repetidos := dados_repetidos || 'cpf'::text;
            select p.id into ja_esta from pessoa p where p.campanha_id = c.id and p.cpf_hash = v_cpf;
            cpf_cifrado := null;
            cpf_hash := null;
          elsif restricao = 'pessoa_rede_unica' then
            dados_repetidos := dados_repetidos || 'rede'::text;
            select coalesce(jsonb_agg(x), '[]') into redes from jsonb_array_elements(redes) x where x is distinct from r;
          else
            raise;
          end if;
          -- Pessoa que saiu da rede não segura o cadastro novo.
          select p.id into ja_esta from pessoa p
           where p.id = ja_esta and p.removido_em is null
             and (restricao = 'pessoa_cpf_unico' or primeiro_nome(p.nome) = primeiro_nome(d ->> 'nome'));
          mesma := coalesce(mesma, ja_esta);
      end;
    end loop;

    if mesma is not null then
      insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo, repetido_nome, repetido_celular_hash)
      values (slug_disponivel(slug_de_nome(nova.nome)), c.id, l.organizacao_id, mesma, 'repetido',
              nome_mostrar(nova.nome, nova.nome_exibicao), celular_hash(c.id, cel))
      returning slug into meu_slug;
    else
      select slug into meu_slug from link where dono_pessoa = nova.id and tipo = 'pessoal';
    end if;
    perform acesso_pedir(l, coalesce(mesma, nova.id), email_login, mesma is not null);
    if cardinality(dados_repetidos) > 0 then
      perform auditar(null, c.id, null, 'cadastro_dado_repetido', 'pessoa', coalesce(mesma, nova.id)::text,
                      jsonb_build_object('dados', to_jsonb(dados_repetidos), 'mesma_pessoa', mesma is not null));
    end if;
    return jsonb_build_object('ok', true, 'slug', meu_slug, 'nome', nome_mostrar(nova.nome, nova.nome_exibicao), 'nivel', nova.nivel,
                              'situacao', nova.situacao)
           || case when l.tipo = 'equipe' then '{"espera_aprovacao": true}'::jsonb else '{}' end;
  exception
    when sqlstate 'P0001' then
      get stacked diagnostics cod = message_text, msg = pg_exception_detail;
      return falha(cod, msg);
    when unique_violation then
      get stacked diagnostics restricao = constraint_name;
      return case restricao
        when 'pessoa_celular_unico' then falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.')
        when 'pessoa_rede_uma_por_rede' then falha('rede_repetida', 'Informe 1 conta por rede social.')
        else falha('tente_de_novo', 'O cadastro não foi gravado. Tente de novo.') end;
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

CREATE OR REPLACE FUNCTION multiplica.pessoa_anonimizar(p_pessoa uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  k record;
begin
  for k in select slug from link where dono_pessoa = p_pessoa loop
    update link set ativo = false, repetido_nome = null, repetido_celular_hash = null,
                    rotulo = case when rotulo is not null then 'Convite removido' end,
                    slug = 'removida-' || encode(extensions.gen_random_bytes(8), 'hex')
     where slug = k.slug;
  end loop;
  delete from pessoa_rede where pessoa_id = p_pessoa;
  update pedido_acesso set email = null, situacao = case when situacao = 'aberto' then 'recusado' else situacao end,
                           decidido_em = coalesce(decidido_em, now())
   where pessoa_id = p_pessoa;
  update consentimento set revogado_em = now() where pessoa_id = p_pessoa and revogado_em is null;
  update pessoa
     set nome = 'Pessoa removida', celular_e164 = null, email = null, cpf_cifrado = null, cpf_hash = null,
         nascimento = null, segmento = null, cep = null, logradouro = null, numero = null, sem_numero = false, complemento = null,
         bairro = null, titulo_eleitor = null, zona = null, secao = null,
         removido_em = coalesce(removido_em, now())
   where id = p_pessoa;
end $function$;

-- O número de cada cartão de Gestão. Chave ausente: o perfil não abre aquele cartão.
create or replace function multiplica.gestao_resumo(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  s jsonb := '{}';
begin
  if pode_area(c, 'equipe') then
    s := s || jsonb_build_object(
      case when c.organizacao_id is null then 'equipe' else 'acessos' end, jsonb_build_object('valor',
        (select count(*) from membro m where m.ativo and m.campanha_id is not distinct from c.campanha_id
            and m.organizacao_id is not distinct from c.organizacao_id and acesso_no_alcance(c, m)))
        || case when c.organizacao_id is not null then '{}' else jsonb_build_object('pedidos',
             (select count(*) from pedido_acesso t join pessoa p on p.id = t.pessoa_id and p.removido_em is null
               where t.campanha_id = c.campanha_id and t.situacao = 'aberto' and no_escopo(c, p.id))) end,
      'perfis', jsonb_build_object('valor',
        (select count(*) from perfil pf where pf.campanha_id is not distinct from c.campanha_id
            and pf.organizacao_id is not distinct from c.organizacao_id)));
  end if;
  if pode_area(c, 'historico') then
    s := s || jsonb_build_object('historico', jsonb_build_object('valor', historico_pagina(c, '{}', 0, 0) -> 'total'));
  end if;
  if c.organizacao_id is not null then
    if pode_destino(c, array['candidaturas', 'marca']) then
      s := s || jsonb_build_object('marca', (select jsonb_build_object('exibicao', o.exibicao) from organizacao o where o.id = c.organizacao_id));
    end if;
    return s;
  end if;
  if pode_destino(c, array['ajustes']) then
    s := s || jsonb_build_object('metas', jsonb_build_object('valor', metas_contar(c)));
  end if;
  if pode_area(c, 'ajustes') then
    s := s || jsonb_build_object(
      'ajustes', (select jsonb_build_object('situacao', ca.situacao) from campanha ca where ca.id = c.campanha_id),
      'frente', campanha_organizacoes(c));
  end if;
  if 'simular' = any (coalesce(c.destinos, '{}')) then
    s := s || jsonb_build_object(
      'simular', jsonb_build_object('valor', (select count(*) from cenario x where x.campanha_id = c.campanha_id and x.removido_em is null)),
      'aliados', jsonb_build_object('valor', (select count(*) from aliado x where x.campanha_id = c.campanha_id and x.removido_em is null)));
  end if;
  if pode_destino(c, array['gastos']) and c.financeiro then
    s := s || jsonb_build_object('gastos', jsonb_build_object('valor',
      coalesce((select sum(g.valor_combinado) from gasto g where g.campanha_id = c.campanha_id), 0)
      - coalesce((select sum(pg.valor) from pagamento pg join gasto g on g.id = pg.gasto_id where g.campanha_id = c.campanha_id), 0)));
  end if;
  return s;
end $$;

create or replace function multiplica.exigir_perfil_que_cabe(c multiplica.contexto, p_perfil uuid)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if not perfil_cabe(c, p_perfil) then
    perform erro('perfil_acima_do_seu', 'Este perfil abre mais do que o seu. Peça a quem tem Acesso total.');
  end if;
end $$;

revoke execute on function multiplica.perfil_cabe(multiplica.contexto, uuid),
  multiplica.acesso_pedir(multiplica.link, uuid, text, boolean),
  multiplica.pedido_acesso_travar(multiplica.contexto, uuid)
  from public, anon, authenticated;
revoke execute on function multiplica.equipe_pedido_listar(uuid),
  multiplica.equipe_pedido_aprovar(uuid, uuid, jsonb),
  multiplica.equipe_pedido_recusar(uuid, uuid)
  from public;
grant execute on function multiplica.equipe_pedido_listar(uuid),
  multiplica.equipe_pedido_aprovar(uuid, uuid, jsonb),
  multiplica.equipe_pedido_recusar(uuid, uuid)
  to anon, authenticated;

notify pgrst, 'reload schema';
