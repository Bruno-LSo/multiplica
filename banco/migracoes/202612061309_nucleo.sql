-- Multiplica 10: núcleo comum às funções da tela.
-- contexto do login, apresentacao (única que decide o que aparece de Partido ou Frente),
-- registro de métricas e a conta única de pessoas (pessoas_filtradas), usada por todo número e toda lista.

-- Texto de busca sem os curingas do LIKE.
create or replace function multiplica.like_seguro(p text)
returns text language sql immutable parallel safe
set search_path = pg_catalog
as $$ select replace(replace(replace(coalesce(p, ''), '\', '\\'), '%', '\%'), '_', '\_') $$;

create type multiplica.contexto as (
  membro_id uuid,
  campanha_id uuid,
  organizacao_id uuid,
  perfil_id uuid,
  perfil_tipo text,
  destinos text[],
  ver_dados boolean,
  editar boolean,
  financeiro boolean,
  so_rede boolean,
  preso_regiao boolean,
  regiao_id uuid,
  pessoa_id uuid,
  raiz extensions.ltree
);

-- Confere o login e o vínculo em membro. Sem linha ativa em membro, não vê nada.
create or replace function multiplica.acesso_contexto(p_acesso uuid)
returns multiplica.contexto language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto;
  u uuid := auth.uid();
begin
  if u is null then
    perform erro('sem_login', 'Entre com o seu login para ver esta área.');
  end if;
  select m.id, m.campanha_id, m.organizacao_id, pf.id, pf.tipo, pf.destinos, pf.ver_dados_pessoais, pf.editar,
         pf.financeiro, pf.so_propria_rede, pf.preso_a_regiao, m.regiao_id, m.pessoa_id,
         case when pf.so_propria_rede then pe.caminho end
    into c
    from membro m
    join perfil pf on pf.id = m.perfil_id
    left join pessoa pe on pe.id = m.pessoa_id and pe.removido_em is null
    left join campanha ca on ca.id = m.campanha_id
    left join organizacao o on o.id = m.organizacao_id
   where m.id = p_acesso and m.usuario = u and m.ativo
     and (ca.id is null or ca.situacao <> 'encerrada')
     and (o.id is null or o.ativo);
  if c.membro_id is null then
    perform erro('sem_permissao', 'Você não tem acesso a esta área.');
  end if;
  if c.so_rede and c.raiz is null then
    perform erro('sem_permissao', 'Seu acesso está ligado a uma pessoa que saiu da rede.');
  end if;
  return c;
end $$;

-- Exige que o contexto seja de campanha e, se pedido, uma permissão do perfil.
create or replace function multiplica.exigir(c multiplica.contexto, p_o_que text)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if p_o_que = 'campanha' and c.campanha_id is null then
    perform erro('sem_permissao', 'Esta área é da campanha.');
  elsif p_o_que = 'organizacao' and c.organizacao_id is null then
    perform erro('sem_permissao', 'Esta área é da organização.');
  elsif p_o_que = 'acesso_total' and c.perfil_tipo <> 'acesso_total' then
    perform erro('sem_permissao', 'Só o perfil Acesso total faz isso.');
  elsif p_o_que = 'editar' and not c.editar then
    perform erro('sem_permissao', 'Seu perfil não altera dados.');
  elsif p_o_que = 'financeiro' and not c.financeiro then
    perform erro('sem_permissao', 'Seu perfil não vê gastos.');
  elsif p_o_que = 'dados' and not c.ver_dados then
    perform erro('sem_permissao', 'Seu perfil não vê dados pessoais.');
  end if;
end $$;

-- O que aparece de Partido ou Frente num link ou contexto. É a única função que decide.
-- Contexto de Frente: nenhuma sigla de partido sai, nem a do candidato, nem o número de urna.
create or replace function multiplica.apresentacao(p_slug text default null, p_organizacao uuid default null,
                                                   p_campanha uuid default null)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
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
      jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo, 'sigla', o.partido_sigla));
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
end $$;

-- ---------- números ----------

create table multiplica.metrica (
  chave text primary key,
  rotulo text not null,
  medida text not null,
  cor text not null check (cor in ('turquesa', 'coral', 'neutra')),
  lista text not null check (lista in ('pessoas', 'municipios', 'pedidos')),
  contextos text[] not null,
  descricao text not null,
  ordem smallint not null
);

insert into multiplica.metrica (chave, rotulo, medida, cor, lista, contextos, descricao, ordem) values
  ('rede_total', 'Pessoas na rede', 'pessoas', 'turquesa', 'pessoas', array['acesso_total', 'lideranca', 'organizacao'],
   'Pessoas ativas na rede. Na liderança, a sub-rede abaixo dela.', 1),
  ('diretas', 'Convidadas por você', 'pessoas', 'turquesa', 'pessoas', array['lideranca'],
   'Pessoas que entraram pelo seu link.', 2),
  ('confirmados', 'Celular confirmado', 'pessoas', 'turquesa', 'pessoas', array['acesso_total', 'lideranca', 'organizacao'],
   'Pessoas com o celular confirmado pela equipe.', 3),
  ('pendentes', 'Celular a confirmar', 'pessoas', 'coral', 'pessoas', array['acesso_total'],
   'Pessoas com o celular ainda não confirmado.', 4),
  ('novos_7d', 'Entraram em 7 dias', 'pessoas', 'turquesa', 'pessoas', array['acesso_total', 'lideranca', 'organizacao'],
   'Pessoas que entraram nos últimos 7 dias.', 5),
  ('novos_14d', 'Entraram em 14 dias', 'pessoas', 'neutra', 'pessoas', array['acesso_total', 'organizacao'],
   'Pessoas que entraram nos últimos 14 dias.', 6),
  ('liderancas', 'Lideranças', 'pessoas', 'turquesa', 'pessoas', array['acesso_total', 'organizacao'],
   'Pessoas com 3 indicações diretas ou mais, ou marcadas como liderança pela coordenação. Sem o candidato.', 7),
  ('liderancas_ativas', 'Lideranças ativas', 'pessoas', 'turquesa', 'pessoas', array['acesso_total', 'organizacao'],
   'Lideranças com 1 entrada ou mais na sub-rede nos últimos 14 dias.', 8),
  ('cidades', 'Cidades com pessoas', 'municípios', 'neutra', 'municipios', array['acesso_total', 'lideranca', 'organizacao'],
   'Municípios com 1 pessoa ou mais na rede.', 9),
  ('sem_contato', 'Falta chamar', 'pessoas', 'coral', 'pessoas', array['acesso_total', 'lideranca'],
   'Pessoas da rede sem contato registrado.', 10),
  ('pedidos_abertos', 'Pedidos do titular a atender', 'pedidos', 'coral', 'pedidos', array['acesso_total'],
   'Pedidos de exclusão de titulares ainda sem atendimento. Prazo: 48 horas. A lista é titular_listar.', 11);

-- Registro de cada número: chave, rótulo, medida, cor, filtro da lista.
create or replace function multiplica.metricas()
returns jsonb language sql stable
set search_path = multiplica, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', chave, 'rotulo', rotulo, 'medida', medida, 'cor', cor, 'lista', lista,
           'contextos', contextos, 'descricao', descricao, 'filtro', jsonb_build_object('chave', chave))
         order by ordem), '[]')
    from metrica
