CREATE OR REPLACE FUNCTION multiplica.rede_numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select jsonb_build_object(
           'rede', count(*),
           'diretas', count(*) filter (where x.indicado_por = p_eu),
           'novos_7d', count(*) filter (where x.entrada_em >= now() - interval '7 days'),
           'novos_14d', count(*) filter (where x.entrada_em >= now() - interval '14 days'),
           'cidades', count(distinct x.municipio_cod))
    from pessoas_filtradas(p_campanha, p_raiz, p_regiao, p_eu, '{}') x
$function$
;
