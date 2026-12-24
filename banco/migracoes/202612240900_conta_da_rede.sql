-- Multiplica 31: quem conta na rede e o que são 7 e 14 dias.
-- 1. A pessoa da própria candidatura (papel candidato) não entra na conta: "pessoas na rede" é quem entrou por convite.
--    Vale para número, lista, mapa, meta e planilha. Na árvore ela segue como raiz, sem contar.
-- 2. 7 e 14 dias são dias do calendário de São Paulo: hoje e os 6 ou 13 anteriores. Antes eram 168 e 336 horas.
-- 3. "diretas" de cada pessoa respeita a região do perfil, como a rede dela. Diretas nunca passam da rede.
-- 4. A regra passa a morar em conta_pessoas, sem "set search_path": assim o Postgres embute a função na consulta e usa
--    os índices. Todo nome dentro dela vem com o schema. pessoas_filtradas vira só a casca com o nome antigo.
--    numeros faz 1 leitura da rede, não 1 por número.

-- Início do 1º dia de uma janela de N dias do calendário de São Paulo, contando hoje. Sem "set", para ser embutida.
create or replace function multiplica.desde_dias(p_dias integer)
returns timestamptz language sql stable
as $$ select ((now() at time zone 'America/Sao_Paulo')::date - (p_dias - 1))::timestamp at time zone 'America/Sao_Paulo' $$;

-- O dia em São Paulo de cada entrada, sem "set": o banco embute a conta em vez de chamar a função por linha.
alter function multiplica.dia_br(timestamptz) reset all;

-- Pessoas ativas que o acesso alcança, com a candidatura. É o escopo da ficha e das ações, não a conta.
create or replace function multiplica.escopo_pessoas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid)
returns setof multiplica.pessoa language sql stable
as $$
  select p.*
    from multiplica.pessoa p
   where p.campanha_id = p_campanha
     and p.removido_em is null
     and (p_raiz is null or (p.caminho operator(extensions.<@) p_raiz and p.caminho operator(extensions.<>) p_raiz))
     and (p_regiao is null or p.municipio_cod in (select multiplica.regiao_municipios(p_regiao)))
$$;

-- Quem tem 3 indicações diretas ou mais.
create or replace function multiplica.lideranca_por_indicacao(p_campanha uuid)
returns setof uuid language sql stable
as $$
  select f.indicado_por
    from multiplica.pessoa f
   where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
   group by f.indicado_por having count(*) >= 3
$$;

-- seq de quem está acima, no caminho, de alguém que entrou em 14 dias.
create or replace function multiplica.acima_de_entrada_14d(p_campanha uuid)
returns setof bigint language sql stable
as $$
  select distinct a::bigint
    from multiplica.pessoa d
    cross join lateral unnest(string_to_array(extensions.ltree2text(d.caminho), '.')) a
   where d.campanha_id = p_campanha and d.removido_em is null
     and d.entrada_em >= multiplica.desde_dias(14) and a::bigint <> d.seq
$$;

-- Quem já tem contato registrado.
create or replace function multiplica.com_contato(p_campanha uuid)
returns setof uuid language sql stable
as $$ select k.pessoa_id from multiplica.contato_feito k where k.campanha_id = p_campanha $$;

-- Regra dos grupos que dependem só da linha da pessoa. Serve à lista (pessoas_filtradas) e à contagem (numeros).
-- p_desde: início da janela de dias, calculado por quem chama (na contagem, 1 vez só).
create or replace function multiplica.pessoa_no_grupo(p_chave text, p_situacao text, p_entrada timestamptz, p_indicado uuid, p_eu uuid,
                                                      p_desde timestamptz default null)
returns boolean language sql stable
as $$
  select case p_chave
           when 'diretas' then p_indicado = p_eu
           when 'confirmados' then p_situacao = 'confirmado'
           when 'pendentes' then p_situacao = 'pendente'
           when 'novos_7d' then p_entrada >= p_desde
           when 'novos_14d' then p_entrada >= p_desde
         end
