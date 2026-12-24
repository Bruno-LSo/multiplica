-- Multiplica 45: o que a tela esconde o banco recusa (defeito P1 e pedido 4 das telas).
-- Cada leitura com login passa a exigir 1 dos destinos das telas que a usam. Acesso total sempre passa.
-- Liderança deixa de receber as metas da candidatura: o perfil não tem Ajustes.
-- Registrar contato pede a permissão de editar. A Liderança continua a registrar: é o trabalho dela.

create or replace function multiplica.pode_destino(c multiplica.contexto, p_destinos text[])
returns boolean language sql immutable
set search_path = pg_catalog
as $$ select c.perfil_tipo = 'acesso_total' or coalesce(c.destinos, '{}') && p_destinos $$;

create or replace function multiplica.exigir_destino(c multiplica.contexto, p_destinos text[])
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if not pode_destino(c, p_destinos) then
    perform erro('sem_permissao', 'Seu perfil não abre esta área. Peça a quem tem Acesso total.');
  end if;
end $$;

CREATE OR REPLACE FUNCTION multiplica.inicio(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
  reg uuid;
  ctx text;
  nums jsonb;
  acoes jsonb := '[]';
  v bigint;
  fontes jsonb;
  dias jsonb;
begin
  perform exigir_destino(c, case when c.organizacao_id is null then array['inicio', 'planilhas'] else array['candidaturas', 'marca'] end);
  if c.organizacao_id is not null then
    return jsonb_build_object('contexto', 'organizacao') || organizacao_resumo(p_acesso);
  end if;
  select * into ca from campanha where id = c.campanha_id;
  reg := ctx_regiao(c);
  ctx := case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end;
  nums := numeros_do_acesso(c);

  -- Próximas ações: até 3, cada uma abre a lista já filtrada.
  -- Primeiro, o pedido do titular com o prazo mais curto.
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pedidos_abertos';
  if v > 0 then
    acoes := acoes || (select jsonb_build_object(
               'texto', format('Atenda o pedido de exclusão de um titular. Prazo até %s.',
                               to_char(t.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')),
               'chave', 'pedidos_abertos', 'valor', v, 'pedido', t.id, 'prazo_em', t.prazo_em)
                         from pedidos_do_acesso(c) t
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

  if c.raiz is null and reg is null then
    -- Rede inteira: 1 contagem por dia, pelos limites do dia em São Paulo. O banco lê só o índice.
    select jsonb_agg(jsonb_build_object('dia', g.dia::date, 'entradas', e.n) order by g.dia) into dias
      from generate_series(dia_br(now()) - 29, dia_br(now()), interval '1 day') as g (dia)
      cross join lateral (select count(*) as n
                            from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                           where x.entrada_em >= (g.dia::date)::timestamp at time zone 'America/Sao_Paulo'
                             and x.entrada_em < (g.dia::date + 1)::timestamp at time zone 'America/Sao_Paulo') e;
  else
    -- Parte da rede: 1 leitura da área, agrupada por dia.
    select jsonb_agg(jsonb_build_object('dia', g.dia::date, 'entradas', coalesce(e.n, 0)) order by g.dia) into dias
      from generate_series(dia_br(now()) - 29, dia_br(now()), interval '1 day') as g (dia)
      left join (select dia_br(x.entrada_em) as dia, count(*) as n
                   from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                  where x.entrada_em >= desde_dias(30) group by 1) e on e.dia = g.dia::date;
  end if;
  if ctx = 'acesso_total' then
    select coalesce(jsonb_agg(jsonb_build_object('pessoa_id', f.fonte_inicial,
                                                 'nome', case when c.ver_dados then nome_mostrar(fp.nome, fp.nome_exibicao) end,
                                                 'novos_14d', f.n,
                                                 'filtro', jsonb_build_object('fonte', f.fonte_inicial, 'chave', 'novos_14d'))
                              order by f.n desc), '[]') into fontes
      from (select x.fonte_inicial, count(*) as n
              from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "novos_14d"}') x
             where x.fonte_inicial <> x.id
             group by 1 order by 2 desc limit 5) f
      join pessoa fp on fp.id = f.fonte_inicial;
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
    'crescimento', dias,
    'ultimas', (select coalesce(jsonb_agg(l.linha order by l.ordem), '[]')
                  from pessoas_linhas(array(select x.id from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                                             order by x.entrada_em desc, x.id limit 5), c.ver_dados, reg) l),
    'fontes', fontes);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.organizacao_resumo(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'organizacao');
  perform exigir_destino(c, array['candidaturas', 'marca']);
  return jsonb_build_object(
    'organizacao', apresentacao(null, c.organizacao_id, null),
    'organizacao_nome', (select o.nome from organizacao o where o.id = c.organizacao_id),
    'exibicao', (select o.exibicao from organizacao o where o.id = c.organizacao_id),
    'candidaturas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'campanha_id', oc.campanha_id,
               'desde', oc.desde,
               'apresentacao', apresentacao(null, c.organizacao_id, oc.campanha_id) -> 'candidatura',
               'numeros', numeros(oc.campanha_id, null, null, null, 'organizacao'))
             order by ca.nome_urna)
        from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
       where oc.organizacao_id = c.organizacao_id and oc.situacao = 'ativa'), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_do_acesso(c, p_filtro);
  a record;
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  total bigint;
  ids uuid[];
