CREATE OR REPLACE FUNCTION multiplica.campanha_tem_organizacao(p_campanha uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  select exists (select 1 from organizacao_campanha oc join organizacao o on o.id = oc.organizacao_id
                  where oc.campanha_id = p_campanha and oc.situacao = 'ativa' and o.ativo)
$function$
;