$$;

-- A conta única. Todo número e toda lista passam por aqui.
-- Passe p_filtro numa variável do plpgsql, nunca uma expressão: só o valor pronto vira constante no plano.
create or replace function multiplica.conta_pessoas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid,
                                                    p_eu uuid, p_filtro jsonb)
returns setof multiplica.pessoa language sql stable
as $$
  select p.*
    from multiplica.escopo_pessoas(p_campanha, p_raiz, p_regiao) p
   where p.papel <> 'candidato'
     and (p_filtro ->> 'regiao' is null or p.municipio_cod in (select multiplica.regiao_municipios((p_filtro ->> 'regiao')::uuid)))
     and (p_filtro ->> 'municipio' is null or p.municipio_cod = p_filtro ->> 'municipio')
     and (p_filtro ->> 'uf' is null or p.uf = p_filtro ->> 'uf')
     and (p_filtro ->> 'papel' is null or p.papel = p_filtro ->> 'papel')
     and (p_filtro ->> 'situacao' is null or p.situacao = p_filtro ->> 'situacao')
     -- A fonte não conta a si mesma: só quem veio pela rede dela.
     and (p_filtro ->> 'fonte' is null or (p.fonte_inicial = (p_filtro ->> 'fonte')::uuid and p.id <> (p_filtro ->> 'fonte')::uuid))
     and (p_filtro ->> 'indicado_por' is null or p.indicado_por = (p_filtro ->> 'indicado_por')::uuid)
     and (p_filtro ->> 'link' is null or p.link_slug = p_filtro ->> 'link')
     -- Dia de entrada no fuso de São Paulo, o mesmo de dia_br e do crescimento do Início.
     and (p_filtro ->> 'entrada_de' is null
          or p.entrada_em >= ((p_filtro ->> 'entrada_de')::date)::timestamp at time zone 'America/Sao_Paulo')
     and (p_filtro ->> 'entrada_ate' is null
          or p.entrada_em < ((p_filtro ->> 'entrada_ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo')
     -- Rede abaixo de uma pessoa da campanha, sem ela.
     and (p_filtro ->> 'sub_rede_de' is null
          or (p.id <> (p_filtro ->> 'sub_rede_de')::uuid
              and p.caminho operator(extensions.<@) (select s.caminho from multiplica.pessoa s
                                 where s.id = (p_filtro ->> 'sub_rede_de')::uuid and s.campanha_id = p_campanha)))
     and (p_filtro ->> 'rede' is null or exists (
            select 1 from multiplica.pessoa_rede r where r.pessoa_id = p.id and r.rede = p_filtro ->> 'rede'))
     and (coalesce(p_filtro ->> 'texto', '') = ''
          or p.nome_busca like '%' || multiplica.like_seguro(multiplica.sem_acento(p_filtro ->> 'texto')) || '%'
          or (length(multiplica.digitos(p_filtro ->> 'texto')) >= 4
              and p.celular_e164 like '%' || multiplica.digitos(p_filtro ->> 'texto') || '%'))
     and (p_filtro ->> 'consentimento' is null or exists (
            select 1 from multiplica.consentimento k where k.pessoa_id = p.id and k.tipo = p_filtro ->> 'consentimento'
               and k.revogado_em is null))
     -- Grupos: "chave" (1) e "chaves" (vários). A pessoa precisa estar em todos os pedidos.
     -- A pergunta "o filtro pede este grupo?" fica escrita por extenso: uma função aqui dobra o tempo de planejar.
     and (p_filtro ->> 'chave' is null or p_filtro ->> 'chave' = any (array['rede_total', 'cidades', 'diretas', 'confirmados',
            'pendentes', 'novos_7d', 'novos_14d', 'liderancas', 'liderancas_ativas', 'sem_contato']))
     and (not (coalesce(p_filtro ->> 'chave' = 'diretas', false) or coalesce(p_filtro -> 'chaves' ? 'diretas', false)) or multiplica.pessoa_no_grupo('diretas', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'confirmados', false) or coalesce(p_filtro -> 'chaves' ? 'confirmados', false)) or multiplica.pessoa_no_grupo('confirmados', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'pendentes', false) or coalesce(p_filtro -> 'chaves' ? 'pendentes', false)) or multiplica.pessoa_no_grupo('pendentes', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'novos_7d', false) or coalesce(p_filtro -> 'chaves' ? 'novos_7d', false)) or multiplica.pessoa_no_grupo('novos_7d', p.situacao, p.entrada_em, p.indicado_por, p_eu, multiplica.desde_dias(7)))
     and (not (coalesce(p_filtro ->> 'chave' = 'novos_14d', false) or coalesce(p_filtro -> 'chaves' ? 'novos_14d', false)) or multiplica.pessoa_no_grupo('novos_14d', p.situacao, p.entrada_em, p.indicado_por, p_eu, multiplica.desde_dias(14)))
     -- Subconsultas sem correlação: o banco calcula o conjunto 1 vez e confere cada pessoa nele.
     and (not ((coalesce(p_filtro ->> 'chave' = 'liderancas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas', false)) or (coalesce(p_filtro ->> 'chave' = 'liderancas_ativas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas_ativas', false)))
          or p.papel = 'lideranca' or p.id in (select x from multiplica.lideranca_por_indicacao(p_campanha) x))
     and (not (coalesce(p_filtro ->> 'chave' = 'liderancas_ativas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas_ativas', false)) or p.seq in (select x from multiplica.acima_de_entrada_14d(p_campanha) x))
     and (not (coalesce(p_filtro ->> 'chave' = 'sem_contato', false) or coalesce(p_filtro -> 'chaves' ? 'sem_contato', false)) or p.id not in (select x from multiplica.com_contato(p_campanha) x))
