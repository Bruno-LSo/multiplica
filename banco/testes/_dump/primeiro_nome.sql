CREATE OR REPLACE FUNCTION multiplica.primeiro_nome(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$ select split_part(regexp_replace(btrim(sem_acento(coalesce(p, ''))), '\s+', ' ', 'g'), ' ', 1) $function$
;
