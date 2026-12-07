CREATE OR REPLACE FUNCTION multiplica.conta_nome_mudar(p_nome_exibicao text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := conta_atual();
  antes text;
  depois text;
begin
  select nome_exibicao into antes from conta where id = u for update;
  depois := norm_nome_exibicao(p_nome_exibicao);
  if depois is distinct from antes then
    update conta set nome_exibicao = depois where id = u;
    perform auditar_conta(u, 'conta_nome_mudar', u, jsonb_build_object('antes', antes, 'depois', depois));
  end if;
  return conta_minha();
end $function$
;
