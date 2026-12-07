CREATE OR REPLACE FUNCTION multiplica.ctx_regiao(c multiplica.contexto)
 RETURNS uuid
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$ select case when c.preso_regiao then c.regiao_id end $function$
;
