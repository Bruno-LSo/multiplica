-- Multiplica 39: o convite de candidatura liga a candidatura à organização.
-- A ligação é organizacao_campanha_incluir, com o acesso da candidatura e o endereço do convite. Faltava:
-- 1. conferir o prazo do convite e se a organização está ativa: convite vencido ainda ligava;
-- 2. repetir sem efeito: com a candidatura já ligada, a resposta é a mesma e o Histórico não ganha outra linha.

create or replace function multiplica.organizacao_campanha_incluir(p_acesso uuid, p_slug_organizacao text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
end $$;