$$;

-- O nome antigo, para quem ainda passa o filtro como expressão (cenario_conta). Mesma regra, sem ser embutida.
create or replace function multiplica.pessoas_filtradas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid,
                                                        p_eu uuid, p_filtro jsonb)
returns setof multiplica.pessoa language sql stable
set search_path = multiplica, extensions, pg_temp
as $$ select * from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, p_filtro) $$;

create or replace function multiplica.metrica_valor(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid,
                                                    p_eu uuid, p_chave text, p_filtro jsonb default '{}')
returns bigint language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  f jsonb := coalesce(p_filtro, '{}') || jsonb_build_object('chave', p_chave);
begin
  if p_chave = 'pedidos_abertos' then
    return (select count(*) from pedido_titular t where t.campanha_id = p_campanha and t.atendido_em is null);
  elsif p_chave = 'cidades' then
    return (select count(*) from (select 1 from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, f) group by municipio_cod) x);
  end if;
  return (select count(*) from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, f));
end $$;

-- Números de um contexto numa leitura só da conta única, somada por município. Cada grupo usa a mesma regra da lista.
-- force_custom_plan: é a leitura mais pesada. O plano feito com os valores pula os grupos que o contexto não pede.
create or replace function multiplica.numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid,
                                              p_contexto text)
returns jsonb language plpgsql stable
set search_path = multiplica, extensions, pg_temp
set plan_cache_mode = force_custom_plan
as $$
declare
  quer text[] := array(select chave from metrica where p_contexto = any (contextos));
  q_lider boolean := quer && array['liderancas', 'liderancas_ativas'];
  q_contato boolean := 'sem_contato' = any (quer);
  d7 timestamptz := desde_dias(7);
  d14 timestamptz := desde_dias(14);
  v jsonb;
