CREATE OR REPLACE FUNCTION multiplica.pagamento_incluir(p_acesso uuid, p_gasto uuid, p_dados jsonb)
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
  perform exigir(c, 'financeiro');
  if not exists (select 1 from gasto where id = p_gasto and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Este gasto não é da campanha.');
  end if;
  if coalesce(p_dados ->> 'forma', '') not in ('pix', 'transferencia', 'boleto', 'cheque', 'especie') then
    perform erro('forma_invalida', 'Escolha a forma de pagamento na lista.');
  end if;
  insert into pagamento (gasto_id, data, valor, forma, comprovante_arquivo, registrado_por)
  values (p_gasto, coalesce((p_dados ->> 'data')::date, dia_br(now())), (p_dados ->> 'valor')::numeric, p_dados ->> 'forma',
          nullif(btrim(p_dados ->> 'comprovante_arquivo'), ''), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, c.campanha_id, null, 'pagamento_incluir', 'gasto', p_gasto::text, p_dados);
  return novo;
end $function$
;
