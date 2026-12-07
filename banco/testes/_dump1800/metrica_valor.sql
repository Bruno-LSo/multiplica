CREATE OR REPLACE FUNCTION multiplica.metrica_valor(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_chave text, p_filtro jsonb DEFAULT '{}'::jsonb)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select case
           when p_chave = 'pedidos_abertos' then
             (select count(*) from pedido_titular t where t.campanha_id = p_campanha and t.atendido_em is null)
           else
             (select case when p_chave = 'cidades' then count(distinct municipio_cod) else count(*) end
                from pessoas_filtradas(p_campanha, p_raiz, p_regiao, p_eu,
                                       coalesce(p_filtro, '{}') || jsonb_build_object('chave', p_chave)))
         end
$function$
;
