CREATE OR REPLACE FUNCTION multiplica.link_desativar(p_acesso uuid, p_slug text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null
     or (c.campanha_id is not null and (l.campanha_id is distinct from c.campanha_id
         or (c.perfil_tipo <> 'acesso_total' and l.dono_pessoa is distinct from c.pessoa_id)))
     or (c.organizacao_id is not null and (l.organizacao_id is distinct from c.organizacao_id or c.perfil_tipo <> 'acesso_total')) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  update link set ativo = false where slug = l.slug;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_desativar', 'link', l.slug);
end $function$
;
