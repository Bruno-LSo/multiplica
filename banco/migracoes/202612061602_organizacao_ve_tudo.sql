-- Multiplica 16: a organização enxerga tudo (PROJETO.md, seção 8.6) e o login próprio no lugar de auth.uid().
-- acesso_contexto usa conta_atual(). A organização abre a candidatura dela passando o id da campanha como acesso.
-- Dado pessoal sai para a organização sem depender de consentimento; o perfil "Organização (só números)" não recebe.
-- O consentimento "organizacao" deixa de ser oferecido; titular_pedir recusa revogar_organizacao (tipo_indisponivel).
-- Na Frente, nem a candidatura aberta pela organização mostra partido ou número de urna.

-- ---------- quem chama ----------

-- Destinos de quem abre a candidatura pela organização: os do Acesso total da candidatura,
-- sem Gastos quando o perfil não tem financeiro e sem Equipe, Ajustes e Histórico fora do Acesso total.
create or replace function multiplica.destinos_pela_organizacao(p_perfil multiplica.perfil, p_campanha uuid)
returns text[] language sql stable
set search_path = multiplica, pg_temp
as $$
  select coalesce(array(
    select x.d
      from perfil f cross join lateral unnest(f.destinos) with ordinality as x (d, i)
     where f.campanha_id = p_campanha and f.tipo = 'acesso_total' and f.fixo
       and (x.d <> 'gastos' or p_perfil.financeiro)
       and (p_perfil.tipo = 'acesso_total' or x.d not in ('equipe', 'ajustes', 'historico'))
     order by x.i), '{}')
$$;

-- Confere a conta (conta_atual) e o vínculo em membro. p_acesso é o id da linha em membro.
-- A organização abre uma candidatura dela passando o id da campanha em p_acesso: vale quando o vínculo está ativo,
-- a organização está ativa e o perfil não é "Organização (só números)". O Acesso total da organização entra como
-- Acesso total da candidatura; os perfis próprios seguem ver_dados_pessoais, editar e financeiro.
create or replace function multiplica.acesso_contexto(p_acesso uuid)
returns multiplica.contexto language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto;
  u uuid := conta_atual();
begin
  select m.id, m.campanha_id, m.organizacao_id, pf.id, pf.tipo, pf.destinos, pf.ver_dados_pessoais, pf.editar,
         pf.financeiro, pf.so_propria_rede, pf.preso_a_regiao, m.regiao_id, m.pessoa_id,
         case when pf.so_propria_rede then pe.caminho end, null::uuid, u
    into c
    from membro m
    join perfil pf on pf.id = m.perfil_id
    left join pessoa pe on pe.id = m.pessoa_id and pe.removido_em is null
    left join campanha ca on ca.id = m.campanha_id
    left join organizacao o on o.id = m.organizacao_id
   where m.id = p_acesso and m.usuario = u and m.ativo
     and (ca.id is null or ca.situacao <> 'encerrada')
     and (o.id is null or o.ativo);
  if c.membro_id is null then
    select om.id, ca.id, null::uuid, pf.id, pf.tipo, destinos_pela_organizacao(pf, ca.id), pf.ver_dados_pessoais,
           pf.editar, pf.financeiro, false, false, null::uuid, null::uuid, null::extensions.ltree, om.organizacao_id, u
      into c
      from membro om
      join perfil pf on pf.id = om.perfil_id and pf.tipo in ('acesso_total', 'personalizado')
      join organizacao o on o.id = om.organizacao_id and o.ativo
      join organizacao_campanha oc on oc.organizacao_id = om.organizacao_id and oc.campanha_id = p_acesso
                                  and oc.situacao = 'ativa'
      join campanha ca on ca.id = oc.campanha_id and ca.situacao <> 'encerrada'
     where om.usuario = u and om.ativo
     order by (pf.tipo = 'acesso_total') desc, pf.ver_dados_pessoais desc, pf.editar desc, om.criado_em
     limit 1;
  end if;
  if c.membro_id is null then
    perform erro('sem_permissao', 'Você não tem acesso a esta área.');
  end if;
  if c.so_rede and c.raiz is null then
    perform erro('sem_permissao', 'Seu acesso está ligado a uma pessoa que saiu da rede.');
  end if;
  return c;
