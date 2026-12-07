CREATE OR REPLACE FUNCTION multiplica.titular_atender(p_acesso uuid, p_pedido uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  t pedido_titular;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into t from pedido_titular where id = p_pedido and campanha_id = c.campanha_id for update;
  if t.id is null then
    perform erro('pedido_nao_existe', 'Este pedido não existe nesta campanha.');
  end if;
  if t.atendido_em is not null then
    perform erro('pedido_ja_atendido', 'Este pedido já foi atendido.');
  end if;
  if t.tipo = 'excluir' then
    perform pessoa_anonimizar(t.pessoa_id);
  end if;
  update pedido_titular set atendido_em = now(), atendido_por = c.membro_id where id = t.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_atender', 'pedido_titular', t.id::text,
                  jsonb_build_object('tipo', t.tipo, 'pessoa', t.pessoa_id));
  return jsonb_build_object('pedido', t.id, 'tipo', t.tipo, 'atendido_em', now());
end $function$
;
