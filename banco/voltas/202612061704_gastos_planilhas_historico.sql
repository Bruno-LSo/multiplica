-- Volta da 24. Tira gasto_mudar e devolve gasto_listar (migração 12), planilha (16) e plataforma_historico (17).

drop function if exists multiplica.gasto_mudar(uuid, uuid, jsonb);

create or replace function multiplica.gasto_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', g.id, 'tipo_gasto', g.tipo_gasto, 'tipo_nome', t.nome,
             'pessoa_id', g.pessoa_id, 'pessoa', (select nome from pessoa where id = g.pessoa_id),
             'valor_combinado', g.valor_combinado,
             'pago', (select coalesce(sum(valor), 0) from pagamento where gasto_id = g.id),
             'contrato_arquivo', g.contrato_arquivo, 'lancado_spce', g.lancado_spce,
             'registrado_por', g.registrado_por, 'aprovado_por', g.aprovado_por, 'aprovado_em', g.aprovado_em,
             'criado_em', g.criado_em,
             'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.id, 'data', pg.data, 'valor', pg.valor,
                                                                        'forma', pg.forma, 'comprovante_arquivo', pg.comprovante_arquivo)
                                                     order by pg.data), '[]')
                              from pagamento pg where pg.gasto_id = g.id))
           order by g.criado_em desc)
      from gasto g join tipo_gasto t on t.chave = g.tipo_gasto
     where g.campanha_id = c.campanha_id), '[]'::jsonb);
end $$;

create or replace function multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_validar(p_filtro);
  linhas jsonb;
  camp uuid;
begin
  if c.organizacao_id is not null then
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    elsif p_qual = 'pessoas' then
      camp := (f ->> 'campanha')::uuid;
      perform exigir_campanha_da_organizacao(c, camp);
      perform exigir(c, 'dados');
      select coalesce(jsonb_agg(pessoa_json(y, true) order by y.entrada_em desc), '[]')
        into linhas
        from pessoas_filtradas(camp, null, null, null, f - 'campanha') y;
    else
      perform erro('planilha_invalida', 'A organização baixa números ou pessoas.');
    end if;
  else
    case p_qual
      when 'pessoas' then
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados) order by y.entrada_em desc), '[]') into linhas
          from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f - 'campanha') y;
      when 'numeros' then
        linhas := numeros(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id,
                          case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end);
        if c.perfil_tipo <> 'acesso_total' then
          linhas := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(linhas) x
                      where x ->> 'chave' <> 'pedidos_abertos');
        end if;
      when 'links' then
        linhas := link_listar(p_acesso);
      when 'gastos' then
        linhas := gasto_listar(p_acesso);
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, números, links ou gastos.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $$;

create or replace function multiplica.plataforma_historico(p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  perform exigir_plataforma();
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
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando,
                   'quem', coalesce((select co.email from conta co where co.id = x.conta_id),
                                    (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                   'campanha_id', x.campanha_id, 'organizacao_id', x.organizacao_id,
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id, 'detalhe', x.detalhe)
                   order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $$;
