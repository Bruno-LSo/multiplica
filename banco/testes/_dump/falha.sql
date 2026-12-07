CREATE OR REPLACE FUNCTION multiplica.falha(p_codigo text, p_mensagem text, p_extra jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$ select jsonb_build_object('ok', false, 'erro', p_codigo, 'mensagem', p_mensagem) || coalesce(p_extra, '{}') $function$
;
