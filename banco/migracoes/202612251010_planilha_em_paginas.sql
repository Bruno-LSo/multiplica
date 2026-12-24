-- Multiplica 49: planilha de pessoas e de lideranças para rede grande (defeito T2).
-- Antes, cada linha fazia 1 contagem de diretas e a de lideranças relia a rede para cada uma. Agora sai de 1 leitura por
-- conjunto. planilha responde o mesmo, mais rápido. planilha_pagina entrega em páginas de 10.000 linhas, que a tela junta.
-- O cursor é a última linha entregue (entrada e id): quem entra durante a leitura não repete nem empurra linha.

-- As linhas da planilha, por conjunto. p_depois_em e p_depois_id: a última linha da página anterior. p_quantas nulo: todas.
create or replace function multiplica.planilha_linhas(p_qual text, p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid,
  p_filtro jsonb, p_ver boolean, p_depois_em timestamptz, p_depois_id uuid, p_quantas integer)
returns table (linha jsonb, entrada_em timestamptz, id uuid) language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
#variable_conflict use_column
declare
  muns text[] := case when p_regiao is not null then array(select regiao_municipios(p_regiao)) end;
begin
  return query
  with pagina as materialized (
    select y.* from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, p_filtro) y
     where p_depois_em is null or y.entrada_em < p_depois_em or (y.entrada_em = p_depois_em and y.id > p_depois_id)
     order by y.entrada_em desc, y.id
     limit p_quantas),
  diretas as (
    select f.indicado_por as id, count(*) as n
      from pessoa f
     where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
       and (muns is null or f.municipio_cod = any (muns))
     group by 1),
  -- Soma por quem trouxe antes de abrir o caminho: menos linhas do que 1 por pessoa e por nível.
  redes as (
    select s::bigint as seq, sum(x.n)::bigint as n
      from (select ltree2text(subpath(d.caminho, 0, -1)) as acima, count(*) as n
              from conta_pessoas(p_campanha, null, p_regiao, null, '{}') d
             where p_qual = 'liderancas' and nlevel(d.caminho) > 1
             group by 1) x
      cross join lateral unnest(string_to_array(x.acima, '.')) s
     group by 1)
  select jsonb_strip_nulls(jsonb_build_object(
           'id', p.id,
           'nome', case when p_ver then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when p_ver and p_qual = 'pessoas' then p.nome end,
           'celular', case when p_ver then p.celular_e164 end,
           'email', case when p_ver then p.email end,
           'municipio_cod', p.municipio_cod,
           'municipio', m.nome,
           'uf', p.uf,
           'papel', p.papel,
           'situacao', p.situacao,
           'nivel', p.nivel,
           'entrada_em', p.entrada_em,
           'indicado_por', p.indicado_por,
           'indicado_por_nome', case when p_ver then nome_mostrar(i.nome, i.nome_exibicao) end,
           'diretas', coalesce(k.n, 0),
           'rede', case when p_qual = 'liderancas' then coalesce(r.n, 0) end)),
         p.entrada_em, p.id
    from pagina p
    join municipio m on m.cod_ibge = p.municipio_cod
    left join pessoa i on i.id = p.indicado_por
    left join diretas k on k.id = p.id
    left join redes r on r.seq = p.seq
   order by p.entrada_em desc, p.id;
end $$;

