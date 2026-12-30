-- Volta da 83. Ninguém mais muda o final do link. O final atual fica. Cada final antigo vira um link comum da mesma
-- candidatura ou organização: o convite já enviado continua a abrir.

drop function multiplica.link_final_mudar(uuid, text);

alter table multiplica.link drop constraint link_antigo_so_aponta;
update multiplica.link a
   set tipo = l.tipo, campanha_id = l.campanha_id, organizacao_id = l.organizacao_id, rotulo = 'Link anterior', atual = null
  from multiplica.link l where a.tipo = 'antigo' and l.slug = a.atual;
alter table multiplica.link
  drop constraint link_tipo_check,
  drop constraint link_campanha_obrigatoria,
  add constraint link_tipo_check check (tipo in ('pessoal', 'nomeado', 'equipe', 'candidatura', 'repetido')),
  add constraint link_campanha_obrigatoria check (tipo = 'candidatura' or campanha_id is not null);
alter table multiplica.link drop column atual;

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
end $function$;

CREATE OR REPLACE FUNCTION multiplica.organizacao_campanha_incluir(p_acesso uuid, p_slug_organizacao text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into l from link where slug = lower(btrim(p_slug_organizacao)) and tipo = 'candidatura' and ativo;
  if l.slug is null then
    perform erro('slug_nao_existe', 'Este convite de organização não existe ou foi desativado.');
  end if;
  -- Convite vencido ou de organização desativada não liga, como nos outros convites.
  perform link_ativo(l.slug);
  if exists (select 1 from organizacao_campanha oc
              where oc.organizacao_id = l.organizacao_id and oc.campanha_id = c.campanha_id and oc.situacao = 'ativa') then
    return apresentacao(null, l.organizacao_id, c.campanha_id);
  end if;
  insert into organizacao_campanha (organizacao_id, campanha_id) values (l.organizacao_id, c.campanha_id)
  on conflict (organizacao_id, campanha_id) do update set situacao = 'ativa', ate = null;
  perform auditar(c.membro_id, c.campanha_id, l.organizacao_id, 'organizacao_campanha_incluir', 'organizacao',
                  l.organizacao_id::text);
  return apresentacao(null, l.organizacao_id, c.campanha_id);
end $function$;

notify pgrst, 'reload schema';
