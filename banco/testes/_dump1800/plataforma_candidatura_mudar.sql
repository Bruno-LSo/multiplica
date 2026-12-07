CREATE OR REPLACE FUNCTION multiplica.plataforma_candidatura_mudar(p_campanha uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  ca campanha;
begin
  begin
    update campanha set nome = coalesce(nullif(btrim(p_dados ->> 'nome'), ''), nome),
                        nome_urna = coalesce(nullif(btrim(p_dados ->> 'nome_urna'), ''), nome_urna),
                        situacao = coalesce(nullif(p_dados ->> 'situacao', ''), situacao)
     where id = p_campanha returning * into ca;
  exception when check_violation then
    perform erro('dados_invalidos', 'Confira o nome, o nome de urna e a situação: ativa, suspensa ou encerrada.');
  end;
  if ca.id is null then
    perform erro('campanha_nao_existe', 'Esta candidatura não existe.');
  end if;
  perform auditar_conta(u, 'plataforma_candidatura_mudar', null, coalesce(p_dados, '{}'), null, ca.id, null);
  return jsonb_build_object('campanha_id', ca.id, 'nome_urna', ca.nome_urna, 'situacao', ca.situacao);
end $function$
;