-- Planilha de pessoas ou de lideranças em páginas. p_depois nulo pede a 1ª; depois, a tela manda o "proxima" recebido.
-- Só a 1ª página traz total. Cada página entra no Histórico com as linhas que saíram.
create or replace function multiplica.planilha_pagina(p_acesso uuid, p_qual text, p_filtro jsonb default '{}', p_depois text default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  por_pagina constant integer := 10000;
  f jsonb;
  g jsonb;
  a record;
  d_em timestamptz;
  d_id uuid;
  linhas jsonb;
  n integer;
  u_em timestamptz;
  u_id uuid;
  v_total bigint;
begin
  if p_qual is null or p_qual not in ('pessoas', 'liderancas') then
    perform erro('planilha_invalida', 'Em páginas saem a planilha de pessoas e a de lideranças.');
  end if;
  perform exigir_destino(c, case when c.organizacao_id is null then array['planilhas', 'pessoas', 'minha_rede', 'mapa'] else array['candidaturas'] end);
  f := filtro_do_acesso(c, p_filtro);
  select * into a from alcance(c, (f ->> 'campanha')::uuid);
  if c.organizacao_id is not null then
    perform exigir(c, 'dados');
  end if;
  if p_qual = 'liderancas' then
    f := case when f ? 'chave' then filtro_com_grupo(f, 'liderancas') else f || '{"chave": "liderancas"}' end;
  end if;
  g := f - 'campanha';
  if p_depois is not null then
    begin
      d_em := split_part(p_depois, '|', 1)::timestamptz;
      d_id := split_part(p_depois, '|', 2)::uuid;
    exception when others then
      d_em := null;
    end;
    if d_em is null or d_id is null then
      perform erro('pagina_invalida', 'A página pedida não existe. Baixe a planilha de novo.');
    end if;
  end if;
  select coalesce(jsonb_agg(x.linha order by x.entrada_em desc, x.id), '[]'), count(*),
         min(x.entrada_em), (array_agg(x.id order by x.entrada_em, x.id desc))[1]
    into linhas, n, u_em, u_id
    from planilha_linhas(p_qual, a.camp, a.raiz, a.reg, a.eu, g, a.ver, d_em, d_id, por_pagina) x;
  if p_depois is null then
    if n < por_pagina then
      v_total := n;
    else
      select count(*) into v_total from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, g);
    end if;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_strip_nulls(jsonb_build_object('filtro', case when f ? 'texto' then f || '{"texto": "[busca]"}' else f end,
                    'linhas', n, 'em_paginas', true, 'total', v_total)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas, 'por_pagina', por_pagina,
           'proxima', case when n = por_pagina and (v_total is null or v_total > por_pagina)
                           then to_char(u_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || u_id end)
         || case when v_total is null then '{}' else jsonb_build_object('total', v_total) end;
end $$;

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
    perform exigir_destino(c, case when c.organizacao_id is null then array['planilhas', 'pessoas', 'minha_rede', 'mapa'] else array['candidaturas'] end);
    f := filtro_do_acesso(c, p_filtro);
    select * into a from alcance(c, (f ->> 'campanha')::uuid);
    if c.organizacao_id is not null then
      perform exigir(c, 'dados');
    end if;
    if p_qual = 'liderancas' then
      f := case when f ? 'chave' then filtro_com_grupo(f, 'liderancas') else f || '{"chave": "liderancas"}' end;
    end if;
    g := f - 'campanha';
    select coalesce(jsonb_agg(x.linha order by x.entrada_em desc, x.id), '[]') into linhas
      from planilha_linhas(p_qual, a.camp, a.raiz, a.reg, a.eu, g, a.ver, null, null, null) x;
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
        perform exigir_destino(c, array['planilhas', 'inicio']);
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
                  jsonb_build_object('filtro', case when f ? 'texto' then f || '{"texto": "[busca]"}' else f end, 'linhas', jsonb_array_length(linhas)) || corte);
  return jsonb_build_object('qual', p_qual, 'linhas', linhas) || corte;
end $function$;

revoke execute on function multiplica.planilha_linhas(text, uuid, extensions.ltree, uuid, uuid, jsonb, boolean, timestamptz, uuid, integer)
  from public, anon, authenticated;
revoke execute on function multiplica.planilha_pagina(uuid, text, jsonb, text)
  from public;
grant execute on function multiplica.planilha_pagina(uuid, text, jsonb, text)
  to anon, authenticated;

notify pgrst, 'reload schema';
