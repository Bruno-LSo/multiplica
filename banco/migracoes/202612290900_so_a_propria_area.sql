-- Multiplica 64: a resposta do banco para na área de quem pede.
-- Antes, a Liderança e o perfil preso à região recebiam pessoa de fora da área: a fonte inicial da ficha, quem trouxe a
-- própria Liderança e, no perfil preso à região, quem trouxe cada pessoa, o caminho inteiro e as fontes que mais cresceram.
-- 1. na_area é a regra única: a própria pessoa, a rede dela e a região dela. Quem vê a rede inteira passa sempre.
-- 2. O caminho "Quem trouxe" começa no topo do que o perfil vê. Com 1 pessoa de fora no meio, começa logo abaixo dela:
--    juntar as 2 pontas diria que uma trouxe a outra.
-- 3. O link de entrada com dono de fora não sai: o endereço costuma ter o nome do dono.
-- 4. Na equipe, a pessoa da rede ligada ao acesso sai só quando está na área.
-- Pessoa removida dentro da área continua no caminho, como antes. Nenhuma tabela muda.

create or replace function multiplica.na_area(p_raiz extensions.ltree, p_muns text[], p_eu uuid, p_id uuid, p_caminho extensions.ltree, p_municipio text)
returns boolean language sql immutable
as $$
  select coalesce(p_id = p_eu, false)
      or ((p_raiz is null or p_caminho operator(extensions.<@) p_raiz) and (p_muns is null or p_municipio = any (p_muns)))
$$;

-- Quem está acima de p, sem furo, até o topo da área. p_muns são os municípios da região de quem pede, já lidos por quem
-- chama: a ficha usa a mesma lista em 3 lugares. O nome só sai para quem vê dado pessoal.
create or replace function multiplica.trilha_na_area(c multiplica.contexto, p multiplica.pessoa, p_muns text[])
returns table(id uuid, nome text, nivel smallint, papel text) language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
#variable_conflict use_column
begin
  if p_muns is null then
    -- Rede inteira ou a própria rede: o topo é a raiz, e não há furo.
    return query select a.id, case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end, a.nivel, a.papel
                   from pessoa a where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                    and (c.raiz is null or a.caminho <@ c.raiz);
    return;
  end if;
  return query
  with acima as materialized (
    select a.id, a.nome, a.nome_exibicao, a.nivel, a.papel, na_area(c.raiz, p_muns, c.pessoa_id, a.id, a.caminho, a.municipio_cod) as ve
      from pessoa a where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id)
  select x.id, case when c.ver_dados then nome_mostrar(x.nome, x.nome_exibicao) end, x.nivel, x.papel from acima x
   where x.nivel > coalesce((select max(y.nivel) from acima y where not y.ve), -1);
end $$;
revoke execute on function multiplica.na_area(extensions.ltree, text[], uuid, uuid, extensions.ltree, text),
  multiplica.trilha_na_area(multiplica.contexto, multiplica.pessoa, text[]) from public, anon, authenticated;

-- pessoas_linhas com mais 2 entradas, a raiz e a pessoa de quem pede. pessoas_linhas fica só para pessoa_json, sem uso nas telas.
create or replace function multiplica.linhas_na_area(p_ids uuid[], p_ver_dados boolean, p_regiao uuid, p_raiz extensions.ltree, p_eu uuid)
returns table(id uuid, ordem bigint, linha jsonb)
language plpgsql
stable
set search_path = multiplica, extensions, pg_temp
set plan_cache_mode = force_generic_plan
as $$
#variable_conflict use_column
declare
  muns text[] := case when p_regiao is not null then array(select regiao_municipios(p_regiao)) end;
begin
  return query
  select p.id, u.ordem, jsonb_strip_nulls(jsonb_build_object(
           'id', p.id,
           'nome', case when p_ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
           'celular', case when p_ver_dados then p.celular_e164 end,
           'email', case when p_ver_dados then p.email end,
           'municipio_cod', p.municipio_cod,
           'municipio', m.nome,
           'uf', p.uf,
           'papel', p.papel,
           'situacao', p.situacao,
           'nivel', p.nivel,
           'entrada_em', p.entrada_em,
           'mensagens', g.id is not null,
           'indicado_por', i.id,
           'indicado_por_nome', case when p_ver_dados then nome_mostrar(i.nome, i.nome_exibicao) end,
           'diretas', (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null
                          and (muns is null or f.municipio_cod = any (muns)))))
    from unnest(p_ids) with ordinality as u (id, ordem)
    join pessoa p on p.id = u.id
    join municipio m on m.cod_ibge = p.municipio_cod
    left join pessoa i on i.id = p.indicado_por and na_area(p_raiz, muns, p_eu, i.id, i.caminho, i.municipio_cod)
    left join autorizam_mensagens() g (id) on g.id = p.id;
