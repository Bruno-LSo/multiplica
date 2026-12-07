CREATE OR REPLACE FUNCTION multiplica.regiao_criar(p_acesso uuid, p_nome text, p_nivel integer, p_pai uuid DEFAULT NULL::uuid, p_cor text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if p_pai is not null and not exists (select 1 from regiao where id = p_pai and campanha_id = c.campanha_id
                                                              and nivel = p_nivel - 1) then
    perform erro('regiao_pai_invalida', 'A região de cima não existe ou não fica no nível anterior.');
  end if;
  insert into regiao (campanha_id, nome, nivel, pai, cor)
  values (c.campanha_id, btrim(p_nome), p_nivel, p_pai, lower(p_cor)) returning id into novo;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_criar', 'regiao', novo::text, jsonb_build_object('nome', p_nome));
  return novo;
end $function$
;
