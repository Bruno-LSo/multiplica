CREATE OR REPLACE FUNCTION multiplica.regiao_municipio_tirar(p_acesso uuid, p_regiao uuid, p_municipios text[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  n integer;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if not exists (select 1 from regiao where id = p_regiao and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Esta região não é da campanha.');
  end if;
  delete from regiao_municipio where regiao_id = p_regiao and municipio_cod = any (p_municipios);
  get diagnostics n = row_count;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_municipio_tirar', 'regiao', p_regiao::text,
                  jsonb_build_object('municipios', to_jsonb(p_municipios)));
  return n;
end $function$
;
