CREATE OR REPLACE FUNCTION multiplica.pessoa_mudou()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if old.removido_em is null then
    perform resumo_somar(old.campanha_id, dia_br(old.entrada_em), old.municipio_cod, -1,
                         -((old.situacao = 'confirmado')::int));
  end if;
  if new.removido_em is null then
    perform resumo_somar(new.campanha_id, dia_br(new.entrada_em), new.municipio_cod, 1,
                         (new.situacao = 'confirmado')::int);
  end if;
  return null;
end $function$
;
