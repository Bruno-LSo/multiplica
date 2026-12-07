CREATE OR REPLACE FUNCTION multiplica.slug_de_nome(p text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  v text := btrim(regexp_replace(sem_acento(p), '[^a-z0-9]+', '-', 'g'), '-');
begin
  if length(v) > 34 then
    v := left(v, 35);
    v := case when v like '%-%' then regexp_replace(v, '-[^-]*$', '') else left(v, 34) end;
  end if;
  if length(v) < 3 then
    v := btrim('pessoa-' || v, '-');
  end if;
  return v;
end $function$
;
