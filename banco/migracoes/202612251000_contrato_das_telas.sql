-- Multiplica 48: o que as telas pediram ao banco (defeito W7 e pedidos 8 a 12).
-- meus_acessos diz se o perfil vê dados pessoais e se edita. planilhas_contar e gestao_resumo trocam várias chamadas
-- por 1. Rótulos de 4 números, ponto de milhar no texto das tarefas e situação da candidatura no resumo da organização.
-- Só campo novo e função nova: nada sai.

update multiplica.metrica m set rotulo = x.rotulo
  from (values ('cidades', 'Municípios com pessoas'), ('liderancas_ativas', 'Lideranças com entrada em 14 dias'),
               ('confirmados', 'Celular confirmado pela equipe'), ('pedidos_abertos', 'Pedidos de exclusão')) as x (chave, rotulo)
 where m.chave = x.chave;

create or replace function multiplica.milhar(p bigint)
returns text language sql immutable
set search_path = pg_catalog
as $$ select replace(to_char(p, 'FM999,999,999,999,990'), ',', '.') $$;

-- Quantas metas meta_listar devolve, sem contar a rede de cada uma.
create or replace function multiplica.metas_contar(c multiplica.contexto)
returns bigint language sql stable
set search_path = multiplica, pg_temp
as $$
  select (select count(*) from campanha ca where ca.id = c.campanha_id and ca.meta_pessoas is not null
             and c.raiz is null and ctx_regiao(c) is null)
       + (select count(*) from meta m left join pessoa pe on pe.id = case when m.alvo_tipo = 'pessoa' then m.alvo_id::uuid end
           where m.campanha_id = c.campanha_id and m.removido_em is null and m.alvo_tipo <> 'campanha'
             and (m.alvo_tipo <> 'pessoa' or pe.removido_em is null)
             and ((c.raiz is null and ctx_regiao(c) is null) or (m.alvo_tipo = 'pessoa' and no_escopo(c, pe.id))));
$$;

-- Linhas de cada planilha que o perfil baixa. Chave ausente: o perfil não baixa aquela planilha.
create or replace function multiplica.planilhas_contar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  s jsonb := '{}';
  reg uuid;
begin
  if c.organizacao_id is not null then
    if pode_destino(c, array['candidaturas', 'marca']) then
      s := s || jsonb_build_object('numeros',
        (select count(*) from organizacao_campanha oc where oc.organizacao_id = c.organizacao_id and oc.situacao = 'ativa')
        * (select count(*) from metrica m where 'organizacao' = any (m.contextos)));
    end if;
    if pode_destino(c, array['convites', 'planilhas']) then
      s := s || jsonb_build_object('links', (select count(*) from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'));
    end if;
  else
    reg := ctx_regiao(c);
    if pode_destino(c, array['planilhas', 'pessoas', 'minha_rede', 'mapa']) then
      s := s || jsonb_build_object(
        'pessoas', (select count(*) from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}')),
        'liderancas', (select count(*) from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "liderancas"}')));
    end if;
    if pode_destino(c, array['planilhas', 'inicio']) then
      s := s || jsonb_build_object('numeros', (select count(*) from metrica m
        where case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end = any (m.contextos)
          and (m.chave <> 'pedidos_abertos' or pode_area(c, 'pedidos'))));
    end if;
    if pode_destino(c, array['convites', 'planilhas']) then
      s := s || jsonb_build_object('links', (select count(*) from link l
        where l.campanha_id = c.campanha_id and (l.tipo <> 'pessoal' or l.dono_pessoa = c.pessoa_id) and convite_ve(c, l)));
    end if;
    if pode_destino(c, array['gastos']) and c.financeiro then
      s := s || jsonb_build_object('gastos', (select count(*) from gasto g where g.campanha_id = c.campanha_id));
    end if;
    if pode_destino(c, array['ajustes']) then
      s := s || jsonb_build_object('metas', metas_contar(c));
    end if;
    if 'simular' = any (coalesce(c.destinos, '{}')) then
      s := s || jsonb_build_object(
        'cenarios', (select count(*) from cenario x where x.campanha_id = c.campanha_id and x.removido_em is null),
        'aliados', (select count(*) from aliado x where x.campanha_id = c.campanha_id and x.removido_em is null));
    end if;
  end if;
  if pode_area(c, 'equipe') then
    s := s || jsonb_build_object(
      'equipe', (select count(*) from membro m where m.campanha_id is not distinct from c.campanha_id
                    and m.organizacao_id is not distinct from c.organizacao_id and acesso_no_alcance(c, m)),
      'perfis', (select count(*) from perfil pf where pf.campanha_id is not distinct from c.campanha_id
                    and pf.organizacao_id is not distinct from c.organizacao_id));
  end if;
  if pode_area(c, 'historico') then
    s := s || jsonb_build_object('historico', historico_pagina(c, '{}', 0, 0) -> 'total');
  end if;
  return s;
end $$;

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
            and m.organizacao_id is not distinct from c.organizacao_id and acesso_no_alcance(c, m))),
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

CREATE OR REPLACE FUNCTION multiplica.meus_acessos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
                 'dado_pessoal', pf.ver_dados_pessoais,
                 'editar', pf.editar,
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
                 'dado_pessoal', pf.ver_dados_pessoais,
                 'editar', pf.editar,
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
end $function$;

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
               'situacao', ca.situacao,
               'desde', oc.desde,
               'apresentacao', apresentacao(null, c.organizacao_id, oc.campanha_id) -> 'candidatura',
               'numeros', numeros(oc.campanha_id, null, null, null, 'organizacao'))
             order by ca.nome_urna)
        from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
       where oc.organizacao_id = c.organizacao_id and oc.situacao = 'ativa'), '[]'::jsonb));
end $function$;

revoke execute on function multiplica.milhar(bigint),
  multiplica.metas_contar(multiplica.contexto)
  from public, anon, authenticated;
revoke execute on function multiplica.planilhas_contar(uuid),
  multiplica.gestao_resumo(uuid)
  from public;
grant execute on function multiplica.planilhas_contar(uuid),
  multiplica.gestao_resumo(uuid)
  to anon, authenticated;

notify pgrst, 'reload schema';
