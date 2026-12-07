CREATE OR REPLACE FUNCTION multiplica.dia_br(p timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$ select (p at time zone 'America/Sao_Paulo')::date $function$
;