end $$;
revoke execute on function multiplica.linhas_na_area(uuid[], boolean, uuid, extensions.ltree, uuid) from public, anon, authenticated;

create or replace function multiplica.planilha_linhas(p_qual text, p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_filtro jsonb, p_ver boolean, p_depois_em timestamp with time zone, p_depois_id uuid, p_quantas integer)
returns table(linha jsonb, entrada_em timestamp with time zone, id uuid)
language plpgsql
stable
set search_path = multiplica, extensions, pg_temp
as $$
#variable_conflict use_column
declare
  muns text[] := case when p_regiao is not null then array(select regiao_municipios(p_regiao)) end;
begin
  return query
  with pagina as materialized (
    select y.* from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, p_filtro) y
     where p_depois_em is null or y.entrada_em < p_depois_em or (y.entrada_em = p_depois_em and y.id > p_depois_id)
     order by y.entrada_em desc, y.id
     limit p_quantas),
  diretas as (
    select f.indicado_por as id, count(*) as n
      from pessoa f
     where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
       and (muns is null or f.municipio_cod = any (muns))
     group by 1),
  -- Soma por quem trouxe antes de abrir o caminho: menos linhas do que 1 por pessoa e por nível.
  redes as (
    select s::bigint as seq, sum(x.n)::bigint as n
      from (select ltree2text(subpath(d.caminho, 0, -1)) as acima, count(*) as n
              from conta_pessoas(p_campanha, null, p_regiao, null, '{}') d
             where p_qual = 'liderancas' and nlevel(d.caminho) > 1
             group by 1) x
      cross join lateral unnest(string_to_array(x.acima, '.')) s
     group by 1)
  select jsonb_strip_nulls(jsonb_build_object(
           'id', p.id,
           'nome', case when p_ver then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when p_ver and p_qual = 'pessoas' then p.nome end,
           'celular', case when p_ver then p.celular_e164 end,
           'email', case when p_ver then p.email end,
           'municipio_cod', p.municipio_cod,
           'municipio', m.nome,
           'uf', p.uf,
           'papel', p.papel,
           'situacao', p.situacao,
           'nivel', p.nivel,
           'entrada_em', p.entrada_em,
           'mensagens', p.id in (select x from autorizam_mensagens() x),
           'indicado_por', i.id,
           'indicado_por_nome', case when p_ver then nome_mostrar(i.nome, i.nome_exibicao) end,
           'diretas', coalesce(k.n, 0),
           'rede', case when p_qual = 'liderancas' then coalesce(r.n, 0) end)),
         p.entrada_em, p.id
    from pagina p
    join municipio m on m.cod_ibge = p.municipio_cod
    left join pessoa i on i.id = p.indicado_por and na_area(p_raiz, muns, p_eu, i.id, i.caminho, i.municipio_cod)
    left join diretas k on k.id = p.id
    left join redes r on r.seq = p.seq
   order by p.entrada_em desc, p.id;
end $$;

create or replace function multiplica.slug_de_entrada(c multiplica.contexto, p_slug text)
returns text
language plpgsql
stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  muns text[];
begin
  if p_slug is null then
    return null;
  end if;
  if not c.ver_dados then
    return case when link_sem_dono_alheio(c, p_slug) then p_slug end;
  end if;
  if c.raiz is null and ctx_regiao(c) is null then
    return p_slug;
  end if;
  muns := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
  return case when not exists (select 1 from link l join pessoa d on d.id = l.dono_pessoa
                                where l.slug = p_slug and not na_area(c.raiz, muns, c.pessoa_id, d.id, d.caminho, d.municipio_cod)) then p_slug end;
end $$;

create or replace function multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb default '{}'::jsonb, p_pagina integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
                 from linhas_na_area(ids, a.ver, a.reg, a.raiz, a.eu) l));
end $$;

create or replace function multiplica.liderancas_listar(p_acesso uuid, p_filtro jsonb default '{}'::jsonb, p_pagina integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
                 from linhas_na_area(ids, a.ver, a.reg, a.raiz, a.eu) l join redes_de(a.camp, ids, a.reg) r on r.id = l.id));
end $$;

