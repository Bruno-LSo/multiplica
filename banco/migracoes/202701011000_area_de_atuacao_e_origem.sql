-- Multiplica 73: a área de atuação vira filtro da Rede e coluna das planilhas de pessoas e de lideranças, e os Convites dividem as
-- entradas entre link e QR. As 2 partes somam o total de entradas: o que não veio do QR conta como link.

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
    if k not in ('chave', 'chaves', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede',
                 'texto', 'consentimento', 'campanha', 'entrada_de', 'entrada_ate', 'sub_rede_de', 'segmento') then
      perform erro('filtro_invalido', 'Filtro desconhecido: ' || k || '.');
    end if;
  end loop;
  if f ? 'chaves' and (jsonb_typeof(f -> 'chaves') <> 'array' or jsonb_array_length(f -> 'chaves') > 10
                       or exists (select 1 from jsonb_array_elements(f -> 'chaves') x where jsonb_typeof(x) <> 'string')) then
    perform erro('filtro_invalido', 'Os grupos do filtro vêm numa lista de até 10 chaves.');
  end if;
  for k in select f ->> 'chave' where f ? 'chave' union all select jsonb_array_elements_text(f -> 'chaves') where f ? 'chaves' loop
    if not exists (select 1 from metrica where chave = k) then
      perform erro('chave_invalida', 'Este número não existe.');
    end if;
    if exists (select 1 from metrica where chave = k and lista = 'pedidos') then
      perform erro('chave_de_outra_lista', 'Este número abre a lista de pedidos do titular, não a de pessoas.');
    end if;
  end loop;
  if f ? 'segmento' and not exists (select 1 from segmento where chave = f ->> 'segmento') then
    perform erro('filtro_invalido', 'Área de atuação desconhecida no filtro.');
  end if;
  if f ->> 'consentimento' not in ('cadastro', 'mensagens', 'organizacao', 'sem_mensagens') then
    perform erro('filtro_invalido', 'Autorização desconhecida no filtro.');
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

CREATE OR REPLACE FUNCTION multiplica.conta_pessoas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_filtro jsonb)
 RETURNS SETOF multiplica.pessoa
 LANGUAGE sql
 STABLE
