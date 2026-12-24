-- Volta da 32. Devolve mapa_dados e rede_abrir sem filtro, com a assinatura antiga.

drop function multiplica.mapa_dados(uuid,text,uuid,jsonb);
drop function multiplica.rede_abrir(uuid,uuid,jsonb,boolean);

CREATE OR REPLACE FUNCTION multiplica.filtro_validar(p_filtro jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  f jsonb := coalesce(p_filtro, '{}');
  k text;
begin
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  for k in select jsonb_object_keys(f) loop
    if k not in ('chave', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede',
                 'texto', 'consentimento', 'campanha', 'entrada_de', 'entrada_ate', 'sub_rede_de') then
      perform erro('filtro_invalido', 'Filtro desconhecido: ' || k || '.');
    end if;
  end loop;
  if f ? 'chave' and not exists (select 1 from metrica where chave = f ->> 'chave') then
    perform erro('chave_invalida', 'Este número não existe.');
  end if;
  if f ? 'chave' and exists (select 1 from metrica where chave = f ->> 'chave' and lista = 'pedidos') then
    perform erro('chave_de_outra_lista', 'Este número abre a lista de pedidos do titular, não a de pessoas.');
  end if;
  begin
    perform (f ->> 'regiao')::uuid, (f ->> 'fonte')::uuid, (f ->> 'indicado_por')::uuid, (f ->> 'campanha')::uuid,
            (f ->> 'sub_rede_de')::uuid;
  exception when invalid_text_representation then
    perform erro('filtro_invalido', 'Identificador inválido no filtro.');
  end;
  begin
    perform (f ->> 'entrada_de')::date, (f ->> 'entrada_ate')::date;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
    perform erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  end;
  return f;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_validar(p_filtro);
  camp uuid;
  raiz ltree;
  reg uuid;
  eu uuid;
  ver boolean;
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  total bigint;
begin
  if c.organizacao_id is not null then
    -- Organização: todas as pessoas da campanha ligada, sem depender de consentimento.
    -- O perfil "Organização (só números)" não recebe a lista.
    camp := (f ->> 'campanha')::uuid;
    perform exigir_campanha_da_organizacao(c, camp);
    perform exigir(c, 'dados');
    ver := true;
  else
    camp := c.campanha_id;
    raiz := c.raiz;
    reg := ctx_regiao(c);
    eu := c.pessoa_id;
    ver := c.ver_dados;
  end if;
  f := f - 'campanha';
  select count(*) into total from conta_pessoas(camp, raiz, reg, eu, f);
  return jsonb_build_object(
    'total', total,
    'pagina', pg,
    'por_pagina', 50,
    'filtro', f,
    'linhas', (select coalesce(jsonb_agg(l.linha order by l.ordem), '[]')
                 from pessoas_linhas(array(select y.id from conta_pessoas(camp, raiz, reg, eu, f) y
                                            order by y.entrada_em desc, y.id offset (pg - 1) * 50 limit 50), ver, reg) l));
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
      select coalesce(jsonb_agg(pessoa_json(y, true)
                                || case when p_qual = 'pessoas' then jsonb_build_object('nome_completo', y.nome) else '{}' end
                                || case when p_qual = 'liderancas' then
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
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados)
                                  || case when c.ver_dados then jsonb_build_object('nome_completo', y.nome) else '{}' end
                                  order by y.entrada_em desc), '[]') into linhas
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
end $function$;

CREATE OR REPLACE FUNCTION multiplica.mapa_dados(p_acesso uuid, p_indicador text DEFAULT 'rede_total'::text, p_campanha uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  camp uuid;
  raiz ltree;
  reg uuid;
  eu uuid;
  ind text := coalesce(p_indicador, 'rede_total');
begin
  perform filtro_validar(jsonb_build_object('chave', ind));
  if c.organizacao_id is not null then
    perform exigir_campanha_da_organizacao(c, p_campanha);
    camp := p_campanha;
  else
    camp := c.campanha_id; raiz := c.raiz; reg := ctx_regiao(c); eu := c.pessoa_id;
  end if;
  return jsonb_build_object(
    'indicador', ind,
    'total', metrica_valor(camp, raiz, reg, eu, ind),
    'municipios', (select coalesce(jsonb_agg(jsonb_build_object('cod', m.cod_ibge, 'nome', m.nome, 'uf', m.uf, 'valor', x.n)
                                             order by x.n desc, m.nome), '[]')
                     from (select y.municipio_cod, case when ind = 'cidades' then 1 else count(*) end as n
                             from pessoas_filtradas(camp, raiz, reg, eu, jsonb_build_object('chave', ind)) y
                            group by 1) x
                     join municipio m on m.cod_ibge = x.municipio_cod));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  alvo uuid := coalesce(p_pessoa, c.pessoa_id);
  p pessoa;
  reg uuid := ctx_regiao(c);
  prof integer;
  ramos jsonb;
  d14 timestamptz := desde_dias(14);
begin
  perform exigir(c, 'campanha');
  if alvo is not null then
    perform exigir_escopo(c, alvo);
    select * into p from pessoa where id = alvo;
  end if;
  prof := coalesce(nlevel(p.caminho), 0);
  ramos := (
    with ramo as (
      select subpath(y.caminho, prof, 1)::text::bigint as seq,
             count(*) filter (where nlevel(y.caminho) > prof + 1) as rede,
             count(*) filter (where nlevel(y.caminho) > prof + 1 and y.entrada_em >= d14) as novos_14d
        from conta_pessoas(c.campanha_id, coalesce(p.caminho, c.raiz), reg, c.pessoa_id, '{}') y
       group by 1)
    select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', coalesce(r.rede, 0), 'novos_14d', coalesce(r.novos_14d, 0))
                              order by l.ordem), '[]')
      from pessoas_linhas(array(select x.id from escopo_pessoas(c.campanha_id, c.raiz, reg) x
                                 where (alvo is null and x.nivel = 0) or x.indicado_por = alvo order by x.entrada_em, x.id), c.ver_dados, reg) l
      join pessoa x on x.id = l.id
      left join ramo r on r.seq = x.seq);
  if alvo is null then
    return jsonb_build_object('pessoa', null, 'diretas', ramos);
  end if;
  return jsonb_build_object(
    'pessoa', (select l.linha from pessoas_linhas(array[p.id], c.ver_dados, reg) l),
    'meu_link', slug_da_pessoa(c, p.id),
    'numeros', rede_numeros(c.campanha_id, p.caminho, reg, p.id),
    'diretas', ramos,
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $function$;

revoke execute on function multiplica.mapa_dados(uuid,text,uuid) from public;
grant execute on function multiplica.mapa_dados(uuid,text,uuid) to anon, authenticated;

revoke execute on function multiplica.rede_abrir(uuid,uuid) from public;
grant execute on function multiplica.rede_abrir(uuid,uuid) to anon, authenticated;

drop function multiplica.filtro_do_acesso(multiplica.contexto,jsonb);
drop function multiplica.alcance(multiplica.contexto,uuid);
drop function multiplica.filtro_com_grupo(jsonb,text);
drop function multiplica.redes_de(uuid,uuid[],uuid);

notify pgrst, 'reload schema';