create or replace function multiplica.pessoa_abrir(p_acesso uuid, p_pessoa uuid)
returns jsonb
language plpgsql
security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  p pessoa;
  muns text[] := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes']);
  perform exigir_escopo(c, p_pessoa);
  select * into p from pessoa where id = p_pessoa;
  return (select l.linha from linhas_na_area(array[p.id], c.ver_dados, ctx_regiao(c), c.raiz, c.pessoa_id) l) || jsonb_strip_nulls(jsonb_build_object(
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
    'fonte_inicial', case when c.raiz is null and muns is null then p.fonte_inicial
                          else (select x.id from pessoa x where x.id = p.fonte_inicial and na_area(c.raiz, muns, c.pessoa_id, x.id, x.caminho, x.municipio_cod)) end,
    'trilha', (select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'nivel', a.nivel, 'papel', a.papel) order by a.nivel)
                 from trilha_na_area(c, p, muns) a),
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
end $$;

create or replace function multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid default NULL::uuid, p_filtro jsonb default NULL::jsonb, p_raizes boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
      from linhas_na_area(array(select id from visivel order by entrada_em, id) || alvo, c.ver_dados, reg, c.raiz, c.pessoa_id) l)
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
      'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'nivel', a.nivel) order by a.nivel), '[]')
                   from trilha_na_area(c, p, case when reg is not null then array(select regiao_municipios(reg)) end) a));
  end if;
  return saida || case when novo then jsonb_build_object('filtro', f, 'total', v.total, 'fora', v.total - v.visto) else '{}' end;
end $$;

create or replace function multiplica.inicio(p_acesso uuid)
returns jsonb
language plpgsql
security definer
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
  fontes jsonb;
  dias jsonb;
  ultimos uuid[];
  autorizou jsonb := '{"consentimento": "mensagens"}';
  chamar bigint := 0;
  saudar bigint := 0;
  muns text[] := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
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
  -- Depois, quem pediu acesso à equipe: a mesma conta de equipe_pedido_listar e de gestao_resumo. A regra é a de
  -- no_escopo, escrita aqui para ler o escopo 1 vez, e não 1 vez por pedido.
  if pode_area(c, 'equipe') then
    select count(*) into v
      from pedido_acesso t join pessoa p on p.id = t.pessoa_id and p.removido_em is null
     where t.campanha_id = c.campanha_id and t.situacao = 'aberto'
       and (p.id = c.pessoa_id or exists (select 1 from escopo_pessoas(c.campanha_id, c.raiz, reg) x where x.id = p.id));
    if v > 0 then
      acoes := acoes || jsonb_build_object('texto', format('%s de acesso à equipe %s resposta.',
                                           milhar(v) || case when v = 1 then ' pedido' else ' pedidos' end,
                                           case when v = 1 then 'espera' else 'esperam' end),
                                           'chave', 'pedidos_acesso', 'valor', v, 'destino', 'equipe');
    end if;
  end if;
  -- Chamar e dar boas-vindas pedem mensagem: contam só quem autorizou. filtro é o que a lista abre, com o mesmo total.
  select coalesce(max((x ->> 'autorizaram')::bigint) filter (where x ->> 'chave' = 'sem_contato'), 0),
         coalesce(max((x ->> 'autorizaram')::bigint) filter (where x ->> 'chave' = 'novos_7d'), 0) into chamar, saudar
    from jsonb_array_elements(nums) x;
  if chamar > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Chame %s %s sem contato que %s mensagens.', milhar(chamar),
                                         case when chamar = 1 then 'pessoa' else 'pessoas' end, case when chamar = 1 then 'autorizou' else 'autorizaram' end),
                                         'chave', 'sem_contato', 'valor', chamar, 'filtro', autorizou || '{"chave": "sem_contato"}');
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pendentes';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Confirme o celular de %s %s.', milhar(v),
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'pendentes', 'valor', v);
  end if;
  if saudar > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Dê boas-vindas a %s %s em 7 dias e %s mensagens.', milhar(saudar),
                                         case when saudar = 1 then 'pessoa que entrou' else 'pessoas que entraram' end,
                                         case when saudar = 1 then 'autorizou' else 'autorizaram' end),
                                         'chave', 'novos_7d', 'valor', saudar, 'filtro', autorizou || '{"chave": "novos_7d"}');
  end if;

  if c.raiz is null and reg is null then
    -- Rede inteira: 1 contagem por dia, pelos limites do dia em São Paulo. O banco lê só o índice.
    select jsonb_agg(jsonb_build_object('dia', g.dia::date, 'entradas', e.n) order by g.dia) into dias
      from generate_series(dia_br(now()) - 29, dia_br(now()), interval '1 day') as g (dia)
      cross join lateral (select count(*) as n
                            from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                           where x.entrada_em >= (g.dia::date)::timestamp at time zone 'America/Sao_Paulo'
                             and x.entrada_em < (g.dia::date + 1)::timestamp at time zone 'America/Sao_Paulo') e;
    ultimos := array(select x.id from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                      order by x.entrada_em desc, x.id limit 5);
  else
    -- Parte da rede: 1 leitura da área serve ao gráfico por dia e a quem entrou por último.
    with r as materialized (select x.id, x.entrada_em from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x)
    select (select jsonb_agg(jsonb_build_object('dia', g.dia::date, 'entradas', coalesce(e.n, 0)) order by g.dia)
              from generate_series(dia_br(now()) - 29, dia_br(now()), interval '1 day') as g (dia)
              left join (select dia_br(r.entrada_em) as dia, count(*) as n from r
                          where r.entrada_em >= desde_dias(30) group by 1) e on e.dia = g.dia::date),
           array(select r.id from r order by r.entrada_em desc, r.id limit 5)
      into dias, ultimos;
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
             group by 1
            having (c.raiz is null and reg is null) or exists (select 1 from pessoa fo where fo.id = x.fonte_inicial and na_area(c.raiz, muns, c.pessoa_id, fo.id, fo.caminho, fo.municipio_cod))
             order by 2 desc limit 5) f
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
              jsonb_build_object('pessoas', ca.meta_pessoas, 'ate', ca.meta_ate, 'dias_restantes', ca.meta_ate - dia_br(now()),
                                 'entradas_7d', (select (x ->> 'valor')::bigint from jsonb_array_elements(nums) x
                                                  where x ->> 'chave' = 'novos_7d'),
                                 'valor', (select (x ->> 'valor')::bigint from jsonb_array_elements(nums) x
                                            where x ->> 'chave' = 'rede_total')) end,
    'crescimento', dias,
    'ultimas', (select coalesce(jsonb_agg(l.linha order by l.ordem), '[]')
                  from linhas_na_area(ultimos, c.ver_dados, reg, c.raiz, c.pessoa_id) l),
    'fontes', fontes);