begin
  -- Gastos e Equipe têm o campo de escolher pessoa: só com a busca por texto.
  perform exigir_destino(c, case when c.organizacao_id is not null then array['candidaturas']
                                 else array['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes', 'planilhas']
                                      || case when btrim(coalesce(f ->> 'texto', '')) <> '' then array['gastos', 'equipe'] else '{}' end end);
  select * into a from alcance(c, (f ->> 'campanha')::uuid);
  if c.organizacao_id is not null then
    -- O perfil "Organização (só números)" não recebe a lista.
    perform exigir(c, 'dados');
  end if;
  f := f - 'campanha';
  ids := array(select y.id from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, f) y
                order by y.entrada_em desc, y.id offset (pg - 1) * 50 limit 50);
  -- A última página já diz o total. Só a página cheia (ou vazia, depois do fim) pede a contagem.
  if cardinality(ids) between 1 and 49 or (pg = 1 and cardinality(ids) = 0) then
    total := (pg - 1)::bigint * 50 + cardinality(ids);
  else
    select count(*) into total from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, f);
  end if;
  return jsonb_build_object(
    'total', total,
    'pagina', pg,
    'por_pagina', 50,
    'filtro', f,
    'linhas', (select coalesce(jsonb_agg(l.linha order by l.ordem), '[]')
                 from pessoas_linhas(ids, a.ver, a.reg) l));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pessoa_abrir(p_acesso uuid, p_pessoa uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  p pessoa;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes']);
  perform exigir_escopo(c, p_pessoa);
  select * into p from pessoa where id = p_pessoa;
  return (select l.linha from pessoas_linhas(array[p.id], c.ver_dados, ctx_regiao(c)) l) || jsonb_strip_nulls(jsonb_build_object(
    'nome_completo', case when c.ver_dados then p.nome end,
    'nome_exibicao', case when c.ver_dados then p.nome_exibicao end,
    'cpf_informado', case when c.ver_dados then p.cpf_hash is not null end,
    'nascimento', case when c.ver_dados then p.nascimento end,
    'segmento', (select nome from segmento where chave = p.segmento),
    'endereco', case when c.ver_dados and (p.cep is not null or p.logradouro is not null) then jsonb_strip_nulls(jsonb_build_object(
                  'cep', p.cep, 'logradouro', p.logradouro, 'numero', p.numero, 'sem_numero', p.sem_numero,
                  'complemento', p.complemento, 'bairro', p.bairro)) end,
    'titulo', case when c.ver_dados and p.titulo_eleitor is not null then
                jsonb_build_object('numero', p.titulo_eleitor, 'zona', p.zona, 'secao', p.secao) end,
    'canal', (select nome from canal where chave = p.canal),
    'entrou_pelo_link', slug_de_entrada(c, p.link_slug),
    'meu_link', slug_da_pessoa(c, p.id),
    'fonte_inicial', p.fonte_inicial,
    'trilha', (select jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                   'nivel', a.nivel, 'papel', a.papel) order by a.nivel)
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)),
    'redes', case when c.ver_dados then (
               select jsonb_agg(norm_rede(r.rede, r.identificador) order by rs.ordem)
                 from pessoa_rede r join rede_social rs on rs.chave = r.rede where r.pessoa_id = p.id) end,
    'consentimentos', (select jsonb_agg(jsonb_build_object('tipo', k.tipo, 'versao', k.termo_versao, 'aceito_em', k.aceito_em,
                                                           'revogado_em', k.revogado_em) order by k.aceito_em)
                         from consentimento k where k.pessoa_id = p.id),
    'contatos', (select jsonb_agg(jsonb_build_object('tipo', k.tipo, 'resultado', k.resultado, 'quando', k.quando)
                                  order by k.quando desc)
                   from contato_feito k where k.pessoa_id = p.id),
    'rede', metrica_valor(p.campanha_id, p.caminho, ctx_regiao(c), p.id, 'rede_total')));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid DEFAULT NULL::uuid, p_filtro jsonb DEFAULT NULL::jsonb, p_raizes boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_do_acesso(c, p_filtro) - 'campanha';
  novo boolean := p_filtro is not null or coalesce(p_raizes, false);
  -- Quem só vê a própria rede não tem fonte inicial acima dela: abre sempre nela.
  alvo uuid := coalesce(p_pessoa, case when c.raiz is not null or not coalesce(p_raizes, false) then c.pessoa_id end);
  p pessoa;
  reg uuid := ctx_regiao(c);
  prof integer;
  d7 timestamptz := desde_dias(7);
  d14 timestamptz := desde_dias(14);
  v record;
  saida jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['pessoas', 'minha_rede', 'mapa']);
  if alvo is not null then
    perform exigir_escopo(c, alvo);
    select * into p from pessoa where id = alvo;
  end if;
  prof := coalesce(nlevel(p.caminho), 0);
  with parte as (
    select subpath(y.caminho, prof, 1)::text::bigint as seq, y.municipio_cod,
           count(*) filter (where nlevel(y.caminho) = prof + 1) as ela,
           count(*) filter (where nlevel(y.caminho) > prof + 1) as rede,
           count(*) filter (where nlevel(y.caminho) > prof + 1 and y.entrada_em >= d14) as novos_14d,
           count(*) filter (where y.entrada_em >= d14) as todos_14d,
           count(*) filter (where y.entrada_em >= d7) as todos_7d
      from conta_pessoas(c.campanha_id, coalesce(p.caminho, c.raiz), reg, c.pessoa_id, f) y
     group by 1, 2),
  ramo as (
    select seq, sum(ela) as ela, sum(rede) as rede, sum(novos_14d) as novos_14d from parte group by 1),
  visivel as (
    select x.id, x.entrada_em, coalesce(r.ela, 0) as ela, coalesce(r.rede, 0) as rede, coalesce(r.novos_14d, 0) as novos_14d
      from escopo_pessoas(c.campanha_id, c.raiz, reg) x left join ramo r on r.seq = x.seq
     where ((alvo is null and x.nivel = 0) or x.indicado_por = alvo) and (f = '{}' or r.seq is not null)),
  linhas as (
    select l.id, l.ordem, l.linha
      from pessoas_linhas(array(select id from visivel order by entrada_em, id) || alvo, c.ver_dados, reg) l)
  select (select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', w.rede, 'novos_14d', w.novos_14d)
                                    || case when novo then jsonb_build_object('combina', w.ela > 0) else '{}' end order by l.ordem), '[]')
            from linhas l join visivel w on w.id = l.id) as diretas,
         (select l.linha from linhas l where l.id = alvo) as pessoa,
         (select jsonb_build_object('rede', coalesce(sum(ela + rede), 0), 'diretas', coalesce(sum(ela), 0), 'novos_7d', coalesce(sum(todos_7d), 0),
                                    'novos_14d', coalesce(sum(todos_14d), 0), 'cidades', count(distinct municipio_cod)) from parte) as numeros,
         (select coalesce(sum(ela + rede), 0) from ramo) as total,
         (select coalesce(sum(ela + rede), 0) from visivel) as visto
    into v;
  if alvo is null then
    saida := jsonb_build_object('pessoa', null, 'diretas', v.diretas);
  else
    saida := jsonb_build_object(
      'pessoa', v.pessoa,
      'meu_link', slug_da_pessoa(c, p.id),
      -- Os números da pessoa vêm sempre sem o filtro. Sem filtro, saem da mesma leitura dos ramos.
      'numeros', case when f = '{}' then v.numeros else rede_numeros(c.campanha_id, p.caminho, reg, p.id) end,
      'diretas', v.diretas,
      'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                              'nivel', a.nivel) order by a.nivel), '[]')
                   from pessoa a
                  where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                    and (c.raiz is null or a.caminho <@ c.raiz)));
  end if;
  return saida || case when novo then jsonb_build_object('filtro', f, 'total', v.total, 'fora', v.total - v.visto) else '{}' end;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.liderancas_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_do_acesso(c, p_filtro);
  so_14d constant jsonb := '{"chave": "novos_14d"}';
  a record;
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  ids uuid[];
  total bigint;