end $$;

-- Acessos da conta: as linhas em membro e, para a organização, cada candidatura dela (acesso = id da campanha).
create or replace function multiplica.meus_acessos()
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := conta_atual();
begin
  return coalesce((
    select jsonb_agg(x.a order by x.nome, x.ordem)
      from (
        select jsonb_build_object(
                 'acesso', m.id,
                 'tipo', case when m.campanha_id is not null then 'campanha' else 'organizacao' end,
                 'campanha_id', m.campanha_id,
                 'organizacao_id', m.organizacao_id,
                 'via_organizacao', null,
                 'nome', coalesce(ca.nome_urna, o.nome),
                 'cargo', (select nome from cargo where chave = ca.cargo),
                 'perfil', pf.nome,
                 'perfil_tipo', pf.tipo,
                 'destinos', to_jsonb(pf.destinos)) as a,
               coalesce(ca.nome_urna, o.nome) as nome, 0 as ordem
          from membro m
          join perfil pf on pf.id = m.perfil_id
          left join campanha ca on ca.id = m.campanha_id
          left join organizacao o on o.id = m.organizacao_id
         where m.usuario = u and m.ativo
           and (ca.id is null or ca.situacao <> 'encerrada')
           and (o.id is null or o.ativo)
        union all
        (select distinct on (ca.id) jsonb_build_object(
                 'acesso', ca.id,
                 'tipo', 'campanha',
                 'campanha_id', ca.id,
                 'organizacao_id', null,
                 'via_organizacao', om.organizacao_id,
                 'organizacao', o.nome,
                 'nome', ca.nome_urna,
                 'cargo', (select nome from cargo where chave = ca.cargo),
                 'perfil', pf.nome,
                 'perfil_tipo', pf.tipo,
                 'destinos', to_jsonb(destinos_pela_organizacao(pf, ca.id))),
               ca.nome_urna, 1
          from membro om
          join perfil pf on pf.id = om.perfil_id and pf.tipo in ('acesso_total', 'personalizado')
          join organizacao o on o.id = om.organizacao_id and o.ativo
          join organizacao_campanha oc on oc.organizacao_id = om.organizacao_id and oc.situacao = 'ativa'
          join campanha ca on ca.id = oc.campanha_id and ca.situacao <> 'encerrada'
         where om.usuario = u and om.ativo
         order by ca.id, (pf.tipo = 'acesso_total') desc, pf.ver_dados_pessoais desc, pf.editar desc, om.criado_em)
      ) x), '[]'::jsonb);
end $$;

-- Slug livre? Devolve o slug normalizado, o motivo e uma sugestão.
create or replace function multiplica.slug_livre(p_slug text)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  v text;
  cod text;
  msg text;
begin
  perform conta_atual();
  begin
    v := norm_slug(p_slug);
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return jsonb_build_object('livre', false, 'motivo', cod, 'mensagem', msg,
                              'sugestao', case when cod = 'slug_invalido' then slug_disponivel(slug_de_nome(p_slug)) end);
  end;
  if exists (select 1 from link where slug = v) then
    return jsonb_build_object('livre', false, 'slug', v, 'motivo', 'slug_em_uso',
                              'mensagem', 'Este endereço já está em uso. Escolha outro.', 'sugestao', slug_disponivel(v));
  end if;
  return jsonb_build_object('livre', true, 'slug', v);
end $$;

-- Texto do convite: quem guarda e quem vê o cadastro. A organização aparece conforme a exibição;
-- Frente com exibição "nada" vira "a coordenação da candidatura". No contexto da Frente, o Partido também.
create or replace function multiplica.quem_ve(p_slug text)
returns text language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  l link;
  c campanha;
  frente boolean;
  itens text[];
