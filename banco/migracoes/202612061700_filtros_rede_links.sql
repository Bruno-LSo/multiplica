-- Multiplica 20: filtros novos da lista, fonte que não conta a si mesma, novos_14d na rede, links pela conta única
-- e link_reativar (onda D das telas).
-- 1. pessoas_filtradas (a conta única) ganha entrada_de e entrada_ate (datas no fuso de São Paulo) e sub_rede_de
--    (a rede abaixo de uma pessoa, sem ela). O filtro fonte deixa de contar a própria fonte, como inicio já fazia.
-- 2. rede_abrir: novos_14d nos números, em cada raiz e em cada direta.
-- 3. link_listar: cadastros pela conta única (pessoas ativas no escopo de quem pede), com o filtro que abre a lista.
-- 4. link_reativar: reativa link desativado. Link vencido não reativa.

-- ---------- conta única ----------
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
              and p.caminho <@ (select s.caminho from pessoa s
                                 where s.id = (p_filtro ->> 'sub_rede_de')::uuid and s.campanha_id = p_campanha)))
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

-- Confere a chave e o filtro antes de usar. Erro claro para chave desconhecida, id ou data inválida.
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
end $$;

-- ---------- rede_abrir ----------
-- Números de um nó numa leitura só da conta única (pessoas_filtradas com a sub-rede do nó, sem ele).
-- Cada número tem a mesma regra da chave em pessoas_filtradas: rede_total, diretas, novos_7d, novos_14d e cidades.
create or replace function multiplica.rede_numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid)
returns jsonb language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select jsonb_build_object(
           'rede', count(*),
           'diretas', count(*) filter (where x.indicado_por = p_eu),
           'novos_7d', count(*) filter (where x.entrada_em >= now() - interval '7 days'),
           'novos_14d', count(*) filter (where x.entrada_em >= now() - interval '14 days'),
           'cidades', count(distinct x.municipio_cod))
    from pessoas_filtradas(p_campanha, p_raiz, p_regiao, p_eu, '{}') x
$$;

-- Diretas, números da sub-rede e trilha. Sem pessoa: a do login; no Acesso total sem pessoa, as raízes.
-- novos_14d: entradas na sub-rede em 14 dias, a mesma conta de "liderança ativa" (1 ou mais = ativa).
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
                    'rede', (n ->> 'rede')::bigint, 'novos_14d', (n ->> 'novos_14d')::bigint) order by x.entrada_em), '[]')
                    from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                    cross join lateral rede_numeros(c.campanha_id, x.caminho, reg, x.id) n
                   where x.nivel = 0));
  end if;
  perform exigir_escopo(c, alvo);
  select * into p from pessoa where id = alvo;
  return jsonb_build_object(
    'pessoa', pessoa_json(p, c.ver_dados),
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'numeros', rede_numeros(c.campanha_id, p.caminho, reg, p.id),
    'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                  'rede', s.rede, 'novos_14d', s.novos_14d) order by x.entrada_em), '[]')
                  from pessoa x
                  cross join lateral (
                    select count(*) as rede, count(*) filter (where d.entrada_em >= now() - interval '14 days') as novos_14d
                      from pessoa d where d.campanha_id = x.campanha_id and d.caminho <@ x.caminho
                       and d.id <> x.id and d.removido_em is null
                       and (reg is null or d.municipio_cod in (select regiao_municipios(reg)))) s
                 where x.indicado_por = p.id and x.removido_em is null
                   and (reg is null or x.municipio_cod in (select regiao_municipios(reg)))),
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then a.nome end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $$;

-- ---------- links ----------
-- Cadastros pela conta única: pessoas ativas que entraram pelo link, no escopo de quem pede. Cada total e cada dia
-- trazem o filtro que abre a lista em pessoas_listar. Visitas seguem de link_dia.
create or replace function multiplica.link_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid := ctx_regiao(c);
begin
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  -- Por link, 1 leitura da conta única com o filtro "link" (o mesmo que abre a lista), agrupada por dia.
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'vencido', l.validade is not null and l.validade < now(),
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome from pessoa where id = l.dono_pessoa) end,
             'perfil', (select nome from perfil where id = l.perfil_id),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', k.total,
             'filtro', jsonb_build_object('link', l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object(
                                'dia', d.dia, 'visitas', d.visitas, 'cadastros', coalesce((k.por_dia ->> d.dia::text)::bigint, 0),
                                'filtro', jsonb_build_object('link', l.slug, 'entrada_de', d.dia, 'entrada_ate', d.dia))
                              order by d.dia), '[]')
                        from link_dia d
                       where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
      cross join lateral (
        select coalesce(sum(y.n), 0) as total, coalesce(jsonb_object_agg(y.dia::text, y.n), '{}') as por_dia
          from (select dia_br(x.entrada_em) as dia, count(*) as n
                  from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, jsonb_build_object('link', l.slug)) x
                 group by 1) y
        offset 0) k
     where l.campanha_id = c.campanha_id
       and ((c.perfil_tipo = 'acesso_total' and l.tipo <> 'pessoal') or l.dono_pessoa = c.pessoa_id)), '[]'::jsonb);
end $$;

-- Reativa um link desativado. Mesmas permissões de link_desativar: dono do link ou Acesso total.
-- Link vencido não reativa (link_vencido). Link de pessoa removida não reativa (link_de_pessoa_removida).
create or replace function multiplica.link_reativar(p_acesso uuid, p_slug text)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null
     or (c.campanha_id is not null and (l.campanha_id is distinct from c.campanha_id
         or (c.perfil_tipo <> 'acesso_total' and l.dono_pessoa is distinct from c.pessoa_id)))
     or (c.organizacao_id is not null and (l.organizacao_id is distinct from c.organizacao_id or c.perfil_tipo <> 'acesso_total')) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  if l.validade is not null and l.validade < now() then
    perform erro('link_vencido', 'Este link venceu e não volta a valer. Crie um link novo.');
  end if;
  if l.dono_pessoa is not null and exists (select 1 from pessoa where id = l.dono_pessoa and removido_em is not null) then
    perform erro('link_de_pessoa_removida', 'A pessoa dona deste link saiu da rede. O link não volta a valer.');
  end if;
  if l.ativo then
    return;
  end if;
  update link set ativo = true where slug = l.slug;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_reativar', 'link', l.slug);
end $$;

revoke execute on function multiplica.link_reativar(uuid, text) from public;
revoke execute on function multiplica.rede_numeros(uuid, extensions.ltree, uuid, uuid) from public, anon, authenticated;
