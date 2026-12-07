CREATE OR REPLACE FUNCTION multiplica.meta_tirar(p_acesso uuid, p_meta uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  m meta;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if p_meta = c.campanha_id then
    if not exists (select 1 from campanha where id = c.campanha_id and meta_pessoas is not null) then
      perform erro('meta_nao_existe', 'Esta meta não existe na campanha.');
    end if;
    update campanha set meta_pessoas = null, meta_ate = null where id = c.campanha_id;
    perform auditar(c.membro_id, c.campanha_id, null, 'meta_tirar', 'meta', p_meta::text, jsonb_build_object('alvo_tipo', 'campanha'));
  else
    update meta set removido_em = now()
     where id = p_meta and campanha_id = c.campanha_id and removido_em is null
    returning * into m;
    if m.id is null then
      perform erro('meta_nao_existe', 'Esta meta não existe na campanha.');
    end if;
    perform auditar(c.membro_id, c.campanha_id, null, 'meta_tirar', 'meta', p_meta::text,
                    jsonb_build_object('alvo_tipo', m.alvo_tipo, 'alvo_id', m.alvo_id, 'pessoas', m.pessoas));
  end if;
  return jsonb_build_object('meta', p_meta, 'removida', true);
end $function$
;
