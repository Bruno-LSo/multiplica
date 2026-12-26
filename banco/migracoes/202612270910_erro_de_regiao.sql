-- Multiplica 57: regiao_criar e regiao_mudar com nome, cor ou nível fora da regra devolvem erro tratado (erro_de_gravacao, na 56).

CREATE OR REPLACE FUNCTION multiplica.regiao_criar(p_acesso uuid, p_nome text, p_nivel integer, p_pai uuid DEFAULT NULL::uuid, p_cor text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
  restricao text;
  coluna text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if p_pai is not null and not exists (select 1 from regiao where id = p_pai and campanha_id = c.campanha_id
                                                              and nivel = p_nivel - 1) then
    perform erro('regiao_pai_invalida', 'A região de cima não existe ou não fica no nível anterior.');
  end if;
  begin
    insert into regiao (campanha_id, nome, nivel, pai, cor)
    values (c.campanha_id, btrim(p_nome), p_nivel, p_pai, lower(p_cor)) returning id into novo;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('regiao', restricao, coluna);
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_criar', 'regiao', novo::text, jsonb_build_object('nome', p_nome));
  return novo;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.regiao_mudar(p_acesso uuid, p_regiao uuid, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  restricao text;
  coluna text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if not exists (select 1 from regiao where id = p_regiao and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Esta região não é da campanha.');
  end if;
  begin
    update regiao set nome = coalesce(btrim(p_dados ->> 'nome'), nome), cor = coalesce(lower(p_dados ->> 'cor'), cor)
     where id = p_regiao;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('regiao', restricao, coluna);
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_mudar', 'regiao', p_regiao::text, p_dados);
end $function$;
