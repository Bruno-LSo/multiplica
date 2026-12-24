-- Volta da 39. Convite de candidatura vencido volta a ligar.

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
  insert into organizacao_campanha (organizacao_id, campanha_id) values (l.organizacao_id, c.campanha_id)
  on conflict (organizacao_id, campanha_id) do update set situacao = 'ativa', ate = null;
  perform auditar(c.membro_id, c.campanha_id, l.organizacao_id, 'organizacao_campanha_incluir', 'organizacao',
                  l.organizacao_id::text);
  return apresentacao(null, l.organizacao_id, c.campanha_id);
end $function$;
