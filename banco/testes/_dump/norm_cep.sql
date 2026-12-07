CREATE OR REPLACE FUNCTION multiplica.norm_cep(p text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  d text := digitos(p);
begin
  if d = '' then
    return null;
  end if;
  if length(d) <> 8 or d = '00000000' then
    perform erro('cep_invalido', 'O CEP tem 8 números.');
  end if;
  return d;
end $function$
;
