CREATE OR REPLACE FUNCTION multiplica.cenario_tirar(p_acesso uuid, p_cenario uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  x cenario;
begin
  perform exigir_simular(c, true);
  update cenario set removido_em = now()
   where id = p_cenario and campanha_id = c.campanha_id and removido_em is null
  returning * into x;
  if x.id is null then
    perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'cenario_tirar', 'cenario', x.id::text, jsonb_build_object('nome', x.nome));
  return jsonb_build_object('id', x.id, 'removido', true);
end $function$
;
