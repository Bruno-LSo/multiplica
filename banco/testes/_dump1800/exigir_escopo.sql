CREATE OR REPLACE FUNCTION multiplica.exigir_escopo(c multiplica.contexto, p_pessoa uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if p_pessoa is null or not no_escopo(c, p_pessoa) then
    perform erro('fora_do_escopo', 'Esta pessoa não está na sua área.');
  end if;
end $function$
;
