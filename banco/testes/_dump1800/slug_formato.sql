CREATE OR REPLACE FUNCTION multiplica.slug_formato()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  new.slug := norm_slug(new.slug);
  return new;
end $function$
;
