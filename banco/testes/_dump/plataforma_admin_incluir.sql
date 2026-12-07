CREATE OR REPLACE FUNCTION multiplica.plataforma_admin_incluir(p_nome text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  g record;
begin
  select * into g from conta_garantir(p_nome, p_email, u);
  if exists (select 1 from plataforma_admin where conta_id = g.conta_id) then
    perform erro('ja_administrador', 'Esta conta já administra a plataforma.');
  end if;
  insert into plataforma_admin (conta_id, criada_por) values (g.conta_id, u);
  perform auditar_conta(u, 'plataforma_admin_incluir', g.conta_id, jsonb_build_object('conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('conta', g.conta_id, 'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $function$
;
