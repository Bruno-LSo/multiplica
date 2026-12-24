-- Multiplica 32: o mesmo filtro na Lista, no Mapa, na árvore e na planilha.
-- 1. O filtro aceita "chaves": mais de 1 grupo ao mesmo tempo (Lideranças e Entraram em 7 dias). A pessoa está em todos.
-- 2. mapa_dados ganha p_filtro. Municípios da rede de uma pessoa: {"sub_rede_de": id}.
-- 3. rede_abrir ganha p_filtro (só os ramos com gente do filtro, com a contagem) e p_raizes (as fontes iniciais, mesmo
--    quando o acesso tem pessoa ligada).
-- 4. filtro_do_acesso confere o filtro e alcance diz o que o acesso vê. As 4 saídas usam as 2.
-- mapa_dados e rede_abrir trocam de assinatura: a antiga sai na mesma transação, para o PostgREST ver 1 função só.
-- A chamada antiga cai na nova, com o valor padrão, e devolve os mesmos campos.

create or replace function multiplica.filtro_validar(p_filtro jsonb)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  f jsonb := coalesce(p_filtro, '{}');
  k text;
begin
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  for k in select jsonb_object_keys(f) loop
    if k not in ('chave', 'chaves', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede',
                 'texto', 'consentimento', 'campanha', 'entrada_de', 'entrada_ate', 'sub_rede_de') then
      perform erro('filtro_invalido', 'Filtro desconhecido: ' || k || '.');
    end if;
  end loop;
  if f ? 'chaves' and (jsonb_typeof(f -> 'chaves') <> 'array' or jsonb_array_length(f -> 'chaves') > 10
                       or exists (select 1 from jsonb_array_elements(f -> 'chaves') x where jsonb_typeof(x) <> 'string')) then
    perform erro('filtro_invalido', 'Os grupos do filtro vêm numa lista de até 10 chaves.');
  end if;
  for k in select f ->> 'chave' where f ? 'chave' union all select jsonb_array_elements_text(f -> 'chaves') where f ? 'chaves' loop
    if not exists (select 1 from metrica where chave = k) then
      perform erro('chave_invalida', 'Este número não existe.');
    end if;
    if exists (select 1 from metrica where chave = k and lista = 'pedidos') then
      perform erro('chave_de_outra_lista', 'Este número abre a lista de pedidos do titular, não a de pessoas.');
    end if;
  end loop;
  begin
    perform (f ->> 'regiao')::uuid, (f ->> 'fonte')::uuid, (f ->> 'indicado_por')::uuid, (f ->> 'campanha')::uuid,
            (f ->> 'sub_rede_de')::uuid;
  exception when invalid_text_representation then
    perform erro('filtro_invalido', 'Identificador inválido no filtro.');
  end;
  begin
    perform (f ->> 'entrada_de')::date, (f ->> 'entrada_ate')::date;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
    perform erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  end;
  return f;
end $$;

-- Soma 1 grupo ao filtro, sem tirar os que já estão nele.
create or replace function multiplica.filtro_com_grupo(p_filtro jsonb, p_chave text)
returns jsonb language sql immutable
set search_path = pg_catalog
as $$ select p_filtro || jsonb_build_object('chaves', coalesce(p_filtro -> 'chaves', '[]') || to_jsonb(p_chave)) $$;

-- O filtro que este acesso pode usar. Toda visão e toda planilha de pessoas passam por aqui.
create or replace function multiplica.filtro_do_acesso(c multiplica.contexto, p_filtro jsonb)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  return filtro_validar(p_filtro);
end $$;

-- O que o acesso vê: a campanha, a rede, a região, a pessoa dele e se vê dado pessoal.
-- Organização: a campanha pedida, se for dela.
create or replace function multiplica.alcance(c multiplica.contexto, p_campanha uuid,
  out camp uuid, out raiz extensions.ltree, out reg uuid, out eu uuid, out ver boolean)
language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
begin
  if c.organizacao_id is not null then
    perform exigir_campanha_da_organizacao(c, p_campanha);
    camp := p_campanha;
  else
    camp := c.campanha_id; raiz := c.raiz; reg := ctx_regiao(c); eu := c.pessoa_id;
  end if;
  ver := c.ver_dados;
end $$;

create or replace function multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql volatile security definer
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
end $$;

