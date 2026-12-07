-- Multiplica 27: a organização escolhe aparecer ou não (decisões D21 e D23). Onda A5.
-- O Partido passa a aceitar a marca ou nada; a Frente segue com a marca, o nome do responsável ou nada.
-- Só o Acesso total da organização muda a escolha (organizacao_ajustar). Frente criada sem exibição nasce com nada;
-- Partido criado sem exibição nasce com a marca.
-- Com nada, apresentacao e quem_ve não trazem nome, marca nem logo da organização. quem_ve continua dizendo, sem o nome,
-- que a coordenação da candidatura vê o cadastro (decisão D19). O partido do candidato continua na candidatura
-- (fora da Frente). Quem é membro da organização vê o nome dela em organizacao_resumo (organizacao_nome e exibicao).

alter table multiplica.organizacao drop constraint organizacao_regra_partido_frente;
-- Partido: sigla obrigatória e exibe a marca ou nada (nunca o responsável). Frente: nunca tem sigla.
alter table multiplica.organizacao add constraint organizacao_regra_partido_frente_exibicao check (
  (tipo = 'partido' and partido_sigla is not null and exibicao in ('marca', 'nada'))
  or (tipo = 'frente' and partido_sigla is null)
);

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
end $function$
;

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
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.organizacao_ajustar(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  o organizacao;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  select * into o from organizacao where id = c.organizacao_id;
  if o.tipo = 'partido' and p_dados ? 'exibicao' and coalesce(p_dados ->> 'exibicao', '') not in ('marca', 'nada') then
    perform erro('partido_exibe_marca', 'O Partido aparece com a marca ou não aparece. Escolha a marca ou nada.');
  end if;
  if p_dados ? 'exibicao' and p_dados ->> 'exibicao' not in ('marca', 'responsavel', 'nada') then
    perform erro('exibicao_invalida', 'Escolha o que aparece: a marca, o nome do responsável ou nada.');
  end if;
  update organizacao set
    exibicao = coalesce(p_dados ->> 'exibicao', exibicao),
    marca_nome = case when p_dados ? 'marca_nome' then nullif(btrim(p_dados ->> 'marca_nome'), '') else marca_nome end,
    marca_logo = case when p_dados ? 'marca_logo' then nullif(btrim(p_dados ->> 'marca_logo'), '') else marca_logo end,
    responsavel_nome = case when p_dados ? 'responsavel_nome' then norm_nome(p_dados ->> 'responsavel_nome') else responsavel_nome end
  where id = o.id;
  perform auditar(c.membro_id, null, c.organizacao_id, 'organizacao_ajustar', 'organizacao', o.id::text, p_dados);
  return apresentacao(null, o.id, null);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.plataforma_organizacao_criar(p_dados jsonb, p_admin_nome text, p_admin_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  d jsonb := coalesce(p_dados, '{}');
  o organizacao;
  g record;
  novo uuid;
begin
  if jsonb_typeof(d) <> 'object' or coalesce(d ->> 'tipo', '') not in ('partido', 'frente') then
    perform erro('tipo_invalido', 'Escolha o tipo: Partido ou Frente.');
  end if;
  begin
    insert into organizacao (tipo, nome, partido_sigla, exibicao, marca_nome, marca_logo, responsavel_nome, slug)
    values (d ->> 'tipo', btrim(d ->> 'nome'),
            case when d ->> 'tipo' = 'partido' then nullif(upper(btrim(d ->> 'partido_sigla')), '') end,
            coalesce(nullif(d ->> 'exibicao', ''), case when d ->> 'tipo' = 'partido' then 'marca' else 'nada' end),
            coalesce(nullif(btrim(d ->> 'marca_nome'), ''), btrim(d ->> 'nome')),
            nullif(btrim(d ->> 'marca_logo'), ''),
            case when coalesce(d ->> 'responsavel_nome', '') <> '' then norm_nome(d ->> 'responsavel_nome') end,
            d ->> 'slug')
    returning * into o;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
    when foreign_key_violation then
      perform erro('partido_invalido', 'Escolha o partido na lista.');
    when check_violation or not_null_violation then
      perform erro('dados_invalidos', 'Confira os dados: nome, partido do Partido, exibição e nome do responsável.');
  end;
  select * into g from conta_garantir(p_admin_nome, p_admin_email, u, null, null, o.id);
  insert into membro (usuario, organizacao_id, perfil_id)
  values (g.conta_id, o.id, (select id from perfil where organizacao_id = o.id and tipo = 'acesso_total' and fixo))
  returning id into novo;
  perform auditar_conta(u, 'plataforma_organizacao_criar', g.conta_id,
                        jsonb_build_object('tipo', o.tipo, 'nome', o.nome, 'conta_nova', g.senha is not null),
                        null, null, o.id);
  return jsonb_strip_nulls(jsonb_build_object('organizacao_id', o.id, 'slug', o.slug, 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.organizacao_resumo(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'organizacao');
  return jsonb_build_object(
    'organizacao', apresentacao(null, c.organizacao_id, null),
    'organizacao_nome', (select o.nome from organizacao o where o.id = c.organizacao_id),
    'exibicao', (select o.exibicao from organizacao o where o.id = c.organizacao_id),
    'candidaturas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'campanha_id', oc.campanha_id,
               'desde', oc.desde,
               'apresentacao', apresentacao(null, c.organizacao_id, oc.campanha_id) -> 'candidatura',
               'numeros', numeros(oc.campanha_id, null, null, null, 'organizacao'))
             order by ca.nome_urna)
        from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
       where oc.organizacao_id = c.organizacao_id and oc.situacao = 'ativa'), '[]'::jsonb));
end $function$
;
