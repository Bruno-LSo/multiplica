CREATE OR REPLACE FUNCTION multiplica.link_ativo(p_slug text)
 RETURNS multiplica.link
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  l link;
  sit text;
begin
  select * into l from link where slug = lower(btrim(coalesce(p_slug, '')));
  if l.slug is null then
    perform erro('slug_nao_existe', 'Este convite não existe. Confira o endereço.');
  end if;
  if not l.ativo then
    perform erro('link_inativo', 'Este convite foi desativado. Peça um novo a quem chamou você.');
  end if;
  if l.validade is not null and l.validade < now() then
    perform erro('link_vencido', 'Este convite venceu. Peça um novo a quem chamou você.');
  end if;
  if l.campanha_id is not null then
    select situacao into sit from campanha where id = l.campanha_id;
    if sit <> 'ativa' then
      perform erro('campanha_inativa', 'Esta candidatura não recebe cadastros agora.');
    end if;
  elsif not exists (select 1 from organizacao where id = l.organizacao_id and ativo) then
    perform erro('link_inativo', 'Este convite foi desativado.');
  end if;
  return l;
end $function$
;
