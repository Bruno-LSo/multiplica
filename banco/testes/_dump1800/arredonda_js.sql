CREATE OR REPLACE FUNCTION multiplica.arredonda_js(x double precision)
 RETURNS bigint
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$ select floor(x + 0.5)::bigint $function$
;
