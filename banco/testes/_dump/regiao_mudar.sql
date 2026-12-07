CREATE OR REPLACE FUNCTION multiplica.regiao_mudar(p_acesso uuid, p_regiao uuid, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if not exists (select 1 from regiao where id = p_regiao and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Esta região não é da campanha.');
  end if;
  update regiao set nome = coalesce(btrim(p_dados ->> 'nome'), nome), cor = coalesce(lower(p_dados ->> 'cor'), cor)
   where id = p_regiao;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_mudar', 'regiao', p_regiao::text, p_dados);
end $function$
;
