CREATE OR REPLACE FUNCTION multiplica.link_reativar(p_acesso uuid, p_slug text)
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
  if l.validade is not null and l.validade < now() then
    perform erro('link_vencido', 'Este link venceu e não volta a valer. Crie um link novo.');
  end if;
  if l.dono_pessoa is not null and exists (select 1 from pessoa where id = l.dono_pessoa and removido_em is not null) then
    perform erro('link_de_pessoa_removida', 'A pessoa dona deste link saiu da rede. O link não volta a valer.');
  end if;
  if l.ativo then
    return;
  end if;
  update link set ativo = true where slug = l.slug;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_reativar', 'link', l.slug);
end $function$
;
