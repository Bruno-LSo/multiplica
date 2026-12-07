CREATE OR REPLACE FUNCTION multiplica.plataforma_iniciar(p_nome text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  g record;
  s text;
begin
  if exists (select 1 from plataforma_admin) then
    perform erro('plataforma_ja_iniciada', 'A plataforma já tem administrador. Peça a ele que inclua você.');
  end if;
  select * into g from conta_garantir(p_nome, p_email, null);
  s := coalesce(g.senha, senha_nova_gravar(g.conta_id, null));
  insert into plataforma_admin (conta_id) values (g.conta_id);
  perform auditar_conta(null, 'plataforma_iniciar', g.conta_id);
  return jsonb_build_object('conta', g.conta_id, 'senha_inicial', s);
end $function$
;