begin
  perform exigir_destino(c, array['pessoas', 'minha_rede'] || case when c.organizacao_id is null then '{}' else array['candidaturas'] end);
  select * into a from alcance(c, (f ->> 'campanha')::uuid);
  if c.organizacao_id is not null then
    perform exigir(c, 'dados');
  end if;
  f := filtro_com_grupo(f - 'campanha', 'liderancas');
  with lider as (
    select y.id, y.seq, y.entrada_em from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, f) y),
  entrou as (
    select s::bigint as seq, count(*) as n
      from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, so_14d) d
      cross join lateral unnest(string_to_array(ltree2text(d.caminho), '.')) s
     where s::bigint <> d.seq
     group by 1)
  select (select count(*) from lider),
         array(select l.id from lider l left join entrou e on e.seq = l.seq
                order by coalesce(e.n, 0) desc, l.entrada_em desc, l.id offset (pg - 1) * 50 limit 50)
    into total, ids;
  return jsonb_build_object(
    'total', total,
    'pagina', pg,
    'por_pagina', 50,
    'filtro', f,
    'linhas', (select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', r.rede, 'novos_14d', r.novos_14d) order by l.ordem), '[]')
                 from pessoas_linhas(ids, a.ver, a.reg) l join redes_de(a.camp, ids, a.reg) r on r.id = l.id));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.mapa_dados(p_acesso uuid, p_indicador text DEFAULT 'rede_total'::text, p_campanha uuid DEFAULT NULL::uuid, p_filtro jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ind text := coalesce(p_indicador, 'rede_total');
  pedido jsonb := filtro_do_acesso(c, p_filtro);
  f jsonb;
  a record;
begin
  perform exigir_destino(c, case when c.organizacao_id is null then array['mapa', 'pessoas', 'minha_rede', 'inicio'] else array['candidaturas'] end);
  perform filtro_validar(jsonb_build_object('chave', ind));
  select * into a from alcance(c, coalesce(p_campanha, (pedido ->> 'campanha')::uuid));
  f := filtro_com_grupo(pedido - 'campanha', ind);
  return (
    select jsonb_build_object(
             'indicador', ind,
             'total', coalesce(sum(x.n), 0),
             'municipios', coalesce(jsonb_agg(jsonb_build_object('cod', m.cod_ibge, 'nome', m.nome, 'uf', m.uf, 'valor', x.n)
                                              order by x.n desc, m.nome), '[]'))
      from (select y.municipio_cod, case when ind = 'cidades' then 1 else count(*) end as n
              from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, f) y
             group by 1) x
      join municipio m on m.cod_ibge = x.municipio_cod)
    || case when pedido = '{}' then '{}' else jsonb_build_object('filtro', pedido - 'campanha') end;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.regiao_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  muns jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['mapa', 'pessoas', 'minha_rede', 'equipe', 'ajustes']);
  -- 1 leitura da rede por município; cada região soma os dela, com as de dentro e sem as exceções.
  select coalesce(jsonb_object_agg(y.municipio_cod, y.n), '{}') into muns
    from (select x.municipio_cod, count(*) as n
            from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x group by 1) y;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'nome', r.nome, 'nivel', r.nivel, 'pai', r.pai, 'cor', r.cor,
             'municipios', (select coalesce(jsonb_agg(jsonb_build_object('cod', rm.municipio_cod, 'excecao', rm.excecao)), '[]')
                              from regiao_municipio rm where rm.regiao_id = r.id),
             'pessoas', x.atual,
             'atual', x.atual,
             'meta', (select jsonb_build_object('id', m.id, 'pessoas', m.pessoas, 'ate', m.ate)
                        from meta m where m.campanha_id = r.campanha_id and m.alvo_tipo = 'regiao'
                         and m.alvo_id = r.id::text and m.removido_em is null),
             'filtro', meta_filtro('regiao', r.id::text))
           order by r.nivel, r.nome)
      from regiao r
      cross join lateral (select coalesce(sum((muns ->> k)::bigint), 0) as atual from regiao_municipios(r.id) k offset 0) x
     where r.campanha_id = c.campanha_id), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
 SET plan_cache_mode TO 'force_generic_plan'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  slugs text[];
