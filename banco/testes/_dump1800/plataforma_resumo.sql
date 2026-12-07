CREATE OR REPLACE FUNCTION multiplica.plataforma_resumo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  perform exigir_plataforma();
  return jsonb_build_object(
    'organizacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'organizacao_id', o.id, 'tipo', o.tipo, 'nome', o.nome, 'slug', o.slug, 'ativo', o.ativo,
               'candidaturas', coalesce((
                 select jsonb_agg(plataforma_candidatura_json(oc.campanha_id) || jsonb_build_object('desde', oc.desde)
                                  order by ca.nome_urna)
                   from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
                  where oc.organizacao_id = o.id and oc.situacao = 'ativa'), '[]'::jsonb))
             order by o.nome)
        from organizacao o), '[]'::jsonb),
    'avulsas', coalesce((
      select jsonb_agg(plataforma_candidatura_json(ca.id) order by ca.nome_urna)
        from campanha ca
       where not exists (select 1 from organizacao_campanha oc where oc.campanha_id = ca.id and oc.situacao = 'ativa')),
      '[]'::jsonb));
end $function$
;
