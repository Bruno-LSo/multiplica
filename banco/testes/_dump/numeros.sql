CREATE OR REPLACE FUNCTION multiplica.numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_contexto text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', m.chave, 'rotulo', m.rotulo, 'medida', m.medida, 'cor', m.cor, 'lista', m.lista,
           'valor', metrica_valor(p_campanha, p_raiz, p_regiao, p_eu, m.chave))
         order by m.ordem), '[]')
    from metrica m
   where p_contexto = any (m.contextos)
     and (m.chave <> 'diretas' or p_eu is not null)
$function$
;
