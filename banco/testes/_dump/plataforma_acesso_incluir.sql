CREATE OR REPLACE FUNCTION multiplica.plataforma_acesso_incluir(p_alvo uuid, p_nome text, p_email text, p_perfil uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  pf perfil;
  g record;
  novo uuid;
begin
  select * into pf from perfil where id = p_perfil and (organizacao_id = p_alvo or campanha_id = p_alvo);
  if pf.id is null then
    perform erro('perfil_de_outro_lugar', 'O perfil não é desta organização ou candidatura.');
  end if;
  select * into g from conta_garantir(p_nome, p_email, u, null, pf.campanha_id, pf.organizacao_id);
  begin
    insert into membro (usuario, campanha_id, organizacao_id, perfil_id)
    values (g.conta_id, pf.campanha_id, pf.organizacao_id, pf.id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Esta conta já tem acesso aqui. Para mudar, use equipe_mudar ou tire o acesso.');
  end;
  perform auditar_conta(u, 'plataforma_acesso_incluir', g.conta_id,
                        jsonb_build_object('acesso', novo, 'perfil', pf.id, 'conta_nova', g.senha is not null),
                        null, pf.campanha_id, pf.organizacao_id);
  return jsonb_strip_nulls(jsonb_build_object('acesso', novo, 'conta', g.conta_id, 'conta_nova', g.senha is not null,
                                              'senha_inicial', g.senha));
end $function$
;
