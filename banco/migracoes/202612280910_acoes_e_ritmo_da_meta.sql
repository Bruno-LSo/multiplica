-- Multiplica 61: as ações de Hoje que pedem mensagem contam só quem autorizou, e a meta diz o ritmo até o prazo.
-- 1. inicio: "Chame" e "Dê boas-vindas" trazem o filtro que a lista abre. O número e a lista dão o mesmo total.
-- 2. inicio e meta_listar trazem as entradas dos últimos 7 dias e os dias até o prazo. A conta do ritmo é 1 só, na tela.
-- 3. numeros diz, em sem_contato e novos_7d, quantas autorizaram mensagens, na mesma leitura da rede.
-- 4. acima_de_entrada_14d dá o mesmo conjunto com menos linhas abertas, e numeros não o prepara para quem não vê
--    lideranças. Para quem vê parte da rede, inicio lê a área 1 vez para o gráfico e para quem entrou por último.
--    Isso paga o tempo da contagem nova.
-- 5. redes_de ganha as entradas em 7 dias. A troca da saída pede drop; ninguém de fora tem grant nela.

drop function multiplica.redes_de(uuid, uuid[], uuid);
create or replace function multiplica.redes_de(p_campanha uuid, p_ids uuid[], p_regiao uuid)
returns table (id uuid, rede bigint, novos_14d bigint, novos_7d bigint) language plpgsql stable
set search_path = multiplica, extensions, pg_temp
set plan_cache_mode = force_generic_plan
as $$
#variable_conflict use_column
declare
  d14 timestamptz := desde_dias(14);
  d7 timestamptz := desde_dias(7);
begin
  return query
  select k.id, count(d.id), count(d.id) filter (where d.entrada_em >= d14), count(d.id) filter (where d.entrada_em >= d7)
    from unnest(p_ids) u (id)
    join pessoa k on k.id = u.id
    left join conta_pessoas(p_campanha, null, p_regiao, null, '{}') d on d.caminho <@ k.caminho and d.id <> k.id
   group by k.id;
