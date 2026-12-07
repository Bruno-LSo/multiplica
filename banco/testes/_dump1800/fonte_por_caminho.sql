CREATE OR REPLACE FUNCTION multiplica.fonte_por_caminho(p_caminho extensions.ltree)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select case
           when nlevel(p_caminho) = 1 or r.papel <> 'candidato' then r.id
           else (select f.id from pessoa f where f.seq = ltree2text(subpath(p_caminho, 1, 1))::bigint)
         end
    from pessoa r
   where r.seq = ltree2text(subpath(p_caminho, 0, 1))::bigint
$function$
;
