CREATE OR REPLACE FUNCTION multiplica.pessoa_trocar_indicador(p_acesso uuid, p_pessoa uuid, p_novo uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  antes uuid;
  n integer;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  perform exigir_escopo(c, p_pessoa);
  perform exigir_escopo(c, p_novo);
  select indicado_por into antes from pessoa where id = p_pessoa;
  n := rede_mover(p_pessoa, p_novo);
  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_trocar_indicador', 'pessoa', p_pessoa::text,
                  jsonb_build_object('de', antes, 'para', p_novo, 'afetadas', n));
  return jsonb_build_object('pessoa', p_pessoa, 'indicado_por', p_novo, 'afetadas', n);
end $function$
;
