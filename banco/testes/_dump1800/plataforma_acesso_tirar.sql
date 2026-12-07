CREATE OR REPLACE FUNCTION multiplica.plataforma_acesso_tirar(p_membro uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  m membro;
begin
  update membro set ativo = false where id = p_membro returning * into m;
  if m.id is null then
    perform erro('acesso_nao_existe', 'Este acesso não existe.');
  end if;
  perform auditar_conta(u, 'plataforma_acesso_tirar', m.usuario, jsonb_build_object('acesso', m.id),
                        null, m.campanha_id, m.organizacao_id);
  return jsonb_build_object('acesso', m.id, 'ativo', false);
end $function$
;