begin
  select jsonb_build_object(
           'rede_total', coalesce(sum(m.rede_total), 0), 'diretas', coalesce(sum(m.diretas), 0),
           'confirmados', coalesce(sum(m.confirmados), 0), 'pendentes', coalesce(sum(m.pendentes), 0),
           'novos_7d', coalesce(sum(m.novos_7d), 0), 'novos_14d', coalesce(sum(m.novos_14d), 0),
           'liderancas', coalesce(sum(m.liderancas), 0), 'liderancas_ativas', coalesce(sum(m.liderancas_ativas), 0),
           'cidades', count(*), 'sem_contato', coalesce(sum(m.sem_contato), 0))
    into v
    from (select count(*) as rede_total,
                 count(*) filter (where pessoa_no_grupo('diretas', x.situacao, x.entrada_em, x.indicado_por, p_eu)) as diretas,
                 count(*) filter (where pessoa_no_grupo('confirmados', x.situacao, x.entrada_em, x.indicado_por, p_eu)) as confirmados,
                 count(*) filter (where pessoa_no_grupo('pendentes', x.situacao, x.entrada_em, x.indicado_por, p_eu)) as pendentes,
                 count(*) filter (where pessoa_no_grupo('novos_7d', x.situacao, x.entrada_em, x.indicado_por, p_eu, d7)) as novos_7d,
                 count(*) filter (where pessoa_no_grupo('novos_14d', x.situacao, x.entrada_em, x.indicado_por, p_eu, d14)) as novos_14d,
                 count(*) filter (where x.lider) as liderancas,
                 count(*) filter (where x.lider and x.seq in (select a from acima_de_entrada_14d(p_campanha) a)) as liderancas_ativas,
                 count(*) filter (where q_contato and x.id not in (select k from com_contato(p_campanha) k)) as sem_contato
            from (select y.id, y.seq, y.situacao, y.entrada_em, y.indicado_por, y.municipio_cod,
                         q_lider and (y.papel = 'lideranca' or y.id in (select l from lideranca_por_indicacao(p_campanha) l)) as lider
                    from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, '{}') y offset 0) x
           group by x.municipio_cod) m;
  if 'pedidos_abertos' = any (quer) then
    v := v || jsonb_build_object('pedidos_abertos', metrica_valor(p_campanha, p_raiz, p_regiao, p_eu, 'pedidos_abertos'));
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'chave', m.chave, 'rotulo', m.rotulo, 'medida', m.medida, 'cor', m.cor, 'lista', m.lista,
                   'valor', (v ->> m.chave)::bigint) order by m.ordem), '[]')
            from metrica m
           where m.chave = any (quer) and (m.chave <> 'diretas' or p_eu is not null));
end $$;

-- Números de um nó numa leitura só da conta única (a sub-rede do nó, sem ele).
create or replace function multiplica.rede_numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid)
returns jsonb language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  d7 timestamptz := desde_dias(7);
  d14 timestamptz := desde_dias(14);
begin
  return (
    select jsonb_build_object('rede', coalesce(sum(m.rede), 0), 'diretas', coalesce(sum(m.diretas), 0),
                              'novos_7d', coalesce(sum(m.novos_7d), 0), 'novos_14d', coalesce(sum(m.novos_14d), 0),
                              'cidades', count(*))
      from (select count(*) as rede,
                   count(*) filter (where pessoa_no_grupo('diretas', x.situacao, x.entrada_em, x.indicado_por, p_eu)) as diretas,
                   count(*) filter (where pessoa_no_grupo('novos_7d', x.situacao, x.entrada_em, x.indicado_por, p_eu, d7)) as novos_7d,
                   count(*) filter (where pessoa_no_grupo('novos_14d', x.situacao, x.entrada_em, x.indicado_por, p_eu, d14)) as novos_14d
              from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, '{}') x
             group by x.municipio_cod) m);
end $$;

-- Escopo da ficha e das ações: a candidatura continua ao alcance, como antes.
create or replace function multiplica.no_escopo(c multiplica.contexto, p_pessoa uuid)
returns boolean language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select coalesce(p_pessoa = c.pessoa_id, false)
      or exists (select 1 from escopo_pessoas(c.campanha_id, c.raiz, ctx_regiao(c)) x where x.id = p_pessoa)
