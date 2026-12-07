CREATE OR REPLACE FUNCTION multiplica.auditar(p_membro uuid, p_campanha uuid, p_organizacao uuid, p_acao text, p_alvo_tipo text DEFAULT NULL::text, p_alvo_id text DEFAULT NULL::text, p_detalhe jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  insert into auditoria (membro, campanha_id, organizacao_id, acao, alvo_tipo, alvo_id, detalhe)
  values (p_membro, p_campanha, p_organizacao, p_acao, p_alvo_tipo, p_alvo_id, coalesce(p_detalhe, '{}'));
$function$
;
