CREATE OR REPLACE FUNCTION multiplica.falha_muitas()
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$ select falha('muitas_tentativas', 'Muitas tentativas a partir desta conexão. Espere 10 minutos e tente de novo.') $function$
;