$$;

-- A linha de cada pessoa, montada por conjunto. É a única que monta a linha de lista, árvore, ficha e planilha.
-- "diretas" conta só a região do perfil (p_regiao), como a rede da pessoa.
-- force_generic_plan: a busca é sempre pela chave. O plano guardado serve e não se refaz por chamada.
create or replace function multiplica.pessoas_linhas(p_ids uuid[], p_ver_dados boolean, p_regiao uuid)
returns table (id uuid, ordem bigint, linha jsonb) language plpgsql stable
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
           'indicado_por', p.indicado_por,
           'indicado_por_nome', case when p_ver_dados then nome_mostrar(i.nome, i.nome_exibicao) end,
           'diretas', (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null
                          and (muns is null or f.municipio_cod = any (muns)))))
    from unnest(p_ids) with ordinality as u (id, ordem)
    join pessoa p on p.id = u.id
    join municipio m on m.cod_ibge = p.municipio_cod
    left join pessoa i on i.id = p.indicado_por;
end $$;

create or replace function multiplica.pessoa_json(p multiplica.pessoa, p_ver_dados boolean)
returns jsonb language sql stable
set search_path = multiplica, pg_temp
as $$ select linha from pessoas_linhas(array[p.id], p_ver_dados, null) $$;

-- Pedidos do titular em aberto que este acesso atende. Só o Acesso total (a migração 35 abre para o perfil criado).
create or replace function multiplica.pedidos_do_acesso(c multiplica.contexto)
returns setof multiplica.pedido_titular language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select t.* from pedido_titular t
   where t.campanha_id = c.campanha_id and t.atendido_em is null and c.perfil_tipo = 'acesso_total'
$$;

-- Os números do Início e da planilha de números, para este acesso.
create or replace function multiplica.numeros_do_acesso(c multiplica.contexto)
returns jsonb language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select coalesce(jsonb_agg(x order by i), '[]')
    from jsonb_array_elements(numeros(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id,
           case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end)) with ordinality as n (x, i)
   where x ->> 'chave' <> 'pedidos_abertos' or c.perfil_tipo = 'acesso_total'
$$;

-- Endereço do link pessoal de alguém e do link por onde entrou, para este acesso (a migração 34 põe a permissão).
create or replace function multiplica.slug_da_pessoa(c multiplica.contexto, p_pessoa uuid)
returns text language sql stable
set search_path = multiplica, pg_temp
as $$ select slug from link where dono_pessoa = p_pessoa and tipo = 'pessoal' $$;

create or replace function multiplica.slug_de_entrada(c multiplica.contexto, p_slug text)
returns text language sql stable
set search_path = multiplica, pg_temp
as $$ select p_slug $$;

