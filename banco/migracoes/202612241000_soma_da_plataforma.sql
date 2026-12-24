-- Multiplica 37: a soma da plataforma e a ligação da candidatura com a organização.
-- 1. plataforma_resumo ganha "totais": cada candidatura entra 1 vez, mesmo ligada a um Partido e a uma Frente, e cada
--    município conta 1 vez. Antes a tela somava as candidaturas de cada organização. Os campos de antes não mudam.
-- 2. Os números de cada candidatura são lidos 1 vez por chamada.
-- 3. campanha_abrir ganha "organizacoes": a candidatura sabe se já está ligada e a quem. Segue a escolha de aparecer da
--    organização; quem abre pela Frente não recebe o nome do Partido.

create or replace function multiplica.plataforma_resumo()
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  vazio constant jsonb := '{}';
begin
  perform exigir_plataforma();
  return (
    with cand as materialized (
      select ca.id, ca.nome_urna, plataforma_candidatura_json(ca.id) as j from campanha ca),
    soma as (
      select n ->> 'chave' as chave, sum((n ->> 'valor')::bigint) as valor
        from cand cross join lateral jsonb_array_elements(cand.j -> 'numeros') n group by 1),
    cidades as (
      select count(distinct p.municipio_cod) as n
        from campanha ca cross join lateral (
          select distinct x.municipio_cod from conta_pessoas(ca.id, null, null, null, vazio) x) p)
    select jsonb_build_object(
      'organizacoes', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'organizacao_id', o.id, 'tipo', o.tipo, 'nome', o.nome, 'slug', o.slug, 'ativo', o.ativo,
                 'candidaturas', coalesce((
                   select jsonb_agg(cand.j || jsonb_build_object('desde', oc.desde) order by cand.nome_urna)
                     from organizacao_campanha oc join cand on cand.id = oc.campanha_id
                    where oc.organizacao_id = o.id and oc.situacao = 'ativa'), '[]'::jsonb))
               order by o.nome)
          from organizacao o), '[]'::jsonb),
      'avulsas', coalesce((
        select jsonb_agg(cand.j order by cand.nome_urna)
          from cand
         where not exists (select 1 from organizacao_campanha oc where oc.campanha_id = cand.id and oc.situacao = 'ativa')),
        '[]'::jsonb),
      'totais', jsonb_build_object(
        'organizacoes', (select count(*) from organizacao),
        'organizacoes_ativas', (select count(*) from organizacao where ativo),
        'candidaturas', (select count(*) from cand),
        'numeros', (select coalesce(jsonb_agg(jsonb_build_object(
                             'chave', m.chave, 'rotulo', m.rotulo, 'medida', m.medida, 'cor', m.cor, 'lista', m.lista,
                             'valor', case when m.chave = 'cidades' then (select n from cidades)
                                           else coalesce((select valor from soma where soma.chave = m.chave), 0) end) order by m.ordem), '[]')
                      from metrica m where 'organizacao' = any (m.contextos)))));
end $$;

-- Organizações ligadas à candidatura. nome: o que a organização escolheu mostrar, ou nulo.
create or replace function multiplica.campanha_organizacoes(c multiplica.contexto)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  pela_frente boolean := c.via_organizacao is not null and exists (select 1 from organizacao f where f.id = c.via_organizacao and f.tipo = 'frente');
begin
  return (
    select jsonb_build_object(
             'ligada', count(*) > 0,
             'lista', coalesce(jsonb_agg(jsonb_build_object('desde', oc.desde,
                                           'nome', apresentacao(null, o.id, null) -> 'organizacao' ->> 'nome') order by oc.desde, o.id)
                               filter (where not (o.tipo = 'partido' and pela_frente)), '[]'))
      from organizacao_campanha oc
      join organizacao o on o.id = oc.organizacao_id and o.ativo
     where oc.campanha_id = c.campanha_id and oc.situacao = 'ativa');
end $$;

create or replace function multiplica.campanha_abrir(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
end $$;

revoke execute on function multiplica.campanha_organizacoes(multiplica.contexto) from public, anon, authenticated;
