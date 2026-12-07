CREATE OR REPLACE FUNCTION multiplica.titular_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'pedido', t.id, 'tipo', t.tipo, 'pessoa_id', t.pessoa_id,
           'nome', case when c.ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when c.ver_dados then p.nome end,
           'pedido_em', t.pedido_em, 'prazo_em', t.prazo_em, 'vencido', t.prazo_em < now()))
         order by t.prazo_em, t.id), '[]')
    into linhas
    from pedido_titular t join pessoa p on p.id = t.pessoa_id
   where t.campanha_id = c.campanha_id and t.atendido_em is null;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_listar', 'pedido_titular', null,
                  jsonb_build_object('linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('total', jsonb_array_length(linhas), 'linhas', linhas);
end $function$
;
