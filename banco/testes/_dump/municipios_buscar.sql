CREATE OR REPLACE FUNCTION multiplica.municipios_buscar(p_texto text, p_uf text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  t text := btrim(sem_acento(p_texto));
begin
  if not limite('municipios_buscar', 300) then
    return falha_muitas();
  end if;
  if length(t) < 2 then
    return jsonb_build_object('ok', true, 'municipios', '[]'::jsonb);
  end if;
  return jsonb_build_object('ok', true, 'municipios', coalesce((
    select jsonb_agg(jsonb_build_object('cod', x.cod_ibge, 'nome', x.nome, 'uf', x.uf) order by x.ordem)
      from (select m.cod_ibge, m.nome, m.uf,
                   row_number() over (order by (m.nome_busca like like_seguro(t) || '%') desc,
                                               m.populacao desc nulls last, m.nome) as ordem
              from municipio m
             where (p_uf is null or m.uf = upper(btrim(p_uf)))
               and m.nome_busca like '%' || like_seguro(t) || '%'
             order by ordem
             limit 20) x), '[]'::jsonb));
end $function$
;
