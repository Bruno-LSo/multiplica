-- Volta da 36. O Histórico volta a abrir só para o Acesso total, e a planilha volta a cortar em 20.000 linhas sem avisar.

CREATE OR REPLACE FUNCTION multiplica.historico_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  frente boolean;
begin
  perform exigir(c, 'acesso_total');
  -- Conta da Frente (pela organização ou pela candidatura que ela abre): o detalhe sai sem partido e sem número.
  frente := exists (select 1 from organizacao o where o.id = coalesce(c.via_organizacao, c.organizacao_id) and o.tipo = 'frente');
  return (
    with h as (
      select a.* from auditoria a
       where (c.campanha_id is not null and a.campanha_id = c.campanha_id
              or c.organizacao_id is not null and a.organizacao_id = c.organizacao_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando,
                   'quem', coalesce((select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select co.email from conta co where co.id = x.conta_id)),
                   'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id)),
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id,
                   'detalhe', case when frente then detalhe_sem_partido(x.detalhe) else x.detalhe end) order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb;
  g jsonb;
  linhas jsonb;
  a record;
  ids uuid[];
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
  elsif p_qual in ('pessoas', 'liderancas') then
    -- As mesmas pessoas da tela, com o mesmo filtro, sem página.
    f := filtro_do_acesso(c, p_filtro);
    select * into a from alcance(c, (f ->> 'campanha')::uuid);
    if c.organizacao_id is not null then
      perform exigir(c, 'dados');
    end if;
    if p_qual = 'liderancas' then
      f := case when f ? 'chave' then filtro_com_grupo(f, 'liderancas') else f || '{"chave": "liderancas"}' end;
    end if;
    g := f - 'campanha';
    ids := array(select y.id from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, g) y order by y.entrada_em desc, y.id);
    if p_qual = 'pessoas' then
      select coalesce(jsonb_agg(l.linha || case when a.ver then jsonb_build_object('nome_completo', y.nome) else '{}' end order by l.ordem), '[]')
        into linhas
        from pessoas_linhas(ids, a.ver, a.reg) l join pessoa y on y.id = l.id;
    else
      select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', r.rede) order by l.ordem), '[]')
        into linhas
        from pessoas_linhas(ids, a.ver, a.reg) l join redes_de(a.camp, ids, a.reg) r on r.id = l.id;
    end if;
  elsif c.organizacao_id is not null then
    f := filtro_validar(p_filtro);
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    else
      perform erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe ou histórico.');
    end if;
  else
    f := filtro_validar(p_filtro);
    case p_qual
      when 'numeros' then
        linhas := numeros_do_acesso(c);
      when 'gastos' then
        linhas := gasto_listar(p_acesso) -> 'gastos';
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, gastos, equipe ou histórico.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_historico(p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
                     'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id),
                                      (select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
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
end $function$;

drop function multiplica.historico_pagina(multiplica.contexto,jsonb,bigint,bigint);
drop function multiplica.plataforma_planilha(text,uuid);

notify pgrst, 'reload schema';