AS $function$
  select p.*
    from multiplica.escopo_pessoas(p_campanha, p_raiz, p_regiao) p
   where p.papel <> 'candidato'
     and (p_filtro ->> 'regiao' is null or p.municipio_cod in (select multiplica.regiao_municipios((p_filtro ->> 'regiao')::uuid)))
     and (p_filtro ->> 'municipio' is null or p.municipio_cod = p_filtro ->> 'municipio')
     and (p_filtro ->> 'uf' is null or p.uf = p_filtro ->> 'uf')
     and (p_filtro ->> 'papel' is null or p.papel = p_filtro ->> 'papel')
     and (p_filtro ->> 'situacao' is null or p.situacao = p_filtro ->> 'situacao')
     and (p_filtro ->> 'segmento' is null or p.segmento = p_filtro ->> 'segmento')
     -- A fonte não conta a si mesma: só quem veio pela rede dela.
     and (p_filtro ->> 'fonte' is null or (p.fonte_inicial = (p_filtro ->> 'fonte')::uuid and p.id <> (p_filtro ->> 'fonte')::uuid))
     and (p_filtro ->> 'indicado_por' is null or p.indicado_por = (p_filtro ->> 'indicado_por')::uuid)
     and (p_filtro ->> 'link' is null or p.link_slug = p_filtro ->> 'link')
     -- Dia de entrada no fuso de São Paulo, o mesmo de dia_br e do crescimento do Início.
     and (p_filtro ->> 'entrada_de' is null
          or p.entrada_em >= ((p_filtro ->> 'entrada_de')::date)::timestamp at time zone 'America/Sao_Paulo')
     and (p_filtro ->> 'entrada_ate' is null
          or p.entrada_em < ((p_filtro ->> 'entrada_ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo')
     -- Rede abaixo de uma pessoa da campanha, sem ela.
     and (p_filtro ->> 'sub_rede_de' is null
          or (p.id <> (p_filtro ->> 'sub_rede_de')::uuid
              and p.caminho operator(extensions.<@) (select s.caminho from multiplica.pessoa s
                                 where s.id = (p_filtro ->> 'sub_rede_de')::uuid and s.campanha_id = p_campanha)))
     and (p_filtro ->> 'rede' is null or exists (
            select 1 from multiplica.pessoa_rede r where r.pessoa_id = p.id and r.rede = p_filtro ->> 'rede'))
     and (coalesce(p_filtro ->> 'texto', '') = ''
          or p.nome_busca like '%' || multiplica.like_seguro(multiplica.sem_acento(p_filtro ->> 'texto')) || '%'
          or (length(multiplica.digitos(p_filtro ->> 'texto')) >= 4
              and p.celular_e164 like '%' || multiplica.digitos(p_filtro ->> 'texto') || '%'))
     -- Sem o filtro, a 1ª pergunta resolve a linha. sem_mensagens: quem não autorizou, ou autorizou e retirou.
     and (p_filtro ->> 'consentimento' is null or case when p_filtro ->> 'consentimento' = 'sem_mensagens'
            then p.id not in (select x from multiplica.autorizam_mensagens() x)
            else exists (select 1 from multiplica.consentimento k where k.pessoa_id = p.id and k.tipo = p_filtro ->> 'consentimento'
                            and k.revogado_em is null) end)
     -- Grupos: "chave" (1) e "chaves" (vários). A pessoa precisa estar em todos os pedidos.
     -- A pergunta "o filtro pede este grupo?" fica escrita por extenso: uma função aqui dobra o tempo de planejar.
     and (p_filtro ->> 'chave' is null or p_filtro ->> 'chave' = any (array['rede_total', 'cidades', 'diretas', 'confirmados',
            'pendentes', 'novos_7d', 'novos_14d', 'liderancas', 'liderancas_ativas', 'sem_contato']))
     and (not (coalesce(p_filtro ->> 'chave' = 'diretas', false) or coalesce(p_filtro -> 'chaves' ? 'diretas', false)) or multiplica.pessoa_no_grupo('diretas', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'confirmados', false) or coalesce(p_filtro -> 'chaves' ? 'confirmados', false)) or multiplica.pessoa_no_grupo('confirmados', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'pendentes', false) or coalesce(p_filtro -> 'chaves' ? 'pendentes', false)) or multiplica.pessoa_no_grupo('pendentes', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'novos_7d', false) or coalesce(p_filtro -> 'chaves' ? 'novos_7d', false)) or multiplica.pessoa_no_grupo('novos_7d', p.situacao, p.entrada_em, p.indicado_por, p_eu, multiplica.desde_dias(7)))
     and (not (coalesce(p_filtro ->> 'chave' = 'novos_14d', false) or coalesce(p_filtro -> 'chaves' ? 'novos_14d', false)) or multiplica.pessoa_no_grupo('novos_14d', p.situacao, p.entrada_em, p.indicado_por, p_eu, multiplica.desde_dias(14)))
     -- Subconsultas sem correlação: o banco calcula o conjunto 1 vez e confere cada pessoa nele.
     and (not ((coalesce(p_filtro ->> 'chave' = 'liderancas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas', false)) or (coalesce(p_filtro ->> 'chave' = 'liderancas_ativas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas_ativas', false)))
          or p.papel = 'lideranca' or p.id in (select x from multiplica.lideranca_por_indicacao(p_campanha) x))
     and (not (coalesce(p_filtro ->> 'chave' = 'liderancas_ativas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas_ativas', false)) or p.seq in (select x from multiplica.acima_de_entrada_14d(p_campanha) x))
     and (not (coalesce(p_filtro ->> 'chave' = 'sem_contato', false) or coalesce(p_filtro -> 'chaves' ? 'sem_contato', false)) or p.id not in (select x from multiplica.com_contato(p_campanha) x))
