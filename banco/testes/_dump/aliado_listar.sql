CREATE OR REPLACE FUNCTION multiplica.aliado_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir_simular(c, false);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'cargo', a.cargo, 'municipio_cod', a.municipio_cod,
                                        'municipio', mu.nome, 'uf', mu.uf, 'base', a.base, 'forca', a.forca,
                                        'relacao', a.relacao, 'criado_em', a.criado_em)
                     order by a.criado_em desc, a.id)
      from aliado a left join municipio mu on mu.cod_ibge = a.municipio_cod
     where a.campanha_id = c.campanha_id and a.removido_em is null), '[]'::jsonb);
end $function$
;
