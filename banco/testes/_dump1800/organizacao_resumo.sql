CREATE OR REPLACE FUNCTION multiplica.organizacao_resumo(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'organizacao');
  return jsonb_build_object(
    'organizacao', apresentacao(null, c.organizacao_id, null),
    'organizacao_nome', (select o.nome from organizacao o where o.id = c.organizacao_id),
    'exibicao', (select o.exibicao from organizacao o where o.id = c.organizacao_id),
    'candidaturas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'campanha_id', oc.campanha_id,
               'desde', oc.desde,
               'apresentacao', apresentacao(null, c.organizacao_id, oc.campanha_id) -> 'candidatura',
               'numeros', numeros(oc.campanha_id, null, null, null, 'organizacao'))
             order by ca.nome_urna)
        from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
       where oc.organizacao_id = c.organizacao_id and oc.situacao = 'ativa'), '[]'::jsonb));
end $function$
;
