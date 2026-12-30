-- Migração 83 (onda B17), de acréscimo. Quem administra a candidatura, a Frente ou o Partido muda o final do link.
-- O final antigo fica em link, com o tipo antigo e o final atual ao lado, e continua a abrir o mesmo convite (link_ativo).
-- A chave de link é uma só: o final antigo não serve a mais ninguém, nem com 2 pedidos ao mesmo tempo. Sem candidatura e
-- sem organização na linha, ele não entra em lista, número nem planilha. Visitas e cadastros seguem no final atual.
-- Quem muda pode voltar a um final que já foi seu.

alter table multiplica.link add column atual text references multiplica.link (slug) on update cascade;
create index link_atual_idx on multiplica.link (atual) where atual is not null;
alter table multiplica.link
  drop constraint link_tipo_check,
  drop constraint link_campanha_obrigatoria,
  add constraint link_tipo_check check (tipo in ('pessoal', 'nomeado', 'equipe', 'candidatura', 'repetido', 'antigo')),
  add constraint link_campanha_obrigatoria check (tipo in ('candidatura', 'antigo') or campanha_id is not null),
  add constraint link_antigo_so_aponta check (case when tipo = 'antigo' then atual is not null and num_nonnulls(campanha_id, organizacao_id, dono_pessoa, perfil_id) = 0
                                                   else atual is null end);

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
  if l.tipo = 'antigo' then
    select * into l from link where slug = l.atual;
  end if;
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
  v_slug text := lower(btrim(p_slug_organizacao));
  l link;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into l from link where slug = coalesce((select a.atual from link a where a.slug = v_slug and a.tipo = 'antigo'), v_slug)
    and tipo = 'candidatura' and ativo;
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

create function multiplica.link_final_mudar(p_acesso uuid, p_final text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  v_novo text;
  v_antes text;
  x link;
begin
  perform exigir_area(c, case when c.organizacao_id is null then 'ajustes' else 'convites' end, true);
  if c.organizacao_id is null then
    select slug into v_antes from campanha where id = c.campanha_id for update;
  else
    select slug into v_antes from organizacao where id = c.organizacao_id for update;
  end if;
  v_novo := norm_slug(p_final);
  if v_novo = v_antes then
    return jsonb_build_object('slug', v_novo);
  end if;
  select * into x from link where slug = v_novo for update;
  if x.slug is not null and (x.tipo <> 'antigo' or x.atual <> v_antes) then
    perform erro('slug_ja_usado', 'Este final do link já é ou já foi de outro convite. Escolha outro.');
  end if;
  begin
    delete from link where slug = v_novo;
    update link set slug = v_novo where slug = v_antes;
    insert into link (slug, tipo, atual) values (v_antes, 'antigo', v_novo);
    update campanha set slug = v_novo where id = c.campanha_id and c.organizacao_id is null;
    update organizacao set slug = v_novo where id = c.organizacao_id;
  exception when unique_violation then
    perform erro('slug_ja_usado', 'Este final do link já é ou já foi de outro convite. Escolha outro.');
  end;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_final_mudar', 'link', v_novo,
                  jsonb_build_object('antes', v_antes, 'depois', v_novo));
  return jsonb_build_object('slug', v_novo, 'antes', v_antes);
end $$;
revoke execute on function multiplica.link_final_mudar(uuid, text) from public;
grant execute on function multiplica.link_final_mudar(uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
