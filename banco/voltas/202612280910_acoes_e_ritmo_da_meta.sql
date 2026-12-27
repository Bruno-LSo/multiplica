-- Volta da 61. redes_de, meta_listar, acima_de_entrada_14d, numeros e inicio voltam ao texto da versão 10.

drop function multiplica.redes_de(uuid, uuid[], uuid);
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

create or replace function multiplica.acima_de_entrada_14d(p_campanha uuid)
returns setof bigint language sql stable
as $$
  select distinct a::bigint
    from multiplica.pessoa d
    cross join lateral unnest(string_to_array(extensions.ltree2text(d.caminho), '.')) a
   where d.campanha_id = p_campanha and d.removido_em is null
     and d.entrada_em >= multiplica.desde_dias(14) and a::bigint <> d.seq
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
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'sem_contato';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Chame %s %s sem contato registrado.', milhar(v),
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'sem_contato', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pendentes';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Confirme o celular de %s %s.', milhar(v),
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'pendentes', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'novos_7d';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Dê boas-vindas a %s %s que %s em 7 dias.', milhar(v),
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
