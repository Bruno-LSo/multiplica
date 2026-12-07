CREATE OR REPLACE FUNCTION multiplica.erro(p_codigo text, p_mensagem text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
begin
  raise exception using errcode = 'P0001', message = p_codigo, detail = p_mensagem;
end $function$
;
