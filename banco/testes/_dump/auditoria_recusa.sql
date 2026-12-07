CREATE OR REPLACE FUNCTION multiplica.auditoria_recusa()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  perform multiplica.erro('auditoria_so_inclusao', 'O histórico só aceita inclusão. Nada é alterado nem apagado.');
  return null;
end $function$
;
