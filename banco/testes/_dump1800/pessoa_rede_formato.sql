CREATE OR REPLACE FUNCTION multiplica.pessoa_rede_formato()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  new.rede := lower(btrim(new.rede));
  new.identificador := norm_rede(new.rede, new.identificador) ->> 'identificador';
  select p.campanha_id into new.campanha_id from pessoa p where p.id = new.pessoa_id;
  return new;
end $function$
;