begin
  select * into l from link where slug = p_slug;
  if l.campanha_id is null then
    return null;
  end if;
  select * into c from campanha where id = l.campanha_id;
  frente := exists (select 1 from organizacao where id = l.organizacao_id and tipo = 'frente');
  select array_agg(distinct t.x order by t.x) into itens
    from (select case
                   when o.tipo = 'partido' and not frente then o.marca_nome
                   when o.tipo = 'frente' and o.exibicao = 'marca' then o.marca_nome
                   when o.tipo = 'frente' and o.exibicao = 'responsavel' then o.responsavel_nome
                   else 'a coordenação da candidatura' end as x
            from organizacao_campanha oc join organizacao o on o.id = oc.organizacao_id
           where oc.campanha_id = c.id and oc.situacao = 'ativa' and o.ativo) t;
  itens := array['a candidatura de ' || c.nome_urna] || coalesce(itens, '{}');
  return 'Quem guarda e vê o seu cadastro: '
      || case when cardinality(itens) = 1 then itens[1]
              else array_to_string(itens[1:cardinality(itens) - 1], ', ') || ' e ' || itens[cardinality(itens)] end
      || '.';
end $$;

-- ---------- equipe e perfis ----------
create or replace function multiplica.equipe_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'conta', m.usuario, 'nome', co.nome, 'email', co.email, 'perfil_id', m.perfil_id, 'perfil', pf.nome,
             'regiao_id', m.regiao_id, 'pessoa_id', m.pessoa_id, 'pessoa', (select nome from pessoa where id = m.pessoa_id),
             'ativo', m.ativo, 'criado_em', m.criado_em)
           order by m.criado_em)
      from membro m join perfil pf on pf.id = m.perfil_id left join conta co on co.id = m.usuario
     where m.campanha_id is not distinct from c.campanha_id and m.organizacao_id is not distinct from c.organizacao_id), '[]'::jsonb);
end $$;

-- Inclui a pessoa na equipe. E-mail novo cria a conta com senha inicial (frase de 4 palavras e 2 dígitos)
-- e troca obrigatória. Devolve a senha inicial 1 vez. Conta que já existe: só cria o acesso.
drop function if exists multiplica.equipe_incluir(uuid, text, uuid, uuid, uuid);
create or replace function multiplica.equipe_incluir(p_acesso uuid, p_nome text, p_email text, p_perfil uuid,
                                                     p_regiao uuid default null, p_pessoa uuid default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  g record;
  novo uuid;
begin
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into g from conta_garantir(p_nome, p_email, c.conta_id, c.membro_id, c.campanha_id, c.organizacao_id);
  begin
    insert into membro (usuario, campanha_id, organizacao_id, perfil_id, regiao_id, pessoa_id, criado_por)
    values (g.conta_id, c.campanha_id, c.organizacao_id, p_perfil, p_regiao, p_pessoa, c.membro_id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Esta conta já está na equipe.');
  end;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'equipe_incluir', 'membro', novo::text,
                  jsonb_build_object('perfil', p_perfil, 'conta', g.conta_id, 'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('acesso', novo, 'conta', g.conta_id, 'conta_nova', g.senha is not null,
                                              'senha_inicial', g.senha));
end $$;

-- Senha inicial nova para quem esqueceu. Só para conta da mesma equipe, que não tenha acesso em outro lugar
-- nem seja administradora da plataforma: nesses casos, quem gera a senha é a plataforma.
create or replace function multiplica.equipe_senha_nova(p_acesso uuid, p_membro uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  m membro;
  s text;
begin
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into m from membro x
   where x.id = p_membro and x.campanha_id is not distinct from c.campanha_id
     and x.organizacao_id is not distinct from c.organizacao_id;
  if m.id is null then
    perform erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
  end if;
  if m.usuario = c.conta_id then
    perform erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
  end if;
  if exists (select 1 from plataforma_admin where conta_id = m.usuario)
     or exists (select 1 from membro x where x.usuario = m.usuario and x.ativo and x.id <> m.id) then
    perform erro('conta_em_outro_lugar', 'Esta conta tem acesso em outro lugar. Peça a senha nova à administração da plataforma.');
  end if;
  s := senha_nova_gravar(m.usuario, c.conta_id, c.membro_id, c.campanha_id, c.organizacao_id);
  return jsonb_build_object('conta', m.usuario, 'senha_inicial', s);
end $$;

-- Perfis: a campanha cria os dela; a organização cria os dela (com ver_dados_pessoais, editar e financeiro)
-- e, ao abrir uma candidatura, os da candidatura.
create or replace function multiplica.perfil_criar(p_acesso uuid, p_dados jsonb)
returns uuid language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
begin
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if c.organizacao_id is not null then
    insert into perfil (organizacao_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro)
    values (c.organizacao_id, btrim(p_dados ->> 'nome'), 'personalizado',
            coalesce(array(select jsonb_array_elements_text(p_dados -> 'destinos')), '{}'),
            coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, false), coalesce((p_dados ->> 'editar')::boolean, false),
            coalesce((p_dados ->> 'financeiro')::boolean, false))
    returning id into novo;
  else
    insert into perfil (campanha_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, so_propria_rede, preso_a_regiao)
    values (c.campanha_id, btrim(p_dados ->> 'nome'), 'personalizado',
            coalesce(array(select jsonb_array_elements_text(p_dados -> 'destinos')), '{}'),
            coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, false), coalesce((p_dados ->> 'editar')::boolean, false),
            coalesce((p_dados ->> 'financeiro')::boolean, false), coalesce((p_dados ->> 'so_propria_rede')::boolean, false),
            coalesce((p_dados ->> 'preso_a_regiao')::boolean, false))
    returning id into novo;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_criar', 'perfil', novo::text, p_dados);
  return novo;