drop function multiplica.mapa_dados(uuid, text, uuid);
-- 1 leitura: o total é a soma dos municípios. Com filtro, a saída traz o filtro usado.
create function multiplica.mapa_dados(p_acesso uuid, p_indicador text default 'rede_total', p_campanha uuid default null,
                                      p_filtro jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  ind text := coalesce(p_indicador, 'rede_total');
  pedido jsonb := filtro_do_acesso(c, p_filtro);
  f jsonb;
  a record;
begin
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
end $$;

drop function multiplica.rede_abrir(uuid, uuid);
-- Diretas, números da sub-rede e trilha. Sem pessoa: a do login; no Acesso total sem pessoa, as raízes.
-- A candidatura segue como raiz da árvore, sem contar. rede e novos_14d saem de 1 leitura, somada por ramo.
-- Com p_filtro ou p_raizes, a saída ganha: filtro; total (pessoas do filtro abaixo deste ponto, o mesmo total da Lista);
-- fora (as que ficam em ramo que o acesso não vê: raiz fora da região ou pessoa removida no meio do caminho);
-- e, em cada ramo, combina (a própria pessoa está no filtro). Com filtro, rede e novos_14d contam só quem está nele,
-- e ramo sem ninguém do filtro não vem.
create function multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid default null, p_filtro jsonb default null,
                                      p_raizes boolean default false)
returns jsonb language plpgsql volatile security definer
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
end $$;

-- Tamanho da rede e entradas em 14 dias de cada pessoa pedida, por conjunto. A mesma conta de sub_rede_de na lista.
-- force_generic_plan: a busca é sempre pelo caminho de cada pessoa. O plano guardado serve e não se refaz por chamada.
create or replace function multiplica.redes_de(p_campanha uuid, p_ids uuid[], p_regiao uuid)
returns table (id uuid, rede bigint, novos_14d bigint) language plpgsql stable
set search_path = multiplica, extensions, pg_temp
set plan_cache_mode = force_generic_plan
as $$
#variable_conflict use_column
declare
  d14 timestamptz := desde_dias(14);
begin
  return query
  select k.id, count(d.id), count(d.id) filter (where d.entrada_em >= d14)
    from unnest(p_ids) u (id)
    join pessoa k on k.id = u.id
    left join conta_pessoas(p_campanha, null, p_regiao, null, '{}') d on d.caminho <@ k.caminho and d.id <> k.id
   group by k.id;
end $$;

create or replace function multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb;
  g jsonb;
  linhas jsonb;
  a record;
  ids uuid[];
  h jsonb;
  pg integer := 1;
begin
  if p_qual = 'historico' then
    f := coalesce(p_filtro, '{}');
    if jsonb_typeof(f) <> 'object' then
      perform erro('filtro_invalido', 'Filtro inválido.');
    end if;
    linhas := '[]';
    loop
      h := historico_listar(p_acesso, f, pg);
      linhas := linhas || (h -> 'linhas');
      exit when jsonb_array_length(h -> 'linhas') < 50 or pg >= 400;
      pg := pg + 1;
    end loop;
  elsif p_qual = 'equipe' then
    f := '{}';
    linhas := equipe_listar(p_acesso);
  elsif p_qual = 'links' then
    f := '{}';
    linhas := link_listar(p_acesso);
  elsif p_qual in ('pessoas', 'liderancas') then
    -- As mesmas pessoas da tela, com o mesmo filtro, sem página.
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
      perform erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe ou histórico.');
    end if;
  else
    f := filtro_validar(p_filtro);
    case p_qual
      when 'numeros' then
        linhas := numeros_do_acesso(c);
      when 'gastos' then
        linhas := gasto_listar(p_acesso) -> 'gastos';
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, gastos, equipe ou histórico.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $$;

revoke execute on function multiplica.filtro_com_grupo(jsonb, text), multiplica.filtro_do_acesso(multiplica.contexto, jsonb),
  multiplica.alcance(multiplica.contexto, uuid), multiplica.redes_de(uuid, uuid[], uuid),
  multiplica.mapa_dados(uuid, text, uuid, jsonb), multiplica.rede_abrir(uuid, uuid, jsonb, boolean) from public;
revoke execute on function multiplica.filtro_com_grupo(jsonb, text), multiplica.filtro_do_acesso(multiplica.contexto, jsonb),
  multiplica.alcance(multiplica.contexto, uuid), multiplica.redes_de(uuid, uuid[], uuid) from anon, authenticated;
grant execute on function multiplica.mapa_dados(uuid, text, uuid, jsonb), multiplica.rede_abrir(uuid, uuid, jsonb, boolean)
  to anon, authenticated;

-- Assinatura nova: o PostgREST recarrega o cache do schema.
notify pgrst, 'reload schema';
