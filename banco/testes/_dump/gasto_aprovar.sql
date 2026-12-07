CREATE OR REPLACE FUNCTION multiplica.gasto_aprovar(p_acesso uuid, p_gasto uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  g gasto;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  select * into g from gasto where id = p_gasto and campanha_id = c.campanha_id for update;
  if g.id is null then
    perform erro('fora_do_escopo', 'Este gasto não é da campanha.');
  end if;
  if g.registrado_por = c.membro_id then
    perform erro('quem_registra_nao_aprova', 'Quem registrou o gasto não aprova. Peça a outra pessoa da equipe.');
  end if;
  if g.aprovado_por is not null then
    perform erro('gasto_ja_aprovado', 'Este gasto já foi aprovado.');
  end if;
  update gasto set aprovado_por = c.membro_id, aprovado_em = now() where id = p_gasto;
  perform auditar(c.membro_id, c.campanha_id, null, 'gasto_aprovar', 'gasto', p_gasto::text);
end $function$
;
