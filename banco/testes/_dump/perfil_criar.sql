CREATE OR REPLACE FUNCTION multiplica.perfil_criar(p_acesso uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
begin
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if c.organizacao_id is not null then
    insert into perfil (organizacao_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro)
    values (c.organizacao_id, btrim(p_dados ->> 'nome'), 'personalizado',
            coalesce(array(select jsonb_array_elements_text(p_dados -> 'destinos')), '{}'),
            coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, false), coalesce((p_dados ->> 'editar')::boolean, false),
            coalesce((p_dados ->> 'financeiro')::boolean, false))
    returning id into novo;
  else
    insert into perfil (campanha_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, so_propria_rede, preso_a_regiao)
    values (c.campanha_id, btrim(p_dados ->> 'nome'), 'personalizado',
            coalesce(array(select jsonb_array_elements_text(p_dados -> 'destinos')), '{}'),
            coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, false), coalesce((p_dados ->> 'editar')::boolean, false),
            coalesce((p_dados ->> 'financeiro')::boolean, false), coalesce((p_dados ->> 'so_propria_rede')::boolean, false),
            coalesce((p_dados ->> 'preso_a_regiao')::boolean, false))
    returning id into novo;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_criar', 'perfil', novo::text, p_dados);
  return novo;
end $function$
;
