CREATE OR REPLACE FUNCTION multiplica.equipe_incluir(p_acesso uuid, p_nome text, p_email text, p_perfil uuid, p_regiao uuid DEFAULT NULL::uuid, p_pessoa uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  g record;
  novo uuid;
begin
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into g from conta_garantir(p_nome, p_email, c.conta_id, c.membro_id, c.campanha_id, c.organizacao_id);
  begin
    insert into membro (usuario, campanha_id, organizacao_id, perfil_id, regiao_id, pessoa_id, criado_por)
    values (g.conta_id, c.campanha_id, c.organizacao_id, p_perfil, p_regiao, p_pessoa, c.membro_id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Esta conta já está na equipe.');
  end;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'equipe_incluir', 'membro', novo::text,
                  jsonb_build_object('perfil', p_perfil, 'conta', g.conta_id, 'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('acesso', novo, 'conta', g.conta_id, 'conta_nova', g.senha is not null,
                                              'senha_inicial', g.senha));
end $function$
;