create or replace function multiplica.inicio(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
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
begin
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
end $$;

create or replace function multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql volatile security definer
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
    ver := true;
  else
    camp := c.campanha_id;
    raiz := c.raiz;
    reg := ctx_regiao(c);
    eu := c.pessoa_id;
    ver := c.ver_dados;
  end if;
  f := f - 'campanha';
  select count(*) into total from conta_pessoas(camp, raiz, reg, eu, f);
  return jsonb_build_object(
    'total', total,
    'pagina', pg,
    'por_pagina', 50,
    'filtro', f,
    'linhas', (select coalesce(jsonb_agg(l.linha order by l.ordem), '[]')
                 from pessoas_linhas(array(select y.id from conta_pessoas(camp, raiz, reg, eu, f) y
                                            order by y.entrada_em desc, y.id offset (pg - 1) * 50 limit 50), ver, reg) l));
end $$;

create or replace function multiplica.pessoa_abrir(p_acesso uuid, p_pessoa uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  p pessoa;
begin
  perform exigir(c, 'campanha');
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
end $$;

-- O escopo das ações é o da ficha (a candidatura continua ao alcance). O resto do texto não muda.
create or replace function multiplica.pessoa_acao(p_acesso uuid, p_ids uuid[], p_acao text, p_valor jsonb default '{}')
returns jsonb language plpgsql volatile security definer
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
end $$;

-- A candidatura segue como raiz da árvore. rede e novos_14d saem de 1 leitura, somada por ramo.
create or replace function multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  alvo uuid := coalesce(p_pessoa, c.pessoa_id);
  p pessoa;
  reg uuid := ctx_regiao(c);
  prof integer;
  ramos jsonb;
  d14 timestamptz := desde_dias(14);
begin
  perform exigir(c, 'campanha');
  if alvo is not null then
    perform exigir_escopo(c, alvo);
    select * into p from pessoa where id = alvo;
  end if;
  prof := coalesce(nlevel(p.caminho), 0);
  ramos := (
    with ramo as (
      select subpath(y.caminho, prof, 1)::text::bigint as seq,
             count(*) filter (where nlevel(y.caminho) > prof + 1) as rede,
             count(*) filter (where nlevel(y.caminho) > prof + 1 and y.entrada_em >= d14) as novos_14d
        from conta_pessoas(c.campanha_id, coalesce(p.caminho, c.raiz), reg, c.pessoa_id, '{}') y
       group by 1)
    select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', coalesce(r.rede, 0), 'novos_14d', coalesce(r.novos_14d, 0))
                              order by l.ordem), '[]')
      from pessoas_linhas(array(select x.id from escopo_pessoas(c.campanha_id, c.raiz, reg) x
                                 where (alvo is null and x.nivel = 0) or x.indicado_por = alvo order by x.entrada_em, x.id), c.ver_dados, reg) l
      join pessoa x on x.id = l.id
      left join ramo r on r.seq = x.seq);
  if alvo is null then
    return jsonb_build_object('pessoa', null, 'diretas', ramos);
  end if;
  return jsonb_build_object(
    'pessoa', (select l.linha from pessoas_linhas(array[p.id], c.ver_dados, reg) l),
    'meu_link', slug_da_pessoa(c, p.id),
    'numeros', rede_numeros(c.campanha_id, p.caminho, reg, p.id),
    'diretas', ramos,
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $$;

create or replace function multiplica.regiao_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  muns jsonb;
begin
  perform exigir(c, 'campanha');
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
end $$;

update multiplica.metrica set descricao = 'Pessoas ativas que entraram por convite. A candidatura não conta. Na liderança, a sub-rede abaixo dela.' where chave = 'rede_total';
update multiplica.metrica set descricao = 'Pessoas que entraram hoje ou nos 6 dias anteriores, no horário de Brasília.' where chave = 'novos_7d';
update multiplica.metrica set descricao = 'Pessoas que entraram hoje ou nos 13 dias anteriores, no horário de Brasília.' where chave = 'novos_14d';
update multiplica.metrica set descricao = 'Lideranças com 1 entrada ou mais na sub-rede, hoje ou nos 13 dias anteriores.' where chave = 'liderancas_ativas';

revoke execute on function multiplica.desde_dias(integer), multiplica.escopo_pessoas(uuid, extensions.ltree, uuid),
  multiplica.lideranca_por_indicacao(uuid), multiplica.com_contato(uuid), multiplica.conta_pessoas(uuid, extensions.ltree, uuid, uuid, jsonb), multiplica.acima_de_entrada_14d(uuid),
  multiplica.pessoa_no_grupo(text, text, timestamptz, uuid, uuid, timestamptz), multiplica.pessoas_linhas(uuid[], boolean, uuid),
  multiplica.pedidos_do_acesso(multiplica.contexto), multiplica.numeros_do_acesso(multiplica.contexto),
  multiplica.slug_da_pessoa(multiplica.contexto, uuid), multiplica.slug_de_entrada(multiplica.contexto, text)
  from public, anon, authenticated;