end $$;

create or replace function multiplica.pessoa_acao(p_acesso uuid, p_ids uuid[], p_acao text, p_valor jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
      -- Mensagem só para quem autorizou. Ligação, visita e evento continuam valendo para todos.
      if v ->> 'tipo' = 'mensagem' then
        select count(*) into n from unnest(ids) i where not exists (select 1 from autorizam_mensagens() x (id) where x.id = i);
        if n > 0 then
          perform erro('mensagem_sem_autorizacao', format('%s não %s mensagens. Tire da escolha ou registre outro tipo de contato.',
                       milhar(n) || case when n = 1 then ' pessoa' else ' pessoas' end, case when n = 1 then 'autorizou' else 'autorizaram' end));
        end if;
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
        from linhas_na_area(ids, c.ver_dados, ctx_regiao(c), c.raiz, c.pessoa_id) l join pessoa x on x.id = l.id;
      n := cardinality(ids);
    else
      perform erro('acao_invalida', 'Ação desconhecida.');
  end case;

  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_' || p_acao, 'pessoa', null,
                  jsonb_build_object('pessoas', to_jsonb(ids), 'afetadas', n, 'valor', case when p_acao = 'nome_exibicao' then '{}' else v end));
  return jsonb_strip_nulls(jsonb_build_object('acao', p_acao, 'afetadas', n, 'linhas', linhas));
end $$;

create or replace function multiplica.equipe_listar(p_acesso uuid)
returns jsonb
language plpgsql
security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  muns text[] := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
begin
  perform exigir_area(c, 'equipe', false);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'conta', m.usuario, 'perfil_id', m.perfil_id, 'perfil', pf.nome,
             'regiao_id', m.regiao_id, 'pessoa_id', pe.id, 'ativo', m.ativo, 'criado_em', m.criado_em)
             || case when c.ver_dados then jsonb_build_object(
                  'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email,
                  'pessoa', nome_mostrar(pe.nome, pe.nome_exibicao)) else '{}' end
           order by m.criado_em)
      from membro m join perfil pf on pf.id = m.perfil_id left join conta co on co.id = m.usuario
           left join pessoa pe on pe.id = m.pessoa_id and na_area(c.raiz, muns, c.pessoa_id, pe.id, pe.caminho, pe.municipio_cod)
     where m.campanha_id is not distinct from c.campanha_id and m.organizacao_id is not distinct from c.organizacao_id
       and acesso_no_alcance(c, m)), '[]'::jsonb);
end $$;
