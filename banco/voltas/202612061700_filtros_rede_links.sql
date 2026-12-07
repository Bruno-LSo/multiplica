-- Volta da 20. Devolve pessoas_filtradas, filtro_validar, rede_abrir e link_listar como estavam e tira link_reativar.
-- O texto de cada função é cópia exata da migração de origem (10 e 12), para o catálogo voltar igual.

drop function if exists multiplica.link_reativar(uuid, text);
drop function if exists multiplica.rede_numeros(uuid, extensions.ltree, uuid, uuid);

create or replace function multiplica.pessoas_filtradas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid,
                                                        p_eu uuid, p_filtro jsonb)
returns setof multiplica.pessoa language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select p.*
    from pessoa p
   where p.campanha_id = p_campanha
     and p.removido_em is null
     and (p_raiz is null or (p.caminho <@ p_raiz and p.caminho <> p_raiz))
     and (p_regiao is null or p.municipio_cod in (select regiao_municipios(p_regiao)))
     and (p_filtro ->> 'regiao' is null or p.municipio_cod in (select regiao_municipios((p_filtro ->> 'regiao')::uuid)))
     and (p_filtro ->> 'municipio' is null or p.municipio_cod = p_filtro ->> 'municipio')
     and (p_filtro ->> 'uf' is null or p.uf = p_filtro ->> 'uf')
     and (p_filtro ->> 'papel' is null or p.papel = p_filtro ->> 'papel')
     and (p_filtro ->> 'situacao' is null or p.situacao = p_filtro ->> 'situacao')
     and (p_filtro ->> 'fonte' is null or p.fonte_inicial = (p_filtro ->> 'fonte')::uuid)
     and (p_filtro ->> 'indicado_por' is null or p.indicado_por = (p_filtro ->> 'indicado_por')::uuid)
     and (p_filtro ->> 'link' is null or p.link_slug = p_filtro ->> 'link')
     and (p_filtro ->> 'rede' is null or exists (
            select 1 from pessoa_rede r where r.pessoa_id = p.id and r.rede = p_filtro ->> 'rede'))
     and (coalesce(p_filtro ->> 'texto', '') = '' or p.nome_busca like '%' || like_seguro(sem_acento(p_filtro ->> 'texto')) || '%'
          or (length(digitos(p_filtro ->> 'texto')) >= 4 and p.celular_e164 like '%' || digitos(p_filtro ->> 'texto') || '%'))
     and (p_filtro ->> 'consentimento' is null or exists (
            select 1 from consentimento k where k.pessoa_id = p.id and k.tipo = p_filtro ->> 'consentimento'
               and k.revogado_em is null))
     and case coalesce(p_filtro ->> 'chave', 'rede_total')
           when 'rede_total' then true
           when 'cidades' then true
           when 'diretas' then p.indicado_por = p_eu
           when 'confirmados' then p.situacao = 'confirmado'
           when 'pendentes' then p.situacao = 'pendente'
           when 'novos_7d' then p.entrada_em >= now() - interval '7 days'
           when 'novos_14d' then p.entrada_em >= now() - interval '14 days'
           -- Subconsultas sem correlação: o banco calcula o conjunto 1 vez e confere cada pessoa nele.
           when 'liderancas' then p.papel <> 'candidato' and (p.papel = 'lideranca' or p.id in (
             select f.indicado_por from pessoa f
              where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
              group by f.indicado_por having count(*) >= 3))
           -- Ativa: está no caminho, acima, de alguém que entrou em 14 dias.
           when 'liderancas_ativas' then p.papel <> 'candidato' and (p.papel = 'lideranca' or p.id in (
             select f.indicado_por from pessoa f
              where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
              group by f.indicado_por having count(*) >= 3))
             and p.seq in (
               select a::bigint
                 from pessoa d
                 cross join lateral unnest(string_to_array(
                   case when nlevel(d.caminho) > 1 then ltree2text(subpath(d.caminho, 0, nlevel(d.caminho) - 1)) end, '.')) a
                where d.campanha_id = p_campanha and d.removido_em is null
                  and d.entrada_em >= now() - interval '14 days')
           when 'sem_contato' then not exists (select 1 from contato_feito k where k.pessoa_id = p.id)
           else false
         end
$$;

create or replace function multiplica.filtro_validar(p_filtro jsonb)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  f jsonb := coalesce(p_filtro, '{}');
  k text;
begin
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  for k in select jsonb_object_keys(f) loop
    if k not in ('chave', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede',
                 'texto', 'consentimento', 'campanha') then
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
    perform (f ->> 'regiao')::uuid, (f ->> 'fonte')::uuid, (f ->> 'indicado_por')::uuid, (f ->> 'campanha')::uuid;
  exception when invalid_text_representation then
    perform erro('filtro_invalido', 'Identificador inválido no filtro.');
  end;
  return f;
end $$;

create or replace function multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid default null)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  alvo uuid := coalesce(p_pessoa, c.pessoa_id);
  p pessoa;
  reg uuid := ctx_regiao(c);
begin
  perform exigir(c, 'campanha');
  if alvo is null then
    return jsonb_build_object('pessoa', null,
      'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                    'rede', metrica_valor(c.campanha_id, x.caminho, reg, x.id, 'rede_total')) order by x.entrada_em), '[]')
                    from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x where x.nivel = 0));
  end if;
  perform exigir_escopo(c, alvo);
  select * into p from pessoa where id = alvo;
  return jsonb_build_object(
    'pessoa', pessoa_json(p, c.ver_dados),
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'numeros', jsonb_build_object(
      'rede', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'rede_total'),
      'diretas', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'diretas'),
      'novos_7d', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'novos_7d'),
      'cidades', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'cidades')),
    'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                  'rede', (select count(*) from pessoa d where d.campanha_id = x.campanha_id and d.caminho <@ x.caminho
                             and d.id <> x.id and d.removido_em is null)) order by x.entrada_em), '[]')
                  from pessoa x
                 where x.indicado_por = p.id and x.removido_em is null
                   and (reg is null or x.municipio_cod in (select regiao_municipios(reg)))),
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then a.nome end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $$;

create or replace function multiplica.link_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome from pessoa where id = l.dono_pessoa) end,
             'perfil', (select nome from perfil where id = l.perfil_id),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', (select coalesce(sum(cadastros), 0) from link_dia d where d.slug = l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object('dia', d.dia, 'visitas', d.visitas, 'cadastros', d.cadastros)
                                                order by d.dia), '[]')
                        from link_dia d where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
     where l.campanha_id = c.campanha_id
       and ((c.perfil_tipo = 'acesso_total' and l.tipo <> 'pessoal') or l.dono_pessoa = c.pessoa_id)), '[]'::jsonb);
end $$;
