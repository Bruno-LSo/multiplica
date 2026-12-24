-- Volta da 43. Partido e número voltam a depender só da organização do link ou do acesso.

CREATE OR REPLACE FUNCTION multiplica.apresentacao(p_slug text DEFAULT NULL::text, p_organizacao uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  org uuid := p_organizacao;
  camp uuid := p_campanha;
  o organizacao;
  c campanha;
  pt partido;
  saida jsonb;
begin
  if p_slug is not null then
    select l.organizacao_id, l.campanha_id into org, camp from link l where l.slug = p_slug;
  end if;
  if org is not null then
    select * into o from organizacao where id = org;
  end if;
  if camp is not null then
    select * into c from campanha where id = camp;
    select * into pt from partido where sigla = c.partido_sigla;
  end if;

  if o.tipo = 'frente' then
    saida := jsonb_build_object('contexto', 'frente', 'organizacao',
      case o.exibicao
        when 'marca' then jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo)
        when 'responsavel' then jsonb_build_object('nome', o.responsavel_nome)
        else null end);
  elsif o.tipo = 'partido' then
    saida := jsonb_build_object('contexto', 'partido', 'organizacao',
      case when o.exibicao = 'nada' then null
           else jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo, 'sigla', o.partido_sigla) end);
  else
    saida := jsonb_build_object('contexto', 'campanha', 'organizacao', null);
  end if;

  if c.id is not null then
    saida := saida || jsonb_build_object('candidatura', jsonb_strip_nulls(jsonb_build_object(
      'nome', c.nome,
      'nome_urna', c.nome_urna,
      'cargo', (select nome from cargo where chave = c.cargo),
      'ufs', to_jsonb(c.ufs),
      'municipio', (select nome from municipio where cod_ibge = c.municipio_cod),
      'numero', case when o.tipo = 'frente' then null else c.numero end,
      'partido', case when o.tipo = 'frente' or pt.sigla is null then null
                      else jsonb_build_object('sigla', pt.sigla, 'nome', pt.nome) end)));
  end if;
  return saida;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.quem_ve(p_slug text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  l link;
  c campanha;
  frente boolean;
  itens text[];
begin
  select * into l from link where slug = p_slug;
  if l.campanha_id is null then
    return null;
  end if;
  select * into c from campanha where id = l.campanha_id;
  frente := exists (select 1 from organizacao where id = l.organizacao_id and tipo = 'frente');
  select array_agg(distinct t.x order by t.x) into itens
    from (select case
                   when o.tipo = 'partido' and not frente and o.exibicao <> 'nada' then o.marca_nome
                   when o.tipo = 'frente' and o.exibicao = 'marca' then o.marca_nome
                   when o.tipo = 'frente' and o.exibicao = 'responsavel' then o.responsavel_nome
                   else 'a coordenação da candidatura' end as x
            from organizacao_campanha oc join organizacao o on o.id = oc.organizacao_id
           where oc.campanha_id = c.id and oc.situacao = 'ativa' and o.ativo) t;
  itens := array['a candidatura de ' || c.nome_urna] || coalesce(itens, '{}');
  return 'Quem guarda e vê o seu cadastro: '
      || case when cardinality(itens) = 1 then itens[1]
              else array_to_string(itens[1:cardinality(itens) - 1], ', ') || ' e ' || itens[cardinality(itens)] end
      || '.';
end $function$;

CREATE OR REPLACE FUNCTION multiplica.campanha_abrir(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'ajustes', false);
  select * into ca from campanha where id = c.campanha_id;
  return jsonb_build_object(
    'campanha_id', ca.id,
    'candidatura', apresentacao(null, c.via_organizacao, ca.id) -> 'candidatura',
    'slug', ca.slug,
    'eleicao_ano', ca.eleicao_ano,
    'nome_urna', ca.nome_urna,
    'situacao', ca.situacao,
    'situacoes', jsonb_build_array('ativa', 'suspensa'),
    'campos_cadastro', to_jsonb(ca.campos_cadastro),
    'campos_opcionais', (select jsonb_agg(jsonb_build_object('chave', x.chave, 'nome', x.nome, 'ligado', x.chave = any (ca.campos_cadastro))
                                          order by x.ordem)
                           from (values (1, 'email', 'E-mail'), (2, 'cpf', 'CPF'), (3, 'nascimento', 'Data de nascimento'),
                                        (4, 'segmento', 'Área de atuação'), (5, 'endereco', 'Endereço'),
                                        (6, 'titulo', 'Título de eleitor'), (7, 'redes', 'Redes sociais')) as x (ordem, chave, nome)),
    'convite_texto', ca.convite_texto,
    'convite_texto_max', 140,
    'meta', jsonb_build_object('pessoas', ca.meta_pessoas, 'ate', ca.meta_ate),
    'organizacoes', campanha_organizacoes(c),
    'editaveis', jsonb_build_array('nome_urna', 'campos_cadastro', 'convite_texto', 'situacao'));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.historico_pagina(c multiplica.contexto, p_filtro jsonb, p_pular bigint, p_quantas bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
end $function$;

drop function multiplica.esconde_partido(uuid, uuid);

notify pgrst, 'reload schema';
