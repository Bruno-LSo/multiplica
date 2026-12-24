-- Multiplica 33: Lideranças numa chamada só, com "Entraram em 14 dias" e "Na rede", em ordem de atividade, em páginas.
-- Antes a tela chamava rede_abrir 1 vez por liderança e não podia ordenar por atividade com mais de 1 página.

-- Aceita o filtro da Lista. Ordem: mais entradas em 14 dias na rede da liderança; no empate, quem entrou por último.
create or replace function multiplica.liderancas_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql volatile security definer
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
end $$;

revoke execute on function multiplica.liderancas_listar(uuid, jsonb, integer) from public;
grant execute on function multiplica.liderancas_listar(uuid, jsonb, integer) to anon, authenticated;
notify pgrst, 'reload schema';
