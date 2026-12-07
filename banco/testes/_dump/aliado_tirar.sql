CREATE OR REPLACE FUNCTION multiplica.aliado_tirar(p_acesso uuid, p_aliado uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  a aliado;
begin
  perform exigir_simular(c, true);
  update aliado set removido_em = now()
   where id = p_aliado and campanha_id = c.campanha_id and removido_em is null
  returning * into a;
  if a.id is null then
    perform erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'aliado_tirar', 'aliado', a.id::text, jsonb_build_object('nome', a.nome));
  return jsonb_build_object('id', a.id, 'removido', true);
end $function$
;
