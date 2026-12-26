-- Multiplica 52: inicio traz em acoes os pedidos de acesso à equipe que esperam resposta.
-- Só para quem abre a Equipe, com a contagem e o destino. Vem depois do pedido de exclusão, que tem prazo de lei.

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
