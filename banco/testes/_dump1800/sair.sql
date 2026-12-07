CREATE OR REPLACE FUNCTION multiplica.sair()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  th text := sessao_cabecalho();
  u uuid;
begin
  if th is not null then
    update sessao set encerrada_em = now() where token_hash = th and encerrada_em is null returning conta_id into u;
    if u is not null then
      perform auditar_conta(u, 'sair', u);
    end if;
  end if;
  return jsonb_build_object('ok', true);
end $function$
;
