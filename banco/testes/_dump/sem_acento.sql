CREATE OR REPLACE FUNCTION multiplica.sem_acento(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, '')))
$function$
;
