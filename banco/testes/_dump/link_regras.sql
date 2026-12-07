CREATE OR REPLACE FUNCTION multiplica.link_regras()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if new.dono_pessoa is not null and not exists (
    select 1 from pessoa where id = new.dono_pessoa and campanha_id = new.campanha_id) then
    perform erro('dono_de_outra_campanha', 'O dono do link não está nesta campanha.');
  end if;
  if new.perfil_id is not null and not exists (
    select 1 from perfil where id = new.perfil_id and campanha_id = new.campanha_id) then
    perform erro('perfil_de_outro_lugar', 'O perfil não é desta campanha.');
  end if;
  if new.campanha_id is not null and new.organizacao_id is not null and not exists (
    select 1 from organizacao_campanha where organizacao_id = new.organizacao_id and campanha_id = new.campanha_id) then
    perform erro('organizacao_sem_vinculo', 'A campanha não está ligada a esta organização.');
  end if;
  return new;
end $function$
;
