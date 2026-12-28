-- Multiplica 69: o Histórico da candidatura, da organização e da plataforma sem os gastos, para quem não tem a permissão financeira.
-- Saem as linhas de gasto, de pagamento, da planilha de gastos e do perfil que tem a permissão; o total acompanha. Nas outras, o
-- detalhe perde a chave "financeiro", o destino "gastos" e o identificador do perfil que a pessoa não vê.
-- Muda também o texto de quem está fora da área: "Pessoa de fora da sua área", o mesmo das outras telas.

create function multiplica.historico_de_gasto(p_alvo_tipo text, p_alvo_id text, p_detalhe jsonb, p_perfis text[]) returns boolean
 language sql immutable
as $$
  select case p_alvo_tipo
           when 'gasto' then true
           when 'planilha' then p_alvo_id is not distinct from 'gastos'
           -- a permissão dada; a que só saiu, sem outra mudança; e o perfil que a tem hoje
           when 'perfil' then coalesce(p_detalhe ->> 'financeiro', 'false') <> 'false' or p_detalhe ? 'motivo'
                              or (p_detalhe ? 'financeiro' and p_detalhe - 'financeiro' = '{}') or coalesce(p_alvo_id = any (p_perfis), false)
           else false end
$$;
create function multiplica.detalhe_sem_gasto(p_detalhe jsonb, p_perfis text[]) returns jsonb
 language sql immutable
as $$
  -- 1 busca só pelas 3 chaves: a maior parte das linhas não tem nenhuma e sai como está
  select case when p_detalhe ?| array['financeiro', 'destinos', 'perfil']
              then jsonb_set(p_detalhe - 'financeiro' - case when p_detalhe ->> 'perfil' = any (p_perfis) then 'perfil' else '' end,
                             '{destinos}', case when jsonb_typeof(p_detalhe -> 'destinos') = 'array' then (p_detalhe -> 'destinos') - 'gastos' else coalesce(p_detalhe -> 'destinos', 'null') end, false)
              else p_detalhe end
$$;
revoke execute on function multiplica.historico_de_gasto(text, text, jsonb, text[]) from public;
revoke execute on function multiplica.detalhe_sem_gasto(jsonb, text[]) from public;
create index auditoria_gasto_idx on multiplica.auditoria (campanha_id, organizacao_id, membro)
  where alvo_tipo in ('gasto', 'planilha', 'perfil') and (alvo_tipo <> 'planilha' or alvo_id = 'gastos');