end $$;
revoke execute on function multiplica.redes_de(uuid, uuid[], uuid) from public, anon, authenticated;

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
  muns7 jsonb;
  todas bigint;
  todas7 bigint;
  redes jsonb;
  redes7 jsonb;
  hoje date := dia_br(now());
  d7 timestamptz := desde_dias(7);
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['ajustes']);
  reg := ctx_regiao(c);
  restrito := c.raiz is not null or reg is not null;
  -- 1 leitura da rede por município serve à meta da campanha, das regiões e dos municípios. Meta de pessoa conta a rede
  -- dela, por conjunto. Perfil que vê parte da rede só recebe meta de pessoa.
  if not restrito then
    select coalesce(jsonb_object_agg(y.municipio_cod, y.n), '{}'), coalesce(jsonb_object_agg(y.municipio_cod, y.n7), '{}'), coalesce(sum(y.n), 0), coalesce(sum(y.n7), 0)
      into muns, muns7, todas, todas7
      from (select x.municipio_cod, count(*) as n, count(*) filter (where x.entrada_em >= d7) as n7
              from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x group by 1) y;
  end if;
  select jsonb_object_agg(d.id, d.rede), jsonb_object_agg(d.id, d.novos_7d) into redes, redes7
    from redes_de(c.campanha_id, array(select m.alvo_id::uuid from meta m
                                        where m.campanha_id = c.campanha_id and m.alvo_tipo = 'pessoa' and m.removido_em is null), reg) d;
  return coalesce((
    select jsonb_agg(x.linha order by x.ordem, x.nome, x.id)
      from (
        select jsonb_build_object('id', ca.id, 'alvo_tipo', 'campanha', 'alvo_id', null, 'alvo_nome', ca.nome_urna,
                                  'pessoas', ca.meta_pessoas, 'ate', ca.meta_ate,
                                  'atual', todas,
                                  'entradas_7d', todas7,
                                  'dias_restantes', ca.meta_ate - hoje,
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
                                  'entradas_7d', case m.alvo_tipo
                                             when 'regiao' then (select coalesce(sum((muns7 ->> k)::bigint), 0) from regiao_municipios(r.id) k)
                                             when 'municipio' then coalesce((muns7 ->> m.alvo_id)::bigint, 0)
                                             else (redes7 ->> m.alvo_id)::bigint end,
                                  'dias_restantes', m.ate - hoje,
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

create or replace function multiplica.acima_de_entrada_14d(p_campanha uuid)
returns setof bigint language sql stable
as $$
  -- Junta os caminhos iguais antes de abrir: irmãos têm o mesmo caminho acima deles.
  select distinct a::bigint
    from (select distinct extensions.ltree2text(extensions.subpath(d.caminho, 0, -1)) as acima
            from multiplica.pessoa d
           where d.campanha_id = p_campanha and d.removido_em is null and d.entrada_em >= multiplica.desde_dias(14)
             and extensions.nlevel(d.caminho) > 1) x
    cross join lateral unnest(string_to_array(x.acima, '.')) a
$$;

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
           'cidades', count(*), 'sem_contato', coalesce(sum(m.sem_contato), 0),
           'sem_contato_pode', coalesce(sum(m.sem_contato_pode), 0), 'novos_7d_pode', coalesce(sum(m.novos_7d_pode), 0))
    into v
    from (select count(*) as rede_total,
                 count(*) filter (where pessoa_no_grupo('diretas', x.situacao, x.entrada_em, x.indicado_por, p_eu)) as diretas,
                 count(*) filter (where pessoa_no_grupo('confirmados', x.situacao, x.entrada_em, x.indicado_por, p_eu)) as confirmados,
                 count(*) filter (where pessoa_no_grupo('pendentes', x.situacao, x.entrada_em, x.indicado_por, p_eu)) as pendentes,
                 count(*) filter (where x.nova) as novos_7d,
                 count(*) filter (where pessoa_no_grupo('novos_14d', x.situacao, x.entrada_em, x.indicado_por, p_eu, d14)) as novos_14d,
                 count(*) filter (where x.lider) as liderancas,
                 count(*) filter (where q_lider and x.lider and x.seq in (select a from acima_de_entrada_14d(p_campanha) a)) as liderancas_ativas,
                 count(*) filter (where x.falta) as sem_contato,
                 count(*) filter (where x.falta and x.pode) as sem_contato_pode,
                 count(*) filter (where x.pode and x.nova) as novos_7d_pode
            from (select y.id, y.seq, y.situacao, y.entrada_em, y.indicado_por, y.municipio_cod,
                         q_lider and (y.papel = 'lideranca' or y.id in (select l from lideranca_por_indicacao(p_campanha) l)) as lider,
                         q_contato and y.id not in (select k from com_contato(p_campanha) k) as falta,
                         -- Rede inteira: o conjunto lido 1 vez. Parte da rede: 1 busca no índice por pessoa.
                         q_contato and case when p_raiz is null and p_regiao is null then y.id in (select a from autorizam_mensagens() a)
                                            else exists (select 1 from autorizam_mensagens() a (id) where a.id = y.id) end as pode,
                         pessoa_no_grupo('novos_7d', y.situacao, y.entrada_em, y.indicado_por, p_eu, d7) as nova
                    from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, '{}') y offset 0) x
           group by x.municipio_cod) m;
  if 'pedidos_abertos' = any (quer) then
    v := v || jsonb_build_object('pedidos_abertos', metrica_valor(p_campanha, p_raiz, p_regiao, p_eu, 'pedidos_abertos'));
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'chave', m.chave, 'rotulo', m.rotulo, 'medida', m.medida, 'cor', m.cor, 'lista', m.lista,
                   'valor', (v ->> m.chave)::bigint)
                   || case when q_contato and v ? (m.chave || '_pode') then jsonb_build_object('autorizaram', (v ->> (m.chave || '_pode'))::bigint) else '{}' end order by m.ordem), '[]')
            from metrica m
           where m.chave = any (quer) and (m.chave <> 'diretas' or p_eu is not null));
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
  ultimos uuid[];
  autorizou jsonb := '{"consentimento": "mensagens"}';
  chamar bigint := 0;
  saudar bigint := 0;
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
              jsonb_build_object('pessoas', ca.meta_pessoas, 'ate', ca.meta_ate, 'dias_restantes', ca.meta_ate - dia_br(now()),
                                 'entradas_7d', (select (x ->> 'valor')::bigint from jsonb_array_elements(nums) x
                                                  where x ->> 'chave' = 'novos_7d'),
                                 'valor', (select (x ->> 'valor')::bigint from jsonb_array_elements(nums) x
                                            where x ->> 'chave' = 'rede_total')) end,
    'crescimento', dias,
    'ultimas', (select coalesce(jsonb_agg(l.linha order by l.ordem), '[]')
                  from pessoas_linhas(ultimos, c.ver_dados, reg) l),
    'fontes', fontes);
end $function$;
