CREATE OR REPLACE FUNCTION multiplica.plataforma_candidatura_json(p_campanha uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select jsonb_build_object('campanha_id', ca.id, 'nome_urna', ca.nome_urna, 'cargo', (select nome from cargo where chave = ca.cargo),
                            'slug', ca.slug, 'situacao', ca.situacao,
                            'numeros', numeros(ca.id, null, null, null, 'organizacao'))
    from campanha ca where ca.id = p_campanha
$function$
;