end $$;

create or replace function multiplica.perfil_mudar(p_acesso uuid, p_perfil uuid, p_dados jsonb)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  pf perfil;
begin
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into pf from perfil
   where id = p_perfil and campanha_id is not distinct from c.campanha_id and organizacao_id is not distinct from c.organizacao_id;
  if pf.id is null then
    perform erro('fora_do_escopo', 'Este perfil não é desta campanha ou organização.');
  end if;
  if pf.fixo then
    perform erro('perfil_fixo', 'Os perfis fixos não mudam. Crie um perfil novo.');
  end if;
  update perfil set
    nome = coalesce(btrim(p_dados ->> 'nome'), nome),
    destinos = coalesce(case when p_dados ? 'destinos' then array(select jsonb_array_elements_text(p_dados -> 'destinos')) end, destinos),
    ver_dados_pessoais = coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, ver_dados_pessoais),
    editar = coalesce((p_dados ->> 'editar')::boolean, editar),
    financeiro = coalesce((p_dados ->> 'financeiro')::boolean, financeiro),
    so_propria_rede = coalesce((p_dados ->> 'so_propria_rede')::boolean, so_propria_rede),
    preso_a_regiao = coalesce((p_dados ->> 'preso_a_regiao')::boolean, preso_a_regiao)
  where id = p_perfil;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_mudar', 'perfil', p_perfil::text, p_dados);
end $$;

