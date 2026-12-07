CREATE OR REPLACE FUNCTION multiplica.pessoa_json(p multiplica.pessoa, p_ver_dados boolean)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p.id,
    'nome', case when p_ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
    'celular', case when p_ver_dados then p.celular_e164 end,
    'email', case when p_ver_dados then p.email end,
    'municipio_cod', p.municipio_cod,
    'municipio', (select nome from municipio where cod_ibge = p.municipio_cod),
    'uf', p.uf,
    'papel', p.papel,
    'situacao', p.situacao,
    'nivel', p.nivel,
    'entrada_em', p.entrada_em,
    'indicado_por', p.indicado_por,
    'indicado_por_nome', case when p_ver_dados then (select nome_mostrar(i.nome, i.nome_exibicao) from pessoa i where i.id = p.indicado_por) end,
    'diretas', (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null)))
$function$
;
