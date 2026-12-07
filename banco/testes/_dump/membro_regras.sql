CREATE OR REPLACE FUNCTION multiplica.membro_regras()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  pf perfil;
begin
  select * into pf from perfil where id = new.perfil_id;
  if pf.campanha_id is distinct from new.campanha_id or pf.organizacao_id is distinct from new.organizacao_id then
    perform erro('perfil_de_outro_lugar', 'O perfil não é desta campanha ou organização.');
  end if;
  if new.pessoa_id is not null and not exists (
    select 1 from pessoa where id = new.pessoa_id and campanha_id = new.campanha_id and removido_em is null) then
    perform erro('pessoa_de_outra_campanha', 'A pessoa não está nesta campanha.');
  end if;
  if pf.so_propria_rede and new.pessoa_id is null then
    perform erro('perfil_pede_pessoa', 'Este perfil vê só a própria rede: escolha a pessoa na rede.');
  end if;
  if new.regiao_id is not null and not exists (
    select 1 from regiao where id = new.regiao_id and campanha_id = new.campanha_id) then
    perform erro('regiao_de_outra_campanha', 'A região não é desta campanha.');
  end if;
  if pf.preso_a_regiao and new.regiao_id is null then
    perform erro('perfil_pede_regiao', 'Este perfil vê só uma região: escolha a região.');
  end if;
  return new;
end $function$
;