-- ---------- organização cria candidatura ----------
-- Cria a candidatura sob a organização e o primeiro Acesso total dela. Devolve a senha inicial 1 vez.
-- Partido: a candidatura é do partido dele. A resposta e o histórico não trazem partido nem número.
create or replace function multiplica.organizacao_candidatura_criar(p_acesso uuid, p_dados jsonb, p_admin_nome text,
                                                                    p_admin_email text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  o organizacao;
  ca campanha;
  g record;
  novo uuid;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados da candidatura.');
  end if;
  select * into o from organizacao where id = c.organizacao_id;
  begin
    insert into campanha (nome, nome_urna, cargo, numero, partido_sigla, eleicao_ano, ufs, municipio_cod, slug,
                          meta_pessoas, campos_cadastro)
    values (btrim(d ->> 'nome'), btrim(d ->> 'nome_urna'), d ->> 'cargo', nullif(btrim(d ->> 'numero'), ''),
            coalesce(o.partido_sigla, nullif(upper(btrim(d ->> 'partido_sigla')), '')),
            coalesce((d ->> 'eleicao_ano')::smallint, extract(year from now())::smallint),
            case when jsonb_typeof(d -> 'ufs') = 'array' then array(select jsonb_array_elements_text(d -> 'ufs')) else '{}' end,
            nullif(btrim(d ->> 'municipio'), ''), d ->> 'slug', (d ->> 'meta_pessoas')::integer,
            case when jsonb_typeof(d -> 'campos_cadastro') = 'array'
                 then array(select jsonb_array_elements_text(d -> 'campos_cadastro')) else '{}' end)
    returning * into ca;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
    when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation
         or numeric_value_out_of_range then
      perform erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
  end;
  insert into organizacao_campanha (organizacao_id, campanha_id) values (o.id, ca.id);
  select * into g from conta_garantir(p_admin_nome, p_admin_email, c.conta_id, c.membro_id, ca.id, o.id);
  insert into membro (usuario, campanha_id, perfil_id, criado_por)
  values (g.conta_id, ca.id, (select id from perfil where campanha_id = ca.id and tipo = 'acesso_total' and fixo), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, ca.id, o.id, 'organizacao_candidatura_criar', 'campanha', ca.id::text,
                  jsonb_build_object('nome_urna', ca.nome_urna, 'cargo', ca.cargo, 'conta', g.conta_id,
                                     'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('campanha_id', ca.id, 'slug', ca.slug, 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $$;

-- ---------- historico_listar ----------
create or replace function multiplica.historico_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  perform exigir(c, 'acesso_total');
  return (
    with h as (
      select a.* from auditoria a
       where (c.campanha_id is not null and a.campanha_id = c.campanha_id
              or c.organizacao_id is not null and a.organizacao_id = c.organizacao_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando,
                   'quem', coalesce((select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select co.email from conta co where co.id = x.conta_id)),
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id, 'detalhe', x.detalhe) order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $$;

-- Registro de cada número: chave, rótulo, medida, cor, filtro da lista. Pede sessão válida, como as outras com login.
create or replace function multiplica.metricas()
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
begin
  perform conta_atual();
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'chave', chave, 'rotulo', rotulo, 'medida', medida, 'cor', cor, 'lista', lista,
                   'contextos', contextos, 'descricao', descricao, 'filtro', jsonb_build_object('chave', chave))
                 order by ordem), '[]')
            from metrica);
end $$;

-- ---------- inicio ----------
create or replace function multiplica.inicio(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
  reg uuid;
  ctx text;
  nums jsonb;
  acoes jsonb := '[]';
  v bigint;
begin
  if c.organizacao_id is not null then
    return jsonb_build_object('contexto', 'organizacao') || organizacao_resumo(p_acesso);
  end if;
  select * into ca from campanha where id = c.campanha_id;
  reg := ctx_regiao(c);
  ctx := case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end;
  nums := numeros(c.campanha_id, c.raiz, reg, c.pessoa_id, ctx);
  if c.perfil_tipo <> 'acesso_total' then
    nums := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(nums) x where x ->> 'chave' <> 'pedidos_abertos');
  end if;

  -- Próximas ações: até 3, cada uma abre a lista já filtrada.
  -- Primeiro, o pedido do titular com o prazo mais curto (Acesso total).
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pedidos_abertos';
  if v > 0 then
    acoes := acoes || (select jsonb_build_object(
               'texto', format('Atenda o pedido de exclusão de um titular. Prazo até %s.',
                               to_char(t.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')),
               'chave', 'pedidos_abertos', 'valor', v, 'pedido', t.id, 'prazo_em', t.prazo_em)
                         from pedido_titular t
                        where t.campanha_id = c.campanha_id and t.atendido_em is null
                        order by t.prazo_em, t.id limit 1);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'sem_contato';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Chame %s %s sem contato registrado.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'sem_contato', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pendentes';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Confirme o celular de %s %s.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'pendentes', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'novos_7d';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Dê boas-vindas a %s %s que %s em 7 dias.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end,
                                         case when v = 1 then 'entrou' else 'entraram' end), 'chave', 'novos_7d', 'valor', v);
  end if;

  return jsonb_build_object(
    'contexto', 'campanha',
    'perfil', c.perfil_tipo,
    'candidatura', apresentacao(null, c.via_organizacao, c.campanha_id) -> 'candidatura',
    'meu_link', (select slug from link where dono_pessoa = c.pessoa_id and tipo = 'pessoal'),
    'acoes', (select coalesce(jsonb_agg(a), '[]') from (select a from jsonb_array_elements(acoes) a limit 3) t),
    'numeros', nums,
    'meta', case when ctx = 'acesso_total' and c.raiz is null and reg is null then
              jsonb_build_object('pessoas', ca.meta_pessoas,
                                 'valor', (select (x ->> 'valor')::bigint from jsonb_array_elements(nums) x
                                            where x ->> 'chave' = 'rede_total')) end,
    'crescimento', (select coalesce(jsonb_agg(jsonb_build_object('dia', g.dia::date, 'entradas', coalesce(e.n, 0)) order by g.dia), '[]')
                      from generate_series(dia_br(now()) - 29, dia_br(now()), interval '1 day') as g (dia)
                      left join (select (x.entrada_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n
                                   from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                                  where x.entrada_em >= now() - interval '31 days'
                                  group by 1) e on e.dia = g.dia::date),
    'ultimas', (select coalesce(jsonb_agg(pessoa_json(u, c.ver_dados) order by u.entrada_em desc), '[]')
                  from (select * from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                         order by x.entrada_em desc limit 5) u),
    'fontes', case when ctx = 'acesso_total' then
                (select coalesce(jsonb_agg(jsonb_build_object('pessoa_id', f.fonte_inicial,
                                                              'nome', case when c.ver_dados then fp.nome end,
                                                              'novos_14d', f.n,
                                                              'filtro', jsonb_build_object('fonte', f.fonte_inicial, 'chave', 'novos_14d'))
                                           order by f.n desc), '[]')
                   from (select x.fonte_inicial, count(*) as n
                           from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "novos_14d"}') x
                          where x.fonte_inicial <> x.id
                          group by 1 order by 2 desc limit 5) f
                   join pessoa fp on fp.id = f.fonte_inicial) end);
end $$;

-- ---------- pessoas_listar ----------
create or replace function multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_validar(p_filtro);
  camp uuid;
  raiz ltree;
  reg uuid;
  eu uuid;
  ver boolean;
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  total bigint;
begin
  if c.organizacao_id is not null then
    -- Organização: todas as pessoas da campanha ligada, sem depender de consentimento.
    -- O perfil "Organização (só números)" não recebe a lista.
    camp := (f ->> 'campanha')::uuid;
    perform exigir_campanha_da_organizacao(c, camp);
    perform exigir(c, 'dados');
    f := f - 'campanha';
    ver := true;
  else
    camp := c.campanha_id;
    raiz := c.raiz;
    reg := ctx_regiao(c);
    eu := c.pessoa_id;
    ver := c.ver_dados;
    f := f - 'campanha';
  end if;
  select count(*) into total from pessoas_filtradas(camp, raiz, reg, eu, f);
  return jsonb_build_object(
    'total', total,
    'pagina', pg,
    'por_pagina', 50,
    'filtro', f,
    'linhas', (select coalesce(jsonb_agg(
                 pessoa_json(x, ver)
                 order by x.entrada_em desc, x.id), '[]')
                 from (select * from pessoas_filtradas(camp, raiz, reg, eu, f) y
                        order by y.entrada_em desc, y.id offset (pg - 1) * 50 limit 50) x));
end $$;

-- ---------- planilha ----------
create or replace function multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_validar(p_filtro);
  linhas jsonb;
  camp uuid;
begin
  if c.organizacao_id is not null then
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    elsif p_qual = 'pessoas' then
      camp := (f ->> 'campanha')::uuid;
      perform exigir_campanha_da_organizacao(c, camp);
      perform exigir(c, 'dados');
      select coalesce(jsonb_agg(pessoa_json(y, true) order by y.entrada_em desc), '[]')
        into linhas
        from pessoas_filtradas(camp, null, null, null, f - 'campanha') y;
    else
      perform erro('planilha_invalida', 'A organização baixa números ou pessoas.');
    end if;
  else
    case p_qual
      when 'pessoas' then
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados) order by y.entrada_em desc), '[]') into linhas
          from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f - 'campanha') y;
      when 'numeros' then
        linhas := numeros(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id,
                          case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end);
        if c.perfil_tipo <> 'acesso_total' then
          linhas := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(linhas) x
                      where x ->> 'chave' <> 'pedidos_abertos');
        end if;
      when 'links' then
        linhas := link_listar(p_acesso);
      when 'gastos' then
        linhas := gasto_listar(p_acesso);
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, números, links ou gastos.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $$;

