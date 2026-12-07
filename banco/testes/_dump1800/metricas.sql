CREATE OR REPLACE FUNCTION multiplica.metricas()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  perform conta_atual();
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'chave', chave, 'rotulo', rotulo, 'medida', medida, 'cor', cor, 'lista', lista,
                   'contextos', contextos, 'descricao', descricao, 'filtro', jsonb_build_object('chave', chave))
                 order by ordem), '[]')
            from metrica);
end $function$
;
