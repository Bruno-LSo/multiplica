CREATE OR REPLACE FUNCTION multiplica.gasto_mudar(p_acesso uuid, p_gasto uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  g gasto;
  k text;
  v_valor numeric(12, 2);
  v_tipo text;
  pago numeric;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  select * into g from gasto where id = p_gasto and campanha_id = c.campanha_id for update;
  if g.id is null then
    perform erro('fora_do_escopo', 'Este gasto não é da campanha.');
  end if;
  if g.aprovado_por is not null then
    perform erro('gasto_ja_aprovado', 'Este gasto já foi aprovado e não muda mais.');
  end if;
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados do gasto.');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('valor_combinado', 'tipo_gasto') then
      perform erro('campo_nao_editavel', 'Só o valor combinado e o tipo mudam antes da aprovação.');
    end if;
  end loop;
  v_valor := g.valor_combinado;
  v_tipo := g.tipo_gasto;
  if d ? 'valor_combinado' then
    begin
      v_valor := (d ->> 'valor_combinado')::numeric(12, 2);
    exception when invalid_text_representation or numeric_value_out_of_range then
      v_valor := null;
    end;
    if v_valor is null or v_valor < 0 then
      perform erro('valor_invalido', 'Informe o valor combinado em reais, 0 ou mais.');
    end if;
    select coalesce(sum(valor), 0) into pago from pagamento where gasto_id = g.id;
    if v_valor < pago then
      perform erro('combinado_abaixo_do_pago',
                   format('O valor combinado não fica abaixo do que já foi pago: R$ %s.', to_char(pago, 'FM999G999G990D00')));
    end if;
  end if;
  if d ? 'tipo_gasto' then
    v_tipo := d ->> 'tipo_gasto';
    if not exists (select 1 from tipo_gasto where chave = v_tipo) then
      perform erro('tipo_gasto_invalido', 'Escolha o tipo de gasto na lista.');
    end if;
  end if;
  update gasto set valor_combinado = v_valor, tipo_gasto = v_tipo where id = g.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'gasto_mudar', 'gasto', g.id::text,
                  jsonb_build_object('antes', jsonb_build_object('valor_combinado', g.valor_combinado, 'tipo_gasto', g.tipo_gasto),
                                     'depois', jsonb_build_object('valor_combinado', v_valor, 'tipo_gasto', v_tipo)));
  return jsonb_build_object('gasto', g.id, 'valor_combinado', v_valor, 'tipo_gasto', v_tipo);
end $function$
;
