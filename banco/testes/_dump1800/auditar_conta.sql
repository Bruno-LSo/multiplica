CREATE OR REPLACE FUNCTION multiplica.auditar_conta(p_conta uuid, p_acao text, p_alvo uuid DEFAULT NULL::uuid, p_detalhe jsonb DEFAULT '{}'::jsonb, p_membro uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid, p_organizacao uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  insert into auditoria (conta_id, membro, campanha_id, organizacao_id, acao, alvo_tipo, alvo_id, detalhe)
  values (p_conta, p_membro, p_campanha, p_organizacao, p_acao, case when p_alvo is not null then 'conta' end,
          p_alvo::text, coalesce(p_detalhe, '{}'));
$function$
;
