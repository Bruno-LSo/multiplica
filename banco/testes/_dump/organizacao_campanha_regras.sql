CREATE OR REPLACE FUNCTION multiplica.organizacao_campanha_regras()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  o organizacao;
  c campanha;
begin
  select * into o from organizacao where id = new.organizacao_id;
  select * into c from campanha where id = new.campanha_id;
  if o.tipo = 'partido' then
    if c.partido_sigla is distinct from o.partido_sigla then
      perform erro('partido_diferente', 'O Partido só reúne candidaturas do próprio partido.');
    end if;
    if new.situacao = 'ativa' and exists (
      select 1 from organizacao_campanha oc join organizacao x on x.id = oc.organizacao_id
       where oc.campanha_id = new.campanha_id and oc.situacao = 'ativa' and x.tipo = 'partido'
         and oc.organizacao_id <> new.organizacao_id) then
      perform erro('campanha_ja_tem_partido', 'Esta candidatura já está sob um Partido.');
    end if;
  end if;
  return new;
end $function$
;
