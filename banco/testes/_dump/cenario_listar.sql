CREATE OR REPLACE FUNCTION multiplica.cenario_listar(p_acesso uuid)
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
    select jsonb_agg(jsonb_build_object('id', x.id, 'tipo', x.tipo, 'nome', x.nome, 'parametros', x.parametros,
                                        'criado_em', x.criado_em, 'mudado_em', x.mudado_em)
                     order by coalesce(x.mudado_em, x.criado_em) desc, x.id)
      from cenario x
     where x.campanha_id = c.campanha_id and x.removido_em is null), '[]'::jsonb);
end $function$
;
