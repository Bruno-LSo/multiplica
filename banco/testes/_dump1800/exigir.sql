CREATE OR REPLACE FUNCTION multiplica.exigir(c multiplica.contexto, p_o_que text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if p_o_que = 'campanha' and c.campanha_id is null then
    perform erro('sem_permissao', 'Esta área é da campanha.');
  elsif p_o_que = 'organizacao' and c.organizacao_id is null then
    perform erro('sem_permissao', 'Esta área é da organização.');
  elsif p_o_que = 'acesso_total' and c.perfil_tipo <> 'acesso_total' then
    perform erro('sem_permissao', 'Só o perfil Acesso total faz isso.');
  elsif p_o_que = 'editar' and not c.editar then
    perform erro('sem_permissao', 'Seu perfil não altera dados.');
  elsif p_o_que = 'financeiro' and not c.financeiro then
    perform erro('sem_permissao', 'Seu perfil não vê gastos.');
  elsif p_o_que = 'dados' and not c.ver_dados then
    perform erro('sem_permissao', 'Seu perfil não vê dados pessoais.');
  end if;
end $function$
;
