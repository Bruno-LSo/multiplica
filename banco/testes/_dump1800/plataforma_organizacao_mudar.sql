CREATE OR REPLACE FUNCTION multiplica.plataforma_organizacao_mudar(p_organizacao uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  o organizacao;
begin
  begin
    update organizacao set nome = coalesce(nullif(btrim(p_dados ->> 'nome'), ''), nome),
                           ativo = coalesce((p_dados ->> 'ativo')::boolean, ativo)
     where id = p_organizacao returning * into o;
  exception when check_violation or invalid_text_representation then
    perform erro('dados_invalidos', 'Confira o nome (de 3 a 80 caracteres) e a situação.');
  end;
  if o.id is null then
    perform erro('organizacao_nao_existe', 'Esta organização não existe.');
  end if;
  perform auditar_conta(u, 'plataforma_organizacao_mudar', null, coalesce(p_dados, '{}'), null, null, o.id);
  return jsonb_build_object('organizacao_id', o.id, 'nome', o.nome, 'ativo', o.ativo);
end $function$
;
