CREATE OR REPLACE FUNCTION multiplica.senha_trocar(p_atual text, p_nova text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := conta_atual(true);
  co conta;
  n integer;
begin
  select * into co from conta where id = u for update;
  if co.senha_hash is distinct from extensions.crypt(coalesce(p_atual, ''), co.senha_hash) then
    perform erro('senha_atual_errada', 'A senha atual não confere.');
  end if;
  perform senha_validar(p_nova, co.email);
  if p_nova = p_atual then
    perform erro('senha_repetida', 'A senha nova tem de ser diferente da atual.');
  end if;
  update conta set senha_hash = extensions.crypt(p_nova, extensions.gen_salt('bf', 10)), trocar_senha = false where id = u;
  update sessao set encerrada_em = now()
   where conta_id = u and encerrada_em is null and token_hash <> sessao_cabecalho();
  get diagnostics n = row_count;
  perform auditar_conta(u, 'senha_troca', u, jsonb_build_object('sessoes_encerradas', n));
  return jsonb_build_object('ok', true, 'sessoes_encerradas', n);
end $function$
;