$function$;

CREATE OR REPLACE FUNCTION multiplica.planilha_linhas(p_qual text, p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_filtro jsonb, p_ver boolean, p_depois_em timestamp with time zone, p_depois_id uuid, p_quantas integer)
 RETURNS TABLE(linha jsonb, entrada_em timestamp with time zone, id uuid)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
           'segmento', (select s.nome from segmento s where s.chave = p.segmento),
           'situacao', p.situacao,
           'nivel', p.nivel,
           'entrada_em', p.entrada_em,
           'mensagens', p.id in (select x from autorizam_mensagens() x),
           'indicado_por', i.id,
           'indicado_por_nome', case when p_ver then nome_mostrar(i.nome, i.nome_exibicao) end,
           'diretas', coalesce(k.n, 0),
           'rede', case when p_qual = 'liderancas' then coalesce(r.n, 0) end)),
         p.entrada_em, p.id
    from pagina p
    join municipio m on m.cod_ibge = p.municipio_cod
    left join pessoa i on i.id = p.indicado_por and na_area(p_raiz, muns, p_eu, i.id, i.caminho, i.municipio_cod)
    left join diretas k on k.id = p.id
    left join redes r on r.seq = p.seq
   order by p.entrada_em desc, p.id;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pessoa_acao(p_acesso uuid, p_ids uuid[], p_acao text, p_valor jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ids uuid[];
  n integer := 0;
  v jsonb := coalesce(p_valor, '{}');
  linhas jsonb;
  retiradas integer;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes']);
  if p_ids is null or cardinality(p_ids) = 0 then
    perform erro('nada_escolhido', 'Escolha 1 pessoa ou mais.');
  end if;
  if cardinality(p_ids) > 5000 then
    perform erro('escolha_demais', 'Escolha até 5.000 pessoas por vez.');
  end if;
  select array_agg(distinct x.id) into ids
    from escopo_pessoas(c.campanha_id, c.raiz, ctx_regiao(c)) x
   where x.id = any (p_ids);
  if coalesce(cardinality(ids), 0) <> (select count(distinct i) from unnest(p_ids) i) then
    perform erro('fora_do_escopo', 'Uma ou mais pessoas não estão na sua área.');
  end if;

  case p_acao
    when 'registrar_contato' then
      if c.perfil_tipo <> 'lideranca' then
        perform exigir(c, 'editar');
      end if;
      if coalesce(v ->> 'tipo', '') not in ('mensagem', 'ligacao', 'visita', 'evento')
         or coalesce(v ->> 'resultado', '') not in ('respondeu', 'sem_resposta', 'confirmou_apoio', 'numero_errado', 'pediu_para_sair') then
        perform erro('contato_invalido', 'Escolha o tipo e o resultado do contato na lista.');
      end if;
      -- Mensagem só para quem autorizou. Ligação, visita e evento continuam valendo para todos.
      if v ->> 'tipo' = 'mensagem' then
        select count(*) into n from unnest(ids) i where not exists (select 1 from autorizam_mensagens() x (id) where x.id = i);
        if n > 0 then
          perform erro('mensagem_sem_autorizacao', format('%s não %s mensagens. Tire da escolha ou registre outro tipo de contato.',
                       milhar(n) || case when n = 1 then ' pessoa' else ' pessoas' end, case when n = 1 then 'autorizou' else 'autorizaram' end));
        end if;
      end if;
      insert into contato_feito (campanha_id, pessoa_id, por_membro, tipo, resultado)
      select c.campanha_id, i, c.membro_id, v ->> 'tipo', v ->> 'resultado' from unnest(ids) i;
      get diagnostics n = row_count;
      if v ->> 'resultado' = 'pediu_para_sair' then
        update consentimento set revogado_em = now()
         where pessoa_id = any (ids) and tipo = 'mensagens' and revogado_em is null;
        get diagnostics retiradas = row_count;
      end if;
    when 'marcar_confirmado' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'confirmado', celular_confirmado_em = now()
       where id = any (ids) and situacao <> 'confirmado';
      get diagnostics n = row_count;
    when 'marcar_pendente' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'pendente', celular_confirmado_em = null
       where id = any (ids) and situacao <> 'pendente';
      get diagnostics n = row_count;
    when 'mudar_papel' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      if coalesce(v ->> 'papel', '') not in ('lideranca', 'apoiador', 'coordenacao') then
        perform erro('papel_invalido', 'Escolha o papel na lista: liderança, apoiador ou coordenação.');
      end if;
      update pessoa set papel = v ->> 'papel' where id = any (ids) and papel <> 'candidato' and papel <> v ->> 'papel';
      get diagnostics n = row_count;
    when 'remover' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      update pessoa set removido_em = now() where id = any (ids) and papel <> 'candidato' and removido_em is null;
      get diagnostics n = row_count;
    when 'nome_exibicao' then
      -- Nome que aparece (D22): 1 pessoa por vez; vazio ou nulo volta ao nome completo.
      perform exigir(c, 'editar');
      perform exigir(c, 'dados');
      if cardinality(ids) <> 1 then
        perform erro('escolha_uma', 'Escolha 1 pessoa para mudar o nome que aparece.');
      end if;
      if not v ? 'nome_exibicao' then
        perform erro('nome_exibicao_invalido', 'Informe o nome que aparece em "nome_exibicao". Vazio volta ao nome completo.');
      end if;
      update pessoa set nome_exibicao = v ->> 'nome_exibicao'
       where id = any (ids) and nome_exibicao is distinct from norm_nome_exibicao(v ->> 'nome_exibicao');
      get diagnostics n = row_count;
    when 'baixar_planilha' then
      select jsonb_agg(l.linha || case when x.segmento is null then '{}' else jsonb_build_object('segmento', (select s.nome from segmento s where s.chave = x.segmento)) end
                       order by x.entrada_em desc) into linhas
        from linhas_na_area(ids, c.ver_dados, ctx_regiao(c), c.raiz, c.pessoa_id) l join pessoa x on x.id = l.id;
      n := cardinality(ids);
    else
      perform erro('acao_invalida', 'Ação desconhecida.');
  end case;

  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_' || p_acao, 'pessoa', null,
                  jsonb_build_object('pessoas', to_jsonb(ids), 'afetadas', n, 'valor', case when p_acao = 'nome_exibicao' then '{}' else v end)
                  || case when retiradas is null then '{}' else jsonb_build_object('mensagens_retiradas', retiradas) end);
  return jsonb_strip_nulls(jsonb_build_object('acao', p_acao, 'afetadas', n, 'mensagens_retiradas', retiradas, 'linhas', linhas));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
 SET plan_cache_mode TO 'force_generic_plan'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  slugs text[];
