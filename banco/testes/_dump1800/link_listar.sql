CREATE OR REPLACE FUNCTION multiplica.link_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid := ctx_regiao(c);
begin
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  -- Por link, 1 leitura da conta única com o filtro "link" (o mesmo que abre a lista), agrupada por dia.
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'vencido', l.validade is not null and l.validade < now(),
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome_mostrar(nome, nome_exibicao) from pessoa where id = l.dono_pessoa) end,
             'perfil', (select nome from perfil where id = l.perfil_id),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', k.total,
             'filtro', jsonb_build_object('link', l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object(
                                'dia', d.dia, 'visitas', d.visitas, 'cadastros', coalesce((k.por_dia ->> d.dia::text)::bigint, 0),
                                'filtro', jsonb_build_object('link', l.slug, 'entrada_de', d.dia, 'entrada_ate', d.dia))
                              order by d.dia), '[]')
                        from link_dia d
                       where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
      cross join lateral (
        select coalesce(sum(y.n), 0) as total, coalesce(jsonb_object_agg(y.dia::text, y.n), '{}') as por_dia
          from (select dia_br(x.entrada_em) as dia, count(*) as n
                  from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, jsonb_build_object('link', l.slug)) x
                 group by 1) y
        offset 0) k
     where l.campanha_id = c.campanha_id
       and ((c.perfil_tipo = 'acesso_total' and l.tipo <> 'pessoal') or l.dono_pessoa = c.pessoa_id)), '[]'::jsonb);
end $function$
;
