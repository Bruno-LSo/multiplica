-- Multiplica 36: o Histórico e o registro das planilhas.
-- 1. O perfil criado com o destino Histórico abre a tela. Sem "ver dados pessoais", a linha vem sem quem fez, sem alvo e
--    sem detalhe (completo = falso). Perfil preso à própria rede ou a uma região vê só o que ele mesmo fez.
-- 2. "desde" e "ate" são dias do calendário de São Paulo, no Histórico da candidatura e no da plataforma. Antes era o dia
--    do servidor, 3 horas adiantado.
-- 3. A planilha do histórico sai de 1 leitura, não de até 400 páginas, e diz o total e se cortou.
-- 4. planilha aceita perfis, metas, cenarios, aliados e acessos, para a baixa ficar no Histórico.
--    plataforma_planilha faz o mesmo para as listas de acessos da plataforma.

-- 1 pedaço do histórico, das linhas mais novas às mais antigas, com o total do filtro.
create or replace function multiplica.historico_pagina(c multiplica.contexto, p_filtro jsonb, p_pular bigint, p_quantas bigint)
returns jsonb language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  f jsonb := coalesce(p_filtro, '{}');
  -- Conta da Frente (pela organização ou pela candidatura que ela abre): o detalhe sai sem partido e sem número.
  frente boolean := exists (select 1 from organizacao o where o.id = coalesce(c.via_organizacao, c.organizacao_id) and o.tipo = 'frente');
  so_as_minhas boolean := c.so_rede or c.preso_regiao;
  v_de timestamptz;
  v_ate timestamptz;
begin
  if not pode_area(c, 'historico') then
    perform erro('sem_permissao', 'Seu perfil não abre o Histórico. Peça a quem tem Acesso total.');
  end if;
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  begin
    v_de := ((f ->> 'desde')::date)::timestamp at time zone 'America/Sao_Paulo';
    v_ate := ((f ->> 'ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo';
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  end;
  return (
    with h as not materialized (
      select a.* from auditoria a
       where (c.campanha_id is null or a.campanha_id = c.campanha_id)
         and (c.organizacao_id is null or a.organizacao_id = c.organizacao_id)
         and (not so_as_minhas or a.membro = c.membro_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (v_de is null or a.quando >= v_de)
         and (v_ate is null or a.quando < v_ate))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'linhas', (select coalesce(jsonb_agg(
                   case when c.ver_dados then jsonb_build_object(
                          'quando', x.quando, 'quem', co.email, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'acao', x.acao,
                          'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id,
                          'detalhe', case when frente then detalhe_sem_partido(x.detalhe) else x.detalhe end)
                        else jsonb_build_object('quando', x.quando, 'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'completo', false) end
                   order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset p_pular limit p_quantas) x
                   left join membro m on m.id = x.membro
                   left join conta co on co.id = coalesce(m.usuario, x.conta_id))));
end $$;

create or replace function multiplica.historico_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  return jsonb_build_object('pagina', pg, 'por_pagina', 50) || historico_pagina(c, p_filtro, (pg - 1)::bigint * 50, 50);
end $$;

create or replace function multiplica.plataforma_historico(p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql volatile security definer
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
         and (f ->> 'desde' is null or a.quando >= ((f ->> 'desde')::date)::timestamp at time zone 'America/Sao_Paulo')
         and (f ->> 'ate' is null or a.quando < ((f ->> 'ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo'))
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
end $$;

create or replace function multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb;
  g jsonb;
  linhas jsonb;
  a record;
  ids uuid[];
  h jsonb;
  corte jsonb := '{}';
begin
  if p_qual = 'historico' then
    -- Até 20.000 linhas, das mais novas às mais antigas. A saída diz o total e se cortou: o resto sai por período.
    f := coalesce(p_filtro, '{}');
    h := historico_pagina(c, f, 0, 20000);
    linhas := h -> 'linhas';
    corte := jsonb_build_object('total', h -> 'total', 'limite', 20000, 'cortada', (h ->> 'total')::bigint > 20000);
  elsif p_qual in ('equipe', 'acessos') then
    f := '{}';
    linhas := equipe_listar(p_acesso);
  elsif p_qual = 'perfis' then
    f := '{}';
    linhas := perfil_listar(p_acesso);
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
      perform erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe, perfis ou histórico.');
    end if;
  else
    f := filtro_validar(p_filtro);
    case p_qual
      when 'numeros' then
        linhas := numeros_do_acesso(c);
      when 'gastos' then
        linhas := gasto_listar(p_acesso) -> 'gastos';
      when 'metas' then
        linhas := meta_listar(p_acesso);
      when 'cenarios' then
        linhas := cenario_listar(p_acesso);
      when 'aliados' then
        linhas := aliado_listar(p_acesso);
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, gastos, equipe, perfis, metas, cenários, aliados ou histórico.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)) || corte);
  return jsonb_build_object('qual', p_qual, 'linhas', linhas) || corte;
end $$;

-- Listas de acessos da plataforma, com a baixa no Histórico: acessos (de 1 organização ou candidatura) e administradores.
create or replace function multiplica.plataforma_planilha(p_qual text, p_alvo uuid default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  linhas jsonb;
begin
  if coalesce(p_qual, '') not in ('acessos', 'administradores') then
    perform erro('planilha_invalida', 'Escolha a planilha: acessos ou administradores.');
  end if;
  if p_qual = 'acessos' and p_alvo is null then
    perform erro('alvo_nao_existe', 'Escolha uma organização ou uma candidatura.');
  end if;
  linhas := plataforma_acessos(case when p_qual = 'acessos' then p_alvo end);
  perform auditar_conta(u, 'planilha', null, jsonb_build_object('qual', p_qual, 'alvo', p_alvo, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $$;

revoke execute on function multiplica.historico_pagina(multiplica.contexto, jsonb, bigint, bigint) from public, anon, authenticated;
revoke execute on function multiplica.plataforma_planilha(text, uuid) from public;
grant execute on function multiplica.plataforma_planilha(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