begin
  perform exigir_destino(c, array['convites', 'planilhas']);
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  -- As 2 pontas da busca usam índice; convite_ve decide.
  slugs := array(select l.slug from link l
                  where l.campanha_id = c.campanha_id and l.tipo <> 'pessoal' and convite_ve(c, l)
                 union select l.slug from link l where l.dono_pessoa = c.pessoa_id and convite_ve(c, l));
  return coalesce((
    with k as (
      select x.link_slug as slug, dia_br(x.entrada_em) as dia, count(*) as n
        from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
       where x.link_slug = any (slugs)
       group by 1, 2)
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'vencido', l.validade is not null and l.validade < now(),
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome_mostrar(nome, nome_exibicao) from pessoa where id = l.dono_pessoa) end,
             'perfil', (select nome from perfil where id = l.perfil_id),
             'pode_mudar', convite_edita(c, l),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', (select coalesce(sum(k.n), 0) from k where k.slug = l.slug),
             'filtro', jsonb_build_object('link', l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object(
                                'dia', d.dia, 'visitas', d.visitas, 'cadastros', coalesce(k.n, 0),
                                'filtro', jsonb_build_object('link', l.slug, 'entrada_de', d.dia, 'entrada_ate', d.dia))
                              order by d.dia), '[]')
                        from link_dia d left join k on k.slug = d.slug and k.dia = d.dia
                       where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
     where l.slug = any (slugs)), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_dias(p_acesso uuid, p_slug text, p_de date DEFAULT NULL::date, p_ate date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
  v_ate date := coalesce(p_ate, dia_br(now()));
  v_de date := coalesce(p_de, v_ate - 29);
  f jsonb;
begin
  perform exigir_destino(c, array['convites']);
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null or not coalesce(convite_ve(c, l), false) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  if v_de > v_ate or v_ate - v_de > 365 then
    perform erro('periodo_invalido', 'Escolha um período de 1 a 366 dias, com o início antes do fim.');
  end if;
  f := jsonb_build_object('link', l.slug, 'entrada_de', v_de, 'entrada_ate', v_ate);
  return (
    with k as (
      select dia_br(x.entrada_em) as dia, count(*) as n
        from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f) x group by 1),
    dias as (
      select g::date as dia, coalesce(d.visitas, 0) as visitas, coalesce(k.n, 0) as cadastros
        from generate_series(v_de, v_ate, interval '1 day') g
        left join link_dia d on d.slug = l.slug and d.dia = g::date
        left join k on k.dia = g::date)
    select jsonb_build_object(
             'slug', l.slug, 'de', v_de, 'ate', v_ate, 'visitas', sum(visitas), 'cadastros', sum(cadastros), 'filtro', f,
             'dias', jsonb_agg(jsonb_build_object('dia', dia, 'visitas', visitas, 'cadastros', cadastros,
                                 'filtro', jsonb_build_object('link', l.slug, 'entrada_de', dia, 'entrada_ate', dia)) order by dia))
      from dias);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.meta_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid;
  restrito boolean;
  muns jsonb;
  redes jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['ajustes']);
  reg := ctx_regiao(c);
  restrito := c.raiz is not null or reg is not null;
  -- 1 leitura da rede por município serve à meta da campanha, das regiões e dos municípios. Meta de pessoa conta a rede
  -- dela, por conjunto. Perfil que vê parte da rede só recebe meta de pessoa.
  if not restrito then
    select coalesce(jsonb_object_agg(y.municipio_cod, y.n), '{}') into muns
      from (select x.municipio_cod, count(*) as n
              from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x group by 1) y;
  end if;
  select jsonb_object_agg(d.id, d.rede) into redes
    from redes_de(c.campanha_id, array(select m.alvo_id::uuid from meta m
                                        where m.campanha_id = c.campanha_id and m.alvo_tipo = 'pessoa' and m.removido_em is null), reg) d;
  return coalesce((
    select jsonb_agg(x.linha order by x.ordem, x.nome, x.id)
      from (
        select jsonb_build_object('id', ca.id, 'alvo_tipo', 'campanha', 'alvo_id', null, 'alvo_nome', ca.nome_urna,
                                  'pessoas', ca.meta_pessoas, 'ate', ca.meta_ate,
                                  'atual', (select coalesce(sum(v::bigint), 0) from jsonb_each_text(muns) t (k, v)),
                                  'filtro', '{}'::jsonb) as linha,
               0 as ordem, ca.nome_urna as nome, ca.id
          from campanha ca
         where ca.id = c.campanha_id and ca.meta_pessoas is not null and not restrito
        union all
        select jsonb_build_object('id', m.id, 'alvo_tipo', m.alvo_tipo, 'alvo_id', m.alvo_id,
                                  'alvo_nome', case m.alvo_tipo
                                                 when 'regiao' then r.nome
                                                 when 'municipio' then mu.nome || ' (' || mu.uf || ')'
                                                 when 'pessoa' then case when c.ver_dados then nome_mostrar(pe.nome, pe.nome_exibicao) end end,
                                  'pessoas', m.pessoas, 'ate', m.ate,
                                  'atual', case m.alvo_tipo
                                             when 'regiao' then (select coalesce(sum((muns ->> k)::bigint), 0) from regiao_municipios(r.id) k)
                                             when 'municipio' then coalesce((muns ->> m.alvo_id)::bigint, 0)
                                             else (redes ->> m.alvo_id)::bigint end,
                                  'filtro', meta_filtro(m.alvo_tipo, m.alvo_id)),
               case m.alvo_tipo when 'regiao' then 1 when 'municipio' then 2 else 3 end,
               coalesce(r.nome, mu.nome, case when c.ver_dados then pe.nome end), m.id
          from meta m
          left join regiao r on m.alvo_tipo = 'regiao' and r.id::text = m.alvo_id
          left join municipio mu on m.alvo_tipo = 'municipio' and mu.cod_ibge = m.alvo_id
          left join pessoa pe on pe.id = case when m.alvo_tipo = 'pessoa' then m.alvo_id::uuid end
         where m.campanha_id = c.campanha_id and m.removido_em is null and m.alvo_tipo <> 'campanha'
           and (m.alvo_tipo <> 'pessoa' or pe.removido_em is null)
           and (not restrito or (m.alvo_tipo = 'pessoa' and no_escopo(c, pe.id)))
      ) x), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.gasto_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  perform exigir_destino(c, array['gastos']);
  return (
    with g as (
      select g.*, t.nome as tipo_nome,
             (select coalesce(sum(pg.valor), 0) from pagamento pg where pg.gasto_id = g.id) as pago
        from gasto g join tipo_gasto t on t.chave = g.tipo_gasto
       where g.campanha_id = c.campanha_id)
    select jsonb_build_object(
      'gastos', coalesce(jsonb_agg(jsonb_build_object(
                  'id', g.id, 'tipo_gasto', g.tipo_gasto, 'tipo_nome', g.tipo_nome,
                  'pessoa_id', g.pessoa_id,
                  'valor_combinado', g.valor_combinado,
                  'pago', g.pago,
                  'saldo', g.valor_combinado - g.pago,
                  'contrato_arquivo', g.contrato_arquivo, 'lancado_spce', g.lancado_spce,
                  'registrado_por', g.registrado_por, 'aprovado_por', g.aprovado_por, 'aprovado_em', g.aprovado_em,
                  'criado_em', g.criado_em,
                  'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.id, 'data', pg.data, 'valor', pg.valor,
                                                                             'forma', pg.forma, 'comprovante_arquivo', pg.comprovante_arquivo)
                                                          order by pg.data, pg.criado_em), '[]')
                                   from pagamento pg where pg.gasto_id = g.id))
                  || case when c.ver_dados then jsonb_build_object('pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = g.pessoa_id))
                          else '{}' end
                order by g.criado_em desc, g.id), '[]'),
      'totais', jsonb_build_object(
                  'gastos', count(g.id),
                  'combinado', coalesce(sum(g.valor_combinado), 0),
                  'pago', coalesce(sum(g.pago), 0),
                  'saldo', coalesce(sum(g.valor_combinado - g.pago), 0),
                  'aprovados', count(g.id) filter (where g.aprovado_por is not null),
                  'combinado_aprovado', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is not null), 0),
                  'a_aprovar', count(g.id) filter (where g.aprovado_por is null),
                  'combinado_a_aprovar', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is null), 0)))
      from g);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb;
  g jsonb;
  linhas jsonb;
  a record;
  ids uuid[];
  h jsonb;
  corte jsonb := '{}';
