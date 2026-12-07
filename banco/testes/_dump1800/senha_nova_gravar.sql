CREATE OR REPLACE FUNCTION multiplica.senha_nova_gravar(p_conta uuid, p_por uuid, p_membro uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid, p_organizacao uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  s text := senha_inicial();
begin
  update conta set senha_hash = extensions.crypt(s, extensions.gen_salt('bf', 10)), trocar_senha = true,
                   falhas = 0, bloqueada_ate = null
   where id = p_conta;
  update sessao set encerrada_em = now() where conta_id = p_conta and encerrada_em is null;
  perform auditar_conta(p_por, 'senha_nova', p_conta, '{}', p_membro, p_campanha, p_organizacao);
  return s;
end $function$
;
