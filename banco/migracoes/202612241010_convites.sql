-- Multiplica 38: mudar um convite, números por dia em qualquer período e quem liga e desliga.
-- 1. link_mudar: nome, dono e prazo de um convite, com o antes e o depois no Histórico.
-- 2. link_dias: visitas e cadastros por dia no período pedido, até 366 dias. link_listar segue com os últimos 30.
-- 3. Cada pessoa liga, desliga e muda o próprio link. Link de outra pessoa ou da candidatura pede o destino Convites com
--    a permissão de editar. Antes, perfil sem pessoa ligada mexia em link sem dono: a comparação de nulo com nulo passava.
-- 4. O perfil criado com o destino Convites vê os convites da candidatura. Sem "ver dados pessoais", o link de outra
--    pessoa não vem: o endereço e o nome dele costumam trazer o nome dela.
-- 5. link_listar lê a rede 1 vez, não 1 vez por link.

-- Este acesso vê o convite?
create or replace function multiplica.convite_ve(c multiplica.contexto, l multiplica.link)
returns boolean language sql stable
as $$
  select case when c.organizacao_id is not null then l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'
              else l.campanha_id = c.campanha_id
                   and (coalesce(l.dono_pessoa = c.pessoa_id, false)
                        or (l.tipo <> 'pessoal' and multiplica.pode_area(c, 'convites') and not c.so_rede and not c.preso_regiao
                            and (c.ver_dados or l.dono_pessoa is null))) end
$$;

-- Este acesso muda, liga e desliga o convite?
create or replace function multiplica.convite_edita(c multiplica.contexto, l multiplica.link)
returns boolean language sql stable
as $$
  select case when c.organizacao_id is not null then coalesce(l.organizacao_id = c.organizacao_id, false) and multiplica.pode_area(c, 'convites') and c.editar
              else coalesce(l.campanha_id = c.campanha_id, false)
                   and (coalesce(l.dono_pessoa = c.pessoa_id, false)
                        or (multiplica.pode_area(c, 'convites') and c.editar
                            and (not (c.so_rede or c.preso_regiao) or (l.dono_pessoa is not null and multiplica.no_escopo(c, l.dono_pessoa))))) end
$$;

-- force_generic_plan: a busca é sempre pelos endereços dos links, com índice. O plano guardado serve.
create or replace function multiplica.link_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
set plan_cache_mode = force_generic_plan
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  slugs text[];
begin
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
      select x.link_slug as slug, dia_br(x.entrada_em) as dia, count(*) as n
        from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
       where x.link_slug = any (slugs)
       group by 1, 2)
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'vencido', l.validade is not null and l.validade < now(),
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome_mostrar(nome, nome_exibicao) from pessoa where id = l.dono_pessoa) end,
             'perfil', (select nome from perfil where id = l.perfil_id),
             'pode_mudar', convite_edita(c, l),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', (select coalesce(sum(k.n), 0) from k where k.slug = l.slug),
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
end $$;

-- Todos os dias do período, com zero onde não houve nada. Padrão: os últimos 30 dias, com hoje.
create or replace function multiplica.link_dias(p_acesso uuid, p_slug text, p_de date default null, p_ate date default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
  v_ate date := coalesce(p_ate, dia_br(now()));
  v_de date := coalesce(p_de, v_ate - 29);
  f jsonb;
begin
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
      select dia_br(x.entrada_em) as dia, count(*) as n
        from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f) x group by 1),
    dias as (
      select g::date as dia, coalesce(d.visitas, 0) as visitas, coalesce(k.n, 0) as cadastros
        from generate_series(v_de, v_ate, interval '1 day') g
        left join link_dia d on d.slug = l.slug and d.dia = g::date
        left join k on k.dia = g::date)
    select jsonb_build_object(
             'slug', l.slug, 'de', v_de, 'ate', v_ate, 'visitas', sum(visitas), 'cadastros', sum(cadastros), 'filtro', f,
             'dias', jsonb_agg(jsonb_build_object('dia', dia, 'visitas', visitas, 'cadastros', cadastros,
                                 'filtro', jsonb_build_object('link', l.slug, 'entrada_de', dia, 'entrada_ate', dia)) order by dia))
      from dias);
end $$;

