CREATE OR REPLACE FUNCTION multiplica.regiao_municipios(p_regiao uuid)
 RETURNS SETOF text
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  with recursive regs as (
    select id from regiao where id = p_regiao
    union all
    select r.id from regiao r join regs on r.pai = regs.id
  )
  select distinct rm.municipio_cod from regiao_municipio rm where rm.regiao_id in (select id from regs) and not rm.excecao
$function$
;
