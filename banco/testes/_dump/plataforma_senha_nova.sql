CREATE OR REPLACE FUNCTION multiplica.plataforma_senha_nova(p_conta uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  s text;
begin
  if not exists (select 1 from conta where id = p_conta) then
    perform erro('conta_nao_existe', 'Esta conta não existe.');
  end if;
  if p_conta = u then
    perform erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
  end if;
  s := senha_nova_gravar(p_conta, u);
  return jsonb_build_object('conta', p_conta, 'senha_inicial', s);
end $function$
;
