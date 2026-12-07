-- Multiplica 24: gastos com saldo e totais, gasto_mudar, planilhas da onda D e histórico da plataforma (D16).
-- 1. gasto_listar devolve {gastos, totais}: cada gasto com combinado, pago, saldo e pagamentos; os totais saem das
--    mesmas linhas, numa consulta só. Mudou a saída: antes era a lista de gastos.
-- 2. gasto_mudar corrige o valor combinado e o tipo antes da aprovação, com histórico.
-- 3. planilha ganha liderancas, equipe e historico, e aceita os filtros novos de pessoas_listar.
-- 4. plataforma_historico: onde a conta da plataforma não é membro, a linha sai sem detalhe e sem alvo_id.

-- ---------- gastos ----------
create or replace function multiplica.gasto_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  return (
    with g as (
      select g.*, t.nome as tipo_nome,
             (select coalesce(sum(pg.valor), 0) from pagamento pg where pg.gasto_id = g.id) as pago
        from gasto g join tipo_gasto t on t.chave = g.tipo_gasto
       where g.campanha_id = c.campanha_id)
    select jsonb_build_object(
      'gastos', coalesce(jsonb_agg(jsonb_build_object(
                  'id', g.id, 'tipo_gasto', g.tipo_gasto, 'tipo_nome', g.tipo_nome,
                  'pessoa_id', g.pessoa_id, 'pessoa', (select nome from pessoa where id = g.pessoa_id),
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
end $$;

-- Corrige o valor combinado e o tipo antes da aprovação. dados: valor_combinado, tipo_gasto.
-- O combinado nunca fica abaixo do que já foi pago.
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
end $$;

-- ---------- planilha ----------
-- Linhas para o CSV, com as mesmas contas e o mesmo escopo das telas.
-- Campanha: pessoas, liderancas, numeros, links, gastos, equipe, historico.
-- Organização: numeros, pessoas e liderancas (com campanha no filtro), links, equipe, historico.
-- O filtro de historico é o de historico_listar (acao, alvo_tipo, desde, ate); o das outras, o de pessoas_listar.
create or replace function multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb;
  linhas jsonb;
  camp uuid;
  h jsonb;
  pg integer := 1;
begin
  if p_qual = 'historico' then
    f := coalesce(p_filtro, '{}');
    if jsonb_typeof(f) <> 'object' then
      perform erro('filtro_invalido', 'Filtro inválido.');
    end if;
    linhas := '[]';
    loop
      h := historico_listar(p_acesso, f, pg);
      linhas := linhas || (h -> 'linhas');
      exit when jsonb_array_length(h -> 'linhas') < 50 or pg >= 400;
      pg := pg + 1;
    end loop;
  elsif p_qual = 'equipe' then
    f := '{}';
    linhas := equipe_listar(p_acesso);
  elsif p_qual = 'links' then
    f := '{}';
    linhas := link_listar(p_acesso);
  elsif c.organizacao_id is not null then
    f := filtro_validar(p_filtro);
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    elsif p_qual in ('pessoas', 'liderancas') then
      camp := (f ->> 'campanha')::uuid;
      perform exigir_campanha_da_organizacao(c, camp);
      perform exigir(c, 'dados');
      if p_qual = 'liderancas' then
        f := f || '{"chave": "liderancas"}';
      end if;
      select coalesce(jsonb_agg(pessoa_json(y, true) || case when p_qual = 'liderancas' then
                                  jsonb_build_object('rede', metrica_valor(camp, y.caminho, null, y.id, 'rede_total')) else '{}' end
                                order by y.entrada_em desc), '[]')
        into linhas
        from pessoas_filtradas(camp, null, null, null, f - 'campanha') y;
    else
      perform erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe ou histórico.');
    end if;
  else
    f := filtro_validar(p_filtro);
    case p_qual
      when 'pessoas' then
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados) order by y.entrada_em desc), '[]') into linhas
          from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f - 'campanha') y;
      when 'liderancas' then
        f := f || '{"chave": "liderancas"}';
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados)
                                  || jsonb_build_object('rede', metrica_valor(c.campanha_id, y.caminho, ctx_regiao(c), y.id, 'rede_total'))
                                  order by y.entrada_em desc), '[]') into linhas
          from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f - 'campanha') y;
      when 'numeros' then
        linhas := numeros(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id,
                          case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end);
        if c.perfil_tipo <> 'acesso_total' then
          linhas := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(linhas) x
                      where x ->> 'chave' <> 'pedidos_abertos');
        end if;
      when 'gastos' then
        linhas := gasto_listar(p_acesso) -> 'gastos';
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, gastos, equipe ou histórico.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $$;

-- ---------- plataforma_historico ----------
-- Histórico de tudo. Filtro: acao, alvo_tipo, campanha, organizacao, conta, desde, ate. 50 por página.
-- Decisão D16: a linha sai completa onde a conta da plataforma é membro ativo da campanha da linha, da organização
-- da linha ou (com perfil que não é "só números") de organização ligada à campanha da linha, e nas linhas sem
-- campanha e sem organização. Nas outras: quando, quem, campanha_id, organizacao_id, acao e alvo_tipo, sem alvo_id
-- e sem detalhe. "completo" diz qual das duas.
create or replace function multiplica.plataforma_historico(p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid;
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  u := exigir_plataforma();
  begin
    perform (f ->> 'campanha')::uuid, (f ->> 'organizacao')::uuid, (f ->> 'conta')::uuid, (f ->> 'desde')::date, (f ->> 'ate')::date;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end;
  return (
    with h as (
      select a.* from auditoria a
       where (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'campanha' is null or a.campanha_id = (f ->> 'campanha')::uuid)
         and (f ->> 'organizacao' is null or a.organizacao_id = (f ->> 'organizacao')::uuid)
         and (f ->> 'conta' is null or a.conta_id = (f ->> 'conta')::uuid)
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(
                   jsonb_build_object(
                     'quando', x.quando,
                     'quem', coalesce((select co.email from conta co where co.id = x.conta_id),
                                      (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'campanha_id', x.campanha_id, 'organizacao_id', x.organizacao_id,
                     'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'completo', x.completo)
                   || case when x.completo then jsonb_build_object('alvo_id', x.alvo_id, 'detalhe', x.detalhe) else '{}'::jsonb end
                   order by x.quando desc, x.id desc), '[]')
                   from (select y.*,
                                (y.campanha_id is null and y.organizacao_id is null)
                                or exists (select 1 from membro m join perfil pf on pf.id = m.perfil_id
                                            where m.usuario = u and m.ativo
                                              and (m.campanha_id = y.campanha_id
                                                   or m.organizacao_id = y.organizacao_id
                                                   or (pf.tipo <> 'organizacao' and m.organizacao_id in (
                                                         select oc.organizacao_id from organizacao_campanha oc
                                                          where oc.campanha_id = y.campanha_id and oc.situacao = 'ativa')))) as completo
                           from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) y) x)));
end $$;

revoke execute on function multiplica.gasto_mudar(uuid, uuid, jsonb) from public;
