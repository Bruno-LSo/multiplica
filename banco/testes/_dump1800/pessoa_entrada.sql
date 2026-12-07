CREATE OR REPLACE FUNCTION multiplica.pessoa_entrada()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  pai pessoa;
begin
  if new.indicado_por is null then
    new.caminho := text2ltree(new.seq::text);
    new.nivel := 0;
    new.fonte_inicial := new.id;
  else
    select * into pai from pessoa where id = new.indicado_por;
    if not found or pai.campanha_id <> new.campanha_id or pai.removido_em is not null then
      perform erro('indicador_invalido', 'Quem indicou não está nesta rede.');
    end if;
    new.caminho := pai.caminho || text2ltree(new.seq::text);
    new.nivel := pai.nivel + 1;
    new.fonte_inicial := case when pai.nivel = 0 and pai.papel = 'candidato' then new.id else pai.fonte_inicial end;
  end if;
  return new;
end $function$
;
