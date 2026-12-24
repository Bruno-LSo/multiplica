-- Volta da 49. planilha volta a contar linha a linha e planilha_pagina sai.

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

drop function multiplica.planilha_pagina(uuid, text, jsonb, text);
drop function multiplica.planilha_linhas(text, uuid, extensions.ltree, uuid, uuid, jsonb, boolean, timestamptz, uuid, integer);

notify pgrst, 'reload schema';
