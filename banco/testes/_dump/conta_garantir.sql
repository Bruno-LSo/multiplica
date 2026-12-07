CREATE OR REPLACE FUNCTION multiplica.conta_garantir(p_nome text, p_email text, p_por uuid, p_membro uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid, p_organizacao uuid DEFAULT NULL::uuid, OUT conta_id uuid, OUT senha text)
 RETURNS record
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  e text := norm_email(p_email);
begin
  if e is null then
    perform erro('email_obrigatorio', 'Informe o e-mail da pessoa.');
  end if;
  select c.id into conta_id from conta c where c.email = e;
  if conta_id is not null then
    senha := null;
    return;
  end if;
  senha := senha_inicial();
  insert into conta (email, nome, senha_hash, trocar_senha, criada_por)
  values (e, norm_nome(p_nome), extensions.crypt(senha, extensions.gen_salt('bf', 10)), true, p_por)
  returning id into conta_id;
  perform auditar_conta(p_por, 'senha_nova', conta_id, jsonb_build_object('conta_nova', true), p_membro, p_campanha,
                        p_organizacao);
end $function$
;
