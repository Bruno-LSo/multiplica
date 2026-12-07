CREATE OR REPLACE FUNCTION multiplica.termo_vigente(p_tipo text)
 RETURNS smallint
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$ select max(versao) from termo where tipo = p_tipo and vigente_desde <= now() $function$
;
