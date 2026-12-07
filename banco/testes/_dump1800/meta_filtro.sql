CREATE OR REPLACE FUNCTION multiplica.meta_filtro(p_alvo_tipo text, p_alvo_id text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  select case p_alvo_tipo
           when 'regiao' then jsonb_build_object('regiao', p_alvo_id)
           when 'municipio' then jsonb_build_object('municipio', p_alvo_id)
           when 'pessoa' then jsonb_build_object('sub_rede_de', p_alvo_id)
           else '{}'::jsonb end
$function$
;
