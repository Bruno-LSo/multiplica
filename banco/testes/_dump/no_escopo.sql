CREATE OR REPLACE FUNCTION multiplica.no_escopo(c multiplica.contexto, p_pessoa uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select coalesce(p_pessoa = c.pessoa_id, false)
      or exists (select 1 from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
                  where x.id = p_pessoa)
$function$
;
