CREATE OR REPLACE FUNCTION multiplica.perfil_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  return coalesce((
    select jsonb_agg(to_jsonb(pf) - 'campanha_id' - 'organizacao_id' order by pf.fixo desc, pf.nome)
      from perfil pf
     where pf.campanha_id is not distinct from c.campanha_id and pf.organizacao_id is not distinct from c.organizacao_id), '[]'::jsonb);
end $function$
;
