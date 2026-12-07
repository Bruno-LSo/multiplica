CREATE OR REPLACE FUNCTION multiplica.pessoa_rede_fixa()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  if new.campanha_id <> old.campanha_id then
    perform erro('campanha_fixa', 'A pessoa não muda de campanha.');
  end if;
  if (new.indicado_por is distinct from old.indicado_por or new.caminho <> old.caminho
      or new.nivel <> old.nivel or new.fonte_inicial is distinct from old.fonte_inicial)
     and coalesce(current_setting('multiplica.mover', true), '') <> 'sim' then
    perform erro('indicador_fixo', 'O primeiro indicador vale. A troca é feita só pela coordenação.');
  end if;
  return new;
end $function$
;