-- p_dados: rotulo, dono e validade, só o que muda. Nulo limpa dono e validade. Data sozinha vale até o fim do dia.
-- O dono novo vale para quem entrar daqui em diante: a rede de quem já entrou não muda.
create or replace function multiplica.link_mudar(p_acesso uuid, p_slug text, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  l link;
  n link;
  k text;
  antes jsonb;
  depois jsonb;
begin
  select * into l from link where slug = lower(btrim(p_slug)) for update;
  if l.slug is null or not convite_edita(c, l) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  if l.tipo not in ('nomeado', 'equipe') then
    perform erro('tipo_de_link_invalido', 'Só o link nomeado e o de equipe mudam.');
  end if;
  if jsonb_typeof(d) <> 'object' or d = '{}' then
    perform erro('dados_invalidos', 'Informe o que muda no convite: nome, dono ou prazo.');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('rotulo', 'dono', 'validade') then
      perform erro('campo_nao_editavel', 'Este dado não muda no convite: ' || k || '.');
    end if;
  end loop;
  n := l;
  if d ? 'rotulo' then
    n.rotulo := nullif(regexp_replace(btrim(coalesce(d ->> 'rotulo', '')), '\s+', ' ', 'g'), '');
    if n.rotulo is null or length(n.rotulo) not between 2 and 60 or n.rotulo ~ '[<>[:cntrl:]]' then
      perform erro('rotulo_invalido', 'O nome do convite tem de 2 a 60 caracteres, sem os sinais < e >.');
    end if;
  end if;
  begin
    if d ? 'dono' then
      n.dono_pessoa := nullif(d ->> 'dono', '')::uuid;
    end if;
    if d ? 'validade' then
      n.validade := case when d ->> 'validade' ~ '^\d{4}-\d{2}-\d{2}$'
                         then ((d ->> 'validade')::date + 1)::timestamp at time zone 'America/Sao_Paulo' - interval '1 second'
                         else nullif(d ->> 'validade', '')::timestamptz end;
    end if;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('dados_invalidos', 'Confira o dono e o prazo do convite.');
  end;
  if n.dono_pessoa is distinct from l.dono_pessoa then
    -- Dar ou tirar o dono pede a permissão de editar convites, mesmo no próprio link.
    if not (pode_area(c, 'convites') and c.editar) then
      perform erro('sem_permissao', 'Seu perfil não troca o dono do convite.');
    end if;
    if n.dono_pessoa is not null then
      perform exigir_escopo(c, n.dono_pessoa);
    elsif c.so_rede or c.preso_regiao then
      perform erro('sem_permissao', 'Seu perfil vê só uma parte da rede: o convite precisa de dono.');
    end if;
  end if;
  if n.validade is distinct from l.validade and n.validade < now() then
    perform erro('validade_invalida', 'O prazo do convite fica no futuro. Para parar agora, desative o convite.');
  end if;
  if n is distinct from l then
    update link set rotulo = n.rotulo, dono_pessoa = n.dono_pessoa, validade = n.validade where slug = l.slug;
    select jsonb_object_agg(a.key, a.value), jsonb_object_agg(b.key, b.value) into antes, depois
      from jsonb_each(jsonb_build_object('rotulo', l.rotulo, 'dono', l.dono_pessoa, 'validade', l.validade)) a
      join jsonb_each(jsonb_build_object('rotulo', n.rotulo, 'dono', n.dono_pessoa, 'validade', n.validade)) b using (key)
     where a.value <> b.value;
    perform auditar(c.membro_id, c.campanha_id, null, 'link_mudar', 'link', l.slug, jsonb_build_object('antes', antes, 'depois', depois));
  end if;
  return jsonb_build_object('slug', n.slug, 'tipo', n.tipo, 'rotulo', n.rotulo, 'dono', n.dono_pessoa, 'validade', n.validade, 'ativo', n.ativo);
end $$;

create or replace function multiplica.link_criar(p_acesso uuid, p_slug text, p_tipo text, p_rotulo text default null, p_dono uuid default null, p_perfil uuid default null, p_validade timestamptz default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  if c.organizacao_id is not null then
    perform erro('sem_permissao', 'A organização usa o próprio convite de candidatura.');
  end if;
  if p_tipo not in ('nomeado', 'equipe') then
    perform erro('tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.');
  end if;
  if not (pode_area(c, 'convites') and c.editar and not c.so_rede and not c.preso_regiao) then
    -- Sem a permissão de editar convites, a pessoa cria só link nomeado com ela mesma como dona.
    if c.pessoa_id is null or p_tipo <> 'nomeado' or coalesce(p_dono, c.pessoa_id) <> c.pessoa_id then
      perform erro('sem_permissao', 'Seu perfil cria só link nomeado em seu nome.');
    end if;
    p_dono := c.pessoa_id;
  else
    if p_dono is not null then
      perform exigir_escopo(c, p_dono);
    end if;
    if p_tipo = 'equipe' then
      perform exigir_area(c, 'equipe', true);
      perform exigir_perfil_que_cabe(c, p_perfil);
    end if;
  end if;
  begin
    insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo, rotulo, perfil_id, validade, criado_por)
    values (p_slug, c.campanha_id, c.via_organizacao, p_dono, p_tipo, nullif(btrim(p_rotulo), ''), p_perfil, p_validade, c.membro_id)
    returning * into l;
  exception when unique_violation then
    perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'link_criar', 'link', l.slug, jsonb_build_object('tipo', p_tipo));
  return jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo);
end $$;

create or replace function multiplica.link_desativar(p_acesso uuid, p_slug text)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null or not convite_edita(c, l) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  update link set ativo = false where slug = l.slug;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_desativar', 'link', l.slug);
end $$;

create or replace function multiplica.link_reativar(p_acesso uuid, p_slug text)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null or not convite_edita(c, l) then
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

revoke execute on function multiplica.convite_ve(multiplica.contexto, multiplica.link), multiplica.convite_edita(multiplica.contexto, multiplica.link)
  from public, anon, authenticated;
revoke execute on function multiplica.link_dias(uuid, text, date, date), multiplica.link_mudar(uuid, text, jsonb) from public;
grant execute on function multiplica.link_dias(uuid, text, date, date), multiplica.link_mudar(uuid, text, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
