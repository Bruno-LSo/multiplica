CREATE OR REPLACE FUNCTION multiplica.plataforma_admin_tirar(p_conta uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  n integer;
begin
  perform 1 from plataforma_admin for update;
  if not exists (select 1 from plataforma_admin where conta_id = p_conta) then
    perform erro('nao_e_administrador', 'Esta conta não administra a plataforma.');
  end if;
  select count(*) into n from plataforma_admin;
  if n <= 1 then
    perform erro('ultimo_administrador', 'A plataforma precisa de 1 administrador ou mais. Inclua outro antes de tirar este.');
  end if;
  delete from plataforma_admin where conta_id = p_conta;
  perform auditar_conta(u, 'plataforma_admin_tirar', p_conta);
  return jsonb_build_object('conta', p_conta, 'administradores', n - 1);
end $function$
;