-- ---------- link_criar ----------
create or replace function multiplica.link_criar(p_acesso uuid, p_slug text, p_tipo text, p_rotulo text default null,
                                                 p_dono uuid default null, p_perfil uuid default null,
                                                 p_validade timestamptz default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  if c.organizacao_id is not null then
    perform erro('sem_permissao', 'A organização usa o próprio convite de candidatura.');
  end if;
  if p_tipo not in ('nomeado', 'equipe') then
    perform erro('tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.');
  end if;
  if c.perfil_tipo <> 'acesso_total' then
    -- Liderança cria só link nomeado com ela mesma como dona.
    if p_tipo <> 'nomeado' or coalesce(p_dono, c.pessoa_id) is distinct from c.pessoa_id then
      perform erro('sem_permissao', 'Seu perfil cria só link nomeado em seu nome.');
    end if;
    p_dono := c.pessoa_id;
  else
    perform exigir(c, 'editar');
    if p_dono is not null then
      perform exigir_escopo(c, p_dono);
    end if;
  end if;
  begin
    insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo, rotulo, perfil_id, validade, criado_por)
    values (p_slug, c.campanha_id, c.via_organizacao, p_dono, p_tipo, nullif(btrim(p_rotulo), ''), p_perfil, p_validade, c.membro_id)
    returning * into l;
  exception when unique_violation then
    perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'link_criar', 'link', l.slug, jsonb_build_object('tipo', p_tipo));
  return jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo);
end $$;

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
                  where t.versao = termo_vigente(t.tipo) and t.tipo <> 'organizacao'),
      'quem_ve', quem_ve(l.slug),
      'exclusao', 'Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados.');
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

    -- O consentimento "organizacao" deixou de existir como trava (seção 8.6): a organização vê sempre.
    foreach t in array array['cadastro', 'mensagens'] loop
      if coalesce(d -> 'consentimentos' ->> t, 'false') = 'true' then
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

-- ---------- titular_pedir ----------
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
  -- A organização vê o cadastro sempre (seção 8.6). O pedido antigo devolve erro com código estável.
  if v_tipo = 'revogar_organizacao' then
    return falha('tipo_indisponivel', 'A organização da candidatura vê o cadastro, como diz o convite. Para sair, peça a exclusão do cadastro.');
  end if;
  if v_tipo not in ('excluir', 'parar_mensagens') then
    return falha('tipo_invalido', 'Escolha o pedido: excluir o cadastro ou parar as mensagens.');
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
