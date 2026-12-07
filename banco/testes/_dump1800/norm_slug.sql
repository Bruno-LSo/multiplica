CREATE OR REPLACE FUNCTION multiplica.norm_slug(p text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  v text := lower(btrim(coalesce(p, '')));
begin
  if v !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or v like '%--%' then
    perform erro('slug_invalido', 'Use de 3 a 40 letras sem acento, números ou hífen, sem espaço. Comece e termine com letra ou número.');
  end if;
  if exists (select 1 from palavra_reservada where palavra = v) then
    perform erro('slug_reservado', 'Este endereço é reservado. Escolha outro.');
  end if;
  return v;
end $function$
;
