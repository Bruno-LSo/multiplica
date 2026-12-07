CREATE OR REPLACE FUNCTION multiplica.inicio(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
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
                                                              'nome', case when c.ver_dados then nome_mostrar(fp.nome, fp.nome_exibicao) end,
                                                              'novos_14d', f.n,
                                                              'filtro', jsonb_build_object('fonte', f.fonte_inicial, 'chave', 'novos_14d'))
                                           order by f.n desc), '[]')
                   from (select x.fonte_inicial, count(*) as n
                           from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "novos_14d"}') x
                          where x.fonte_inicial <> x.id
                          group by 1 order by 2 desc limit 5) f
                   join pessoa fp on fp.id = f.fonte_inicial) end);
end $function$
;