begin
  perform exigir_destino(c, array['convites', 'planilhas']);
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  -- As 2 pontas da busca usam índice; convite_ve decide.
  slugs := array(select l.slug from link l
                  where l.campanha_id = c.campanha_id and l.tipo <> 'pessoal' and convite_ve(c, l)
                 union select l.slug from link l where l.dono_pessoa = c.pessoa_id and convite_ve(c, l));
  return coalesce((
    with k as (
      select x.link_slug as slug, dia_br(x.entrada_em) as dia, count(*) as n, count(*) filter (where x.canal = 'qr') as qr
        from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
       where x.link_slug = any (slugs)
       group by 1, 2)
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'vencido', l.validade is not null and l.validade < now(),
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome_mostrar(nome, nome_exibicao) from pessoa where id = l.dono_pessoa) end,
             'perfil', (select case when perfil_oculto(c, pf) then 'Outro perfil' else pf.nome end from perfil pf where pf.id = l.perfil_id),
             'pode_mudar', convite_edita(c, l),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', (select coalesce(sum(k.n), 0) from k where k.slug = l.slug),
             'por_link', (select coalesce(sum(k.n - k.qr), 0) from k where k.slug = l.slug),
             'por_qr', (select coalesce(sum(k.qr), 0) from k where k.slug = l.slug),
             'filtro', jsonb_build_object('link', l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object(
                                'dia', d.dia, 'visitas', d.visitas, 'cadastros', coalesce(k.n, 0),
                                'filtro', jsonb_build_object('link', l.slug, 'entrada_de', d.dia, 'entrada_ate', d.dia))
                              order by d.dia), '[]')
                        from link_dia d left join k on k.slug = d.slug and k.dia = d.dia
                       where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
     where l.slug = any (slugs)), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_dias(p_acesso uuid, p_slug text, p_de date DEFAULT NULL::date, p_ate date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
  v_ate date := coalesce(p_ate, dia_br(now()));
  v_de date := coalesce(p_de, v_ate - 29);
  f jsonb;
begin
  perform exigir_destino(c, array['convites']);
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null or not coalesce(convite_ve(c, l), false) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  if v_de > v_ate or v_ate - v_de > 365 then
    perform erro('periodo_invalido', 'Escolha um período de 1 a 366 dias, com o início antes do fim.');
  end if;
  f := jsonb_build_object('link', l.slug, 'entrada_de', v_de, 'entrada_ate', v_ate);
  return (
    with k as (
      select dia_br(x.entrada_em) as dia, count(*) as n, count(*) filter (where x.canal = 'qr') as qr
        from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f) x group by 1),
    dias as (
      select g::date as dia, coalesce(d.visitas, 0) as visitas, coalesce(k.n, 0) as cadastros, coalesce(k.qr, 0) as qr
        from generate_series(v_de, v_ate, interval '1 day') g
        left join link_dia d on d.slug = l.slug and d.dia = g::date
        left join k on k.dia = g::date)
    select jsonb_build_object(
             'slug', l.slug, 'de', v_de, 'ate', v_ate, 'visitas', sum(visitas), 'cadastros', sum(cadastros), 'por_link', sum(cadastros - qr), 'por_qr', sum(qr), 'filtro', f,
             'dias', jsonb_agg(jsonb_build_object('dia', dia, 'visitas', visitas, 'cadastros', cadastros,
                                 'filtro', jsonb_build_object('link', l.slug, 'entrada_de', dia, 'entrada_ate', dia)) order by dia))
      from dias);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.listas_cadastro()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  if not limite('listas_cadastro', 60) then
    return falha_muitas();
  end if;
  return jsonb_build_object(
    'ok', true,
    'paises', (select jsonb_agg(jsonb_build_object('iso2', iso2, 'nome', nome, 'ddi', ddi) order by ordem, nome) from pais),
    'ddds', (select jsonb_agg(jsonb_build_object('ddd', ddd, 'uf', uf) order by ddd) from ddd),
    'ufs', (select jsonb_agg(jsonb_build_object('sigla', sigla, 'nome', nome) order by nome) from uf),
    'redes', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome, 'prefixo', prefixo, 'dica', dica,
                                                  'exemplo', exemplo, 'regra', regra_texto) order by ordem)
                from rede_social where ativa),
    'segmentos', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome) order by ordem) from segmento),
    'filtra_segmento', true,
    -- Valores do filtro consentimento da Rede.
    'autorizacoes', jsonb_build_array(jsonb_build_object('chave', 'mensagens', 'nome', 'Autorizou'),
                                      jsonb_build_object('chave', 'sem_mensagens', 'nome', 'Não autorizou')));
end $function$;

notify pgrst, 'reload schema';
