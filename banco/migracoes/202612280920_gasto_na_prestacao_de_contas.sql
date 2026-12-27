-- Multiplica 62: a marca "Lançado na prestação de contas" muda depois de incluir o gasto, com auditoria.
-- gasto_mudar aceita lancado_spce, também em gasto aprovado. Valor e tipo continuam presos depois da aprovação.

create or replace function multiplica.gasto_mudar(p_acesso uuid, p_gasto uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  g gasto;
  k text;
  v_valor numeric(12, 2);
  v_tipo text;
  v_spce boolean;
  pago numeric;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  select * into g from gasto where id = p_gasto and campanha_id = c.campanha_id for update;
  if g.id is null then
    perform erro('fora_do_escopo', 'Este gasto não é da campanha.');
  end if;
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados do gasto.');
  end if;
  -- A marca da prestação de contas muda também depois da aprovação. O valor e o tipo, não.
  if g.aprovado_por is not null and (d = '{}' or d - 'lancado_spce' <> '{}') then
    perform erro('gasto_ja_aprovado', 'Este gasto já foi aprovado. Só a marca da prestação de contas muda.');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('valor_combinado', 'tipo_gasto', 'lancado_spce') then
      perform erro('campo_nao_editavel', 'Só o valor combinado, o tipo e a marca da prestação de contas mudam.');
    end if;
  end loop;
  v_valor := g.valor_combinado;
  v_tipo := g.tipo_gasto;
  v_spce := g.lancado_spce;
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
  if d ? 'lancado_spce' then
    if jsonb_typeof(d -> 'lancado_spce') <> 'boolean' then
      perform erro('dados_invalidos', 'Diga se o gasto foi lançado na prestação de contas: sim ou não.');
    end if;
    v_spce := (d ->> 'lancado_spce')::boolean;
  end if;
  update gasto set valor_combinado = v_valor, tipo_gasto = v_tipo, lancado_spce = v_spce where id = g.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'gasto_mudar', 'gasto', g.id::text,
                  jsonb_build_object('antes', jsonb_build_object('valor_combinado', g.valor_combinado, 'tipo_gasto', g.tipo_gasto, 'lancado_spce', g.lancado_spce),
                                     'depois', jsonb_build_object('valor_combinado', v_valor, 'tipo_gasto', v_tipo, 'lancado_spce', v_spce)));
  return jsonb_build_object('gasto', g.id, 'valor_combinado', v_valor, 'tipo_gasto', v_tipo, 'lancado_spce', v_spce);
end $$;

CREATE OR REPLACE FUNCTION multiplica.gasto_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  perform exigir_destino(c, array['gastos']);
  return (
    with g as (
      select g.*, t.nome as tipo_nome,
             (select coalesce(sum(pg.valor), 0) from pagamento pg where pg.gasto_id = g.id) as pago
        from gasto g join tipo_gasto t on t.chave = g.tipo_gasto
       where g.campanha_id = c.campanha_id)
    select jsonb_build_object(
      'muda_spce', true, -- a tela só mostra o botão quando o banco aceita a mudança
      'gastos', coalesce(jsonb_agg(jsonb_build_object(
                  'id', g.id, 'tipo_gasto', g.tipo_gasto, 'tipo_nome', g.tipo_nome,
                  'pessoa_id', g.pessoa_id,
                  'valor_combinado', g.valor_combinado,
                  'pago', g.pago,
                  'saldo', g.valor_combinado - g.pago,
                  'contrato_arquivo', g.contrato_arquivo, 'lancado_spce', g.lancado_spce,
                  'registrado_por', g.registrado_por, 'aprovado_por', g.aprovado_por, 'aprovado_em', g.aprovado_em,
                  'criado_em', g.criado_em,
                  'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.id, 'data', pg.data, 'valor', pg.valor,
                                                                             'forma', pg.forma, 'comprovante_arquivo', pg.comprovante_arquivo)
                                                          order by pg.data, pg.criado_em), '[]')
                                   from pagamento pg where pg.gasto_id = g.id))
                  || case when c.ver_dados then jsonb_build_object('pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = g.pessoa_id))
                          else '{}' end
                order by g.criado_em desc, g.id), '[]'),
      'totais', jsonb_build_object(
                  'gastos', count(g.id),
                  'combinado', coalesce(sum(g.valor_combinado), 0),
                  'pago', coalesce(sum(g.pago), 0),
                  'saldo', coalesce(sum(g.valor_combinado - g.pago), 0),
                  'aprovados', count(g.id) filter (where g.aprovado_por is not null),
                  'combinado_aprovado', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is not null), 0),
                  'a_aprovar', count(g.id) filter (where g.aprovado_por is null),
                  'combinado_a_aprovar', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is null), 0)))
      from g);
end $function$;
