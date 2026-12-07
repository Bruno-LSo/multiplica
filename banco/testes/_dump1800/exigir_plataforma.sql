CREATE OR REPLACE FUNCTION multiplica.exigir_plataforma()
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  u uuid := conta_atual();
begin
  if not exists (select 1 from plataforma_admin where conta_id = u) then
    perform erro('sem_permissao', 'Só a administração da plataforma faz isso.');
  end if;
  return u;
end $function$
;