begin
  if p_qual = 'historico' then
    -- Até 20.000 linhas, das mais novas às mais antigas. A saída diz o total e se cortou: o resto sai por período.
    f := coalesce(p_filtro, '{}');
    h := historico_pagina(c, f, 0, 20000);
    linhas := h -> 'linhas';
    corte := jsonb_build_object('total', h -> 'total', 'limite', 20000, 'cortada', (h ->> 'total')::bigint > 20000);
  elsif p_qual in ('equipe', 'acessos') then
    f := '{}';
    linhas := equipe_listar(p_acesso);
  elsif p_qual = 'perfis' then
    f := '{}';
    linhas := perfil_listar(p_acesso);
  elsif p_qual = 'links' then
    f := '{}';
    linhas := link_listar(p_acesso);
  elsif p_qual in ('pessoas', 'liderancas') then
    -- As mesmas pessoas da tela, com o mesmo filtro, sem página.
    perform exigir_destino(c, case when c.organizacao_id is null then array['planilhas', 'pessoas', 'minha_rede', 'mapa'] else array['candidaturas'] end);
    f := filtro_do_acesso(c, p_filtro);
    select * into a from alcance(c, (f ->> 'campanha')::uuid);
    if c.organizacao_id is not null then
      perform exigir(c, 'dados');
    end if;
    if p_qual = 'liderancas' then
      f := case when f ? 'chave' then filtro_com_grupo(f, 'liderancas') else f || '{"chave": "liderancas"}' end;
    end if;
    g := f - 'campanha';
    ids := array(select y.id from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, g) y order by y.entrada_em desc, y.id);
    if p_qual = 'pessoas' then
      select coalesce(jsonb_agg(l.linha || case when a.ver then jsonb_build_object('nome_completo', y.nome) else '{}' end order by l.ordem), '[]')
        into linhas
        from pessoas_linhas(ids, a.ver, a.reg) l join pessoa y on y.id = l.id;
    else
      select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', r.rede) order by l.ordem), '[]')
        into linhas
        from pessoas_linhas(ids, a.ver, a.reg) l join redes_de(a.camp, ids, a.reg) r on r.id = l.id;
    end if;
  elsif c.organizacao_id is not null then
    f := filtro_validar(p_filtro);
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    else
      perform erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe, perfis ou histórico.');
    end if;
  else
    f := filtro_validar(p_filtro);
    case p_qual
      when 'numeros' then
        perform exigir_destino(c, array['planilhas', 'inicio']);
        linhas := numeros_do_acesso(c);
      when 'gastos' then
        linhas := gasto_listar(p_acesso) -> 'gastos';
      when 'metas' then
        linhas := meta_listar(p_acesso);
      when 'cenarios' then
        linhas := cenario_listar(p_acesso);
      when 'aliados' then
        linhas := aliado_listar(p_acesso);
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, gastos, equipe, perfis, metas, cenários, aliados ou histórico.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)) || corte);
  return jsonb_build_object('qual', p_qual, 'linhas', linhas) || corte;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pessoa_acao(p_acesso uuid, p_ids uuid[], p_acao text, p_valor jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ids uuid[];
  n integer := 0;
  v jsonb := coalesce(p_valor, '{}');
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes']);
  if p_ids is null or cardinality(p_ids) = 0 then
    perform erro('nada_escolhido', 'Escolha 1 pessoa ou mais.');
  end if;
  if cardinality(p_ids) > 5000 then
    perform erro('escolha_demais', 'Escolha até 5.000 pessoas por vez.');
  end if;
  select array_agg(distinct x.id) into ids
    from escopo_pessoas(c.campanha_id, c.raiz, ctx_regiao(c)) x
   where x.id = any (p_ids);
  if coalesce(cardinality(ids), 0) <> (select count(distinct i) from unnest(p_ids) i) then
    perform erro('fora_do_escopo', 'Uma ou mais pessoas não estão na sua área.');
  end if;

  case p_acao
    when 'registrar_contato' then
      if c.perfil_tipo <> 'lideranca' then
        perform exigir(c, 'editar');
      end if;
      if coalesce(v ->> 'tipo', '') not in ('mensagem', 'ligacao', 'visita', 'evento')
         or coalesce(v ->> 'resultado', '') not in ('respondeu', 'sem_resposta', 'confirmou_apoio', 'numero_errado', 'pediu_para_sair') then
        perform erro('contato_invalido', 'Escolha o tipo e o resultado do contato na lista.');
      end if;
      insert into contato_feito (campanha_id, pessoa_id, por_membro, tipo, resultado)
      select c.campanha_id, i, c.membro_id, v ->> 'tipo', v ->> 'resultado' from unnest(ids) i;
      get diagnostics n = row_count;
    when 'marcar_confirmado' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'confirmado', celular_confirmado_em = now()
       where id = any (ids) and situacao <> 'confirmado';
      get diagnostics n = row_count;
    when 'marcar_pendente' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'pendente', celular_confirmado_em = null
       where id = any (ids) and situacao <> 'pendente';
      get diagnostics n = row_count;
    when 'mudar_papel' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      if coalesce(v ->> 'papel', '') not in ('lideranca', 'apoiador', 'coordenacao') then
        perform erro('papel_invalido', 'Escolha o papel na lista: liderança, apoiador ou coordenação.');
      end if;
      update pessoa set papel = v ->> 'papel' where id = any (ids) and papel <> 'candidato' and papel <> v ->> 'papel';
      get diagnostics n = row_count;
    when 'remover' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      update pessoa set removido_em = now() where id = any (ids) and papel <> 'candidato' and removido_em is null;
      get diagnostics n = row_count;
    when 'nome_exibicao' then
      -- Nome que aparece (D22): 1 pessoa por vez; vazio ou nulo volta ao nome completo.
      perform exigir(c, 'editar');
      perform exigir(c, 'dados');
      if cardinality(ids) <> 1 then
        perform erro('escolha_uma', 'Escolha 1 pessoa para mudar o nome que aparece.');
      end if;
      if not v ? 'nome_exibicao' then
        perform erro('nome_exibicao_invalido', 'Informe o nome que aparece em "nome_exibicao". Vazio volta ao nome completo.');
      end if;
      update pessoa set nome_exibicao = v ->> 'nome_exibicao'
       where id = any (ids) and nome_exibicao is distinct from norm_nome_exibicao(v ->> 'nome_exibicao');
      get diagnostics n = row_count;
    when 'baixar_planilha' then
      select jsonb_agg(l.linha order by x.entrada_em desc) into linhas
        from pessoas_linhas(ids, c.ver_dados, ctx_regiao(c)) l join pessoa x on x.id = l.id;
      n := cardinality(ids);
    else
      perform erro('acao_invalida', 'Ação desconhecida.');
  end case;

  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_' || p_acao, 'pessoa', null,
                  jsonb_build_object('pessoas', to_jsonb(ids), 'afetadas', n, 'valor', v));
  return jsonb_strip_nulls(jsonb_build_object('acao', p_acao, 'afetadas', n, 'linhas', linhas));
end $function$;

revoke execute on function multiplica.pode_destino(multiplica.contexto, text[]),
  multiplica.exigir_destino(multiplica.contexto, text[])
  from public, anon, authenticated;

notify pgrst, 'reload schema';
