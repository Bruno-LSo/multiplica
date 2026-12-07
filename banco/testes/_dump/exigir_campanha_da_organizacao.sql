CREATE OR REPLACE FUNCTION multiplica.exigir_campanha_da_organizacao(c multiplica.contexto, p_campanha uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if p_campanha is null or not exists (
    select 1 from organizacao_campanha where organizacao_id = c.organizacao_id and campanha_id = p_campanha
       and situacao = 'ativa') then
    perform erro('fora_do_escopo', 'Esta candidatura não está na sua organização.');
  end if;
end $function$
;