CREATE OR REPLACE FUNCTION multiplica.historico_fora(c multiplica.contexto, p_ids bigint[])
 RETURNS TABLE(id bigint, alvo_id text, detalhe jsonb, fora bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
 SET plan_cache_mode TO 'force_generic_plan'
AS $function$
#variable_conflict use_column
declare
  texto constant text := 'Pessoa de fora da sua área';
  muns text[] := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
  v record;
  t text;
  parte text;
begin
  if p_ids is null then
    return;
  end if;
  for v in
    with l as materialized (
      select a.id, a.alvo_id, a.detalhe, coalesce(a.alvo_tipo = 'link', false) as de_link, a.detalhe #>> '{filtro,texto}' is not null as busca,
             case when a.alvo_tipo = 'link' then a.alvo_id else a.detalhe #>> '{filtro,link}' end as slug
        from auditoria a where a.id = any (p_ids)),
    -- 1 pedaço por texto do detalhe. O que é só o identificador, o caso comum, não passa pela expressão, que é a parte lenta.
    pedaco as materialized (
      select l.id, s, pg_input_is_valid(s, 'uuid') as inteiro
        from l cross join lateral string_to_table(concat_ws('"', l.alvo_id, l.detalhe), '"') s where length(s) >= 36),
    -- citado é o texto como está na linha: serve à troca
    cita as materialized (
      select pedaco.id, s as citado, s::uuid as pessoa, false as pelo_slug from pedaco where inteiro
      union all
      select pedaco.id, m[1], m[1]::uuid, false
        from pedaco cross join lateral regexp_matches(s, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', 'g') m where not inteiro
      union all
      select l.id, k.dono_pessoa::text, k.dono_pessoa, true from l join link k on k.slug = l.slug where k.dono_pessoa is not null),
    longe as materialized (
      select p.id
        from (select distinct cita.pessoa from cita) d join pessoa p on p.id = d.pessoa
       where na_area(c.raiz, muns, c.pessoa_id, p.id, p.caminho, p.municipio_cod) is not true),
    troca as (
      select cita.id, count(distinct cita.pessoa) as n, array_agg(cita.citado) as citados, bool_or(cita.pelo_slug) as pelo_slug
        from cita join longe on longe.id = cita.pessoa group by 1)
    select l.*, troca.n, troca.citados, troca.pelo_slug
      from l left join troca on troca.id = l.id where troca.n > 0 or l.busca
  loop
    id := v.id; alvo_id := v.alvo_id; detalhe := v.detalhe; fora := v.n;
    if v.n > 0 then
      t := v.detalhe::text;
      foreach parte in array v.citados loop
        t := replace(t, parte, texto);
        alvo_id := replace(alvo_id, parte, texto);
      end loop;
      detalhe := t::jsonb;
      if v.de_link then
        alvo_id := texto;
        detalhe := jsonb_set(jsonb_set(detalhe, '{antes,rotulo}', to_jsonb(texto), false), '{depois,rotulo}', to_jsonb(texto), false);
      elsif v.pelo_slug then
        detalhe := jsonb_set(detalhe, '{filtro,link}', to_jsonb(texto));
      end if;
    end if;
    if v.busca then
      detalhe := jsonb_set(detalhe, '{filtro,texto}', '"[busca]"');
    end if;
    return next;
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.historico_pagina(c multiplica.contexto, p_filtro jsonb, p_pular bigint, p_quantas bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  f jsonb := coalesce(p_filtro, '{}');
  -- Conta da Frente e candidatura ligada a uma Frente: o detalhe sai sem partido e sem número.
  frente boolean := esconde_partido(coalesce(c.via_organizacao, c.organizacao_id), c.campanha_id);
  so_as_minhas boolean := c.so_rede or c.preso_regiao;
  v_de timestamptz;
  v_ate timestamptz;
  sem_gasto boolean := not c.financeiro;
  ocultos text[] := case when not c.financeiro then array(select pf.id::text from perfil pf
    where pf.campanha_id is not distinct from c.campanha_id and pf.organizacao_id is not distinct from c.organizacao_id and perfil_oculto(c, pf)) end;
  escondidas bigint[];
begin
  if not pode_area(c, 'historico') then
    perform erro('sem_permissao', 'Seu perfil não abre o Histórico. Peça a quem tem Acesso total.');
  end if;
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  begin
    v_de := ((f ->> 'desde')::date)::timestamp at time zone 'America/Sao_Paulo';
    v_ate := ((f ->> 'ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo';
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  end;
  -- As poucas linhas que não aparecem, achadas pelo índice: contar as outras custa o mesmo de antes.
  if sem_gasto and so_as_minhas then
    -- quem só vê o que fez procura só entre as próprias linhas
    escondidas := array(select a.id from auditoria a
      where a.campanha_id = c.campanha_id and a.membro = c.membro_id
        and a.alvo_tipo in ('gasto', 'planilha', 'perfil') and (a.alvo_tipo <> 'planilha' or a.alvo_id = 'gastos')
        and historico_de_gasto(a.alvo_tipo, a.alvo_id, a.detalhe, ocultos));
  elsif sem_gasto then
    escondidas := array(select a.id from auditoria a
      where (c.campanha_id is null or a.campanha_id = c.campanha_id) and (c.organizacao_id is null or a.organizacao_id = c.organizacao_id)
        and a.alvo_tipo in ('gasto', 'planilha', 'perfil') and (a.alvo_tipo <> 'planilha' or a.alvo_id = 'gastos')
        and historico_de_gasto(a.alvo_tipo, a.alvo_id, a.detalhe, ocultos));
  end if;
  if escondidas = '{}' then
    escondidas := null;
  end if;
  return (
    with h as not materialized (
      select a.* from auditoria a
       where (c.campanha_id is null or a.campanha_id = c.campanha_id)
         and (c.organizacao_id is null or a.organizacao_id = c.organizacao_id)
         and (not so_as_minhas or a.membro = c.membro_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (v_de is null or a.quando >= v_de)
         and (v_ate is null or a.quando < v_ate)
         and (escondidas is null or a.id <> all (escondidas))),
    pagina as materialized (select * from h order by quando desc, id desc offset p_pular limit p_quantas)
    select jsonb_build_object(
      'total', (select count(*) from h),
      'linhas', (select coalesce(jsonb_agg(
                   case when c.ver_dados then jsonb_build_object(
                          'quando', x.quando, 'quem', co.email, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'acao', x.acao,
                          'alvo_tipo', x.alvo_tipo, 'alvo_id', case when t.id is null then x.alvo_id else t.alvo_id end,
                          'detalhe', case when frente then detalhe_sem_partido(k.detalhe) else k.detalhe end)
                          || case when t.fora > 0 then jsonb_build_object('fora_da_area', t.fora) else '{}' end
                        else jsonb_build_object('quando', x.quando, 'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'completo', false) end
                   order by x.quando desc, x.id desc), '[]')
                   from pagina x
                   -- quem vê a rede inteira manda a lista vazia: a função volta na hora
                   left join historico_fora(c, case when so_as_minhas and c.ver_dados then array(select id from pagina) end) t on t.id = x.id
                   cross join lateral (select case when sem_gasto then detalhe_sem_gasto(coalesce(t.detalhe, x.detalhe), ocultos)
                                                   else coalesce(t.detalhe, x.detalhe) end as detalhe) k
                   left join membro m on m.id = x.membro
                   left join conta co on co.id = coalesce(m.usuario, x.conta_id))));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_historico(p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid;
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  ocultos text[];
  -- as candidaturas e as organizações em que quem administra tem a permissão financeira, por acesso próprio ou pela organização
  com_gasto uuid[];
begin
  u := exigir_plataforma();
  ocultos := array(select pf.id::text from perfil pf where pf.financeiro and pf.tipo = 'personalizado');
  com_gasto := array(
    select coalesce(m.campanha_id, m.organizacao_id) from membro m join perfil pf on pf.id = m.perfil_id where m.usuario = u and m.ativo and pf.financeiro
    union
    select oc.campanha_id from membro m join perfil pf on pf.id = m.perfil_id
      join organizacao_campanha oc on oc.organizacao_id = m.organizacao_id and oc.situacao = 'ativa'
     where m.usuario = u and m.ativo and pf.financeiro);
  begin
    perform (f ->> 'campanha')::uuid, (f ->> 'organizacao')::uuid, (f ->> 'conta')::uuid, (f ->> 'desde')::date, (f ->> 'ate')::date;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end;
  return (
    with h as (
      select a.* from auditoria a
       where (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'campanha' is null or a.campanha_id = (f ->> 'campanha')::uuid)
         and (f ->> 'organizacao' is null or a.organizacao_id = (f ->> 'organizacao')::uuid)
         and (f ->> 'conta' is null or a.conta_id = (f ->> 'conta')::uuid)
         and (f ->> 'desde' is null or a.quando >= ((f ->> 'desde')::date)::timestamp at time zone 'America/Sao_Paulo')
         and (f ->> 'ate' is null or a.quando < ((f ->> 'ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo')
         and (coalesce(a.campanha_id, a.organizacao_id) = any (com_gasto)
              or not historico_de_gasto(a.alvo_tipo, a.alvo_id, a.detalhe, ocultos)))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(
                   jsonb_build_object(
                     'quando', x.quando,
                     'quem', coalesce((select co.email from conta co where co.id = x.conta_id),
                                      (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id),
                                      (select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'campanha_id', x.campanha_id, 'organizacao_id', x.organizacao_id,
                     'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'completo', x.completo)
                   || case when x.completo then jsonb_build_object('alvo_id', x.alvo_id, 'detalhe',
                          case when coalesce(x.campanha_id, x.organizacao_id) = any (com_gasto) then x.detalhe else detalhe_sem_gasto(x.detalhe, ocultos) end) else '{}'::jsonb end
                   order by x.quando desc, x.id desc), '[]')
                   from (select y.*,
                                (y.campanha_id is null and y.organizacao_id is null)
                                or exists (select 1 from membro m join perfil pf on pf.id = m.perfil_id
                                            where m.usuario = u and m.ativo
                                              and (m.campanha_id = y.campanha_id
                                                   or m.organizacao_id = y.organizacao_id
                                                   or (pf.tipo <> 'organizacao' and m.organizacao_id in (
                                                         select oc.organizacao_id from organizacao_campanha oc
                                                          where oc.campanha_id = y.campanha_id and oc.situacao = 'ativa')))) as completo
                           from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) y) x)));
end $function$;

notify pgrst, 'reload schema';
