CREATE OR REPLACE FUNCTION multiplica.digitos(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$ select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') $function$
;
