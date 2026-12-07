CREATE OR REPLACE FUNCTION multiplica.conta_nome_exibicao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  new.nome_exibicao := norm_nome_exibicao(new.nome_exibicao);
  return new;
end $function$
;