$$;

-- Municípios de uma região e das regiões abaixo dela, sem as exceções.
create or replace function multiplica.regiao_municipios(p_regiao uuid)
returns setof text language sql stable
set search_path = multiplica, pg_temp
as $$
  with recursive regs as (
    select id from regiao where id = p_regiao
    union all
    select r.id from regiao r join regs on r.pai = regs.id
  )
  select distinct rm.municipio_cod from regiao_municipio rm where rm.regiao_id in (select id from regs) and not rm.excecao
$$;

-- A conta única de pessoas. Todo número e toda lista passam por aqui.
-- p_raiz: sub-rede (liderança), sem a própria pessoa. p_regiao: região do perfil preso a região.
-- p_eu: pessoa do login (para "diretas"). p_filtro: chave do número e filtros da lista.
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

-- Confere a chave e o filtro antes de usar. Erro claro para chave desconhecida.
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

-- Valor de um número. Mesma conta da lista: count da conta única.
-- pedidos_abertos conta os pedidos do titular sem atendimento da campanha, a mesma conta de titular_listar.
create or replace function multiplica.metrica_valor(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid,
                                                    p_eu uuid, p_chave text, p_filtro jsonb default '{}')
returns bigint language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select case
           when p_chave = 'pedidos_abertos' then
             (select count(*) from pedido_titular t where t.campanha_id = p_campanha and t.atendido_em is null)
           else
             (select case when p_chave = 'cidades' then count(distinct municipio_cod) else count(*) end
                from pessoas_filtradas(p_campanha, p_raiz, p_regiao, p_eu,
                                       coalesce(p_filtro, '{}') || jsonb_build_object('chave', p_chave)))
         end
$$;

-- Números de um contexto: lista de {chave, rotulo, medida, cor, valor}.
create or replace function multiplica.numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid,
                                              p_contexto text)
returns jsonb language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', m.chave, 'rotulo', m.rotulo, 'medida', m.medida, 'cor', m.cor, 'lista', m.lista,
           'valor', metrica_valor(p_campanha, p_raiz, p_regiao, p_eu, m.chave))
         order by m.ordem), '[]')
    from metrica m
   where p_contexto = any (m.contextos)
     and (m.chave <> 'diretas' or p_eu is not null)
$$;
