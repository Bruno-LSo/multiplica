-- Multiplica 21: metas (onda D das telas).
-- Alvos: campanha, regiao, municipio e pessoa. A meta da campanha fica em campanha.meta_pessoas, a mesma que inicio
-- já usa; o id dela em meta_listar é o id da campanha. As outras ficam em meta, 1 vigente por alvo.
-- O número atual de cada meta sai da conta única (pessoas na rede, no escopo de quem pede), com o filtro que abre a lista.
-- Nada se apaga: meta_tirar grava removido_em.

alter table multiplica.meta add column criado_por uuid references multiplica.membro (id);
alter table multiplica.meta add column criado_em timestamptz not null default now();
alter table multiplica.meta add column removido_em timestamptz;
create unique index meta_alvo_vigente on multiplica.meta (campanha_id, alvo_tipo, alvo_id) where removido_em is null;

alter table multiplica.campanha add column meta_ate date;

-- Filtro da lista que soma o número atual de uma meta.
create or replace function multiplica.meta_filtro(p_alvo_tipo text, p_alvo_id text)
returns jsonb language sql immutable
set search_path = multiplica, pg_temp
as $$
  select case p_alvo_tipo
           when 'regiao' then jsonb_build_object('regiao', p_alvo_id)
           when 'municipio' then jsonb_build_object('municipio', p_alvo_id)
           when 'pessoa' then jsonb_build_object('sub_rede_de', p_alvo_id)
           else '{}'::jsonb end
$$;

-- Metas da campanha com o número atual. Perfil preso à rede ou à região vê só as metas de pessoa da área dele.
create or replace function multiplica.meta_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid;
  restrito boolean;
begin
  perform exigir(c, 'campanha');
  reg := ctx_regiao(c);
  restrito := c.raiz is not null or reg is not null;
  return coalesce((
    select jsonb_agg(x.linha order by x.ordem, x.nome, x.id)
      from (
        select jsonb_build_object('id', ca.id, 'alvo_tipo', 'campanha', 'alvo_id', null, 'alvo_nome', ca.nome_urna,
                                  'pessoas', ca.meta_pessoas, 'ate', ca.meta_ate,
                                  'atual', metrica_valor(ca.id, c.raiz, reg, c.pessoa_id, 'rede_total'),
                                  'filtro', '{}'::jsonb) as linha,
               0 as ordem, ca.nome_urna as nome, ca.id
          from campanha ca
         where ca.id = c.campanha_id and ca.meta_pessoas is not null and not restrito
        union all
        select jsonb_build_object('id', m.id, 'alvo_tipo', m.alvo_tipo, 'alvo_id', m.alvo_id,
                                  'alvo_nome', case m.alvo_tipo
                                                 when 'regiao' then r.nome
                                                 when 'municipio' then mu.nome || ' (' || mu.uf || ')'
                                                 when 'pessoa' then case when c.ver_dados then pe.nome end end,
                                  'pessoas', m.pessoas, 'ate', m.ate,
                                  'atual', metrica_valor(m.campanha_id, c.raiz, reg, c.pessoa_id, 'rede_total',
                                                         meta_filtro(m.alvo_tipo, m.alvo_id)),
                                  'filtro', meta_filtro(m.alvo_tipo, m.alvo_id)),
               case m.alvo_tipo when 'regiao' then 1 when 'municipio' then 2 else 3 end,
               coalesce(r.nome, mu.nome, pe.nome), m.id
          from meta m
          left join regiao r on m.alvo_tipo = 'regiao' and r.id::text = m.alvo_id
          left join municipio mu on m.alvo_tipo = 'municipio' and mu.cod_ibge = m.alvo_id
          left join pessoa pe on m.alvo_tipo = 'pessoa' and pe.id::text = m.alvo_id
         where m.campanha_id = c.campanha_id and m.removido_em is null and m.alvo_tipo <> 'campanha'
           and (m.alvo_tipo <> 'pessoa' or pe.removido_em is null)
           and (not restrito or (m.alvo_tipo = 'pessoa' and no_escopo(c, pe.id)))
      ) x), '[]'::jsonb);
end $$;

-- Cria ou troca a meta do alvo. dados: alvo_tipo, alvo_id (sem alvo_id na campanha), pessoas, ate (AAAA-MM-DD).
-- Só Acesso total com edição (a organização entra pela candidatura dela, seção 8.6).
create or replace function multiplica.meta_gravar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  tipo text := d ->> 'alvo_tipo';
  alvo text := nullif(btrim(d ->> 'alvo_id'), '');
  qtd integer;
  v_ate date;
  ufs text[];
  antes jsonb;
  id_meta uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if jsonb_typeof(d) <> 'object' or coalesce(tipo, '') not in ('campanha', 'regiao', 'municipio', 'pessoa') then
    perform erro('alvo_invalido', 'Escolha o alvo da meta: campanha, região, município ou pessoa.');
  end if;
  begin
    qtd := (d ->> 'pessoas')::integer;
    v_ate := nullif(d ->> 'ate', '')::date;
  exception when invalid_text_representation or numeric_value_out_of_range or invalid_datetime_format
                 or datetime_field_overflow then
    perform erro('meta_invalida', 'Informe a meta em pessoas (número inteiro maior que 0) e a data no formato AAAA-MM-DD.');
  end;
  if qtd is null or qtd <= 0 then
    perform erro('meta_invalida', 'Informe a meta em pessoas (número inteiro maior que 0) e a data no formato AAAA-MM-DD.');
  end if;

  if tipo = 'campanha' then
    if alvo is not null then
      perform erro('alvo_invalido', 'A meta da campanha não leva alvo_id.');
    end if;
    select jsonb_build_object('pessoas', meta_pessoas, 'ate', meta_ate) into antes from campanha where id = c.campanha_id;
    update campanha set meta_pessoas = qtd, meta_ate = v_ate where id = c.campanha_id;
    id_meta := c.campanha_id;
  else
    if tipo = 'regiao' then
      if not exists (select 1 from regiao where id::text = alvo and campanha_id = c.campanha_id) then
        perform erro('alvo_invalido', 'Esta região não é da campanha.');
      end if;
    elsif tipo = 'municipio' then
      select campanha.ufs into ufs from campanha where id = c.campanha_id;
      if not exists (select 1 from municipio m where m.cod_ibge = alvo and (cardinality(ufs) = 0 or m.uf = any (ufs))) then
        perform erro('alvo_invalido', 'Este município não existe ou fica fora da área da candidatura.');
      end if;
    else
      begin
        perform exigir_escopo(c, alvo::uuid);
      exception when invalid_text_representation then
        perform erro('alvo_invalido', 'Escolha a pessoa na lista.');
      end;
    end if;
    select jsonb_build_object('pessoas', m.pessoas, 'ate', m.ate), m.id into antes, id_meta
      from meta m
     where m.campanha_id = c.campanha_id and m.alvo_tipo = tipo and m.alvo_id = alvo and m.removido_em is null
       for update;
    if id_meta is null then
      insert into meta (campanha_id, alvo_tipo, alvo_id, pessoas, ate, criado_por)
      values (c.campanha_id, tipo, alvo, qtd, v_ate, c.membro_id) returning id into id_meta;
    else
      update meta set pessoas = qtd, ate = v_ate where id = id_meta;
    end if;
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'meta_gravar', 'meta', id_meta::text,
                  jsonb_build_object('alvo_tipo', tipo, 'alvo_id', alvo, 'pessoas', qtd, 'ate', v_ate, 'antes', antes));
  return jsonb_build_object('meta', id_meta, 'alvo_tipo', tipo, 'alvo_id', alvo, 'pessoas', qtd, 'ate', v_ate);
end $$;

-- Tira a meta. p_meta é o id de meta_listar (na meta da campanha, o id da campanha).
create or replace function multiplica.meta_tirar(p_acesso uuid, p_meta uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  m meta;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if p_meta = c.campanha_id then
    if not exists (select 1 from campanha where id = c.campanha_id and meta_pessoas is not null) then
      perform erro('meta_nao_existe', 'Esta meta não existe na campanha.');
    end if;
    update campanha set meta_pessoas = null, meta_ate = null where id = c.campanha_id;
    perform auditar(c.membro_id, c.campanha_id, null, 'meta_tirar', 'meta', p_meta::text, jsonb_build_object('alvo_tipo', 'campanha'));
  else
    update meta set removido_em = now()
     where id = p_meta and campanha_id = c.campanha_id and removido_em is null
    returning * into m;
    if m.id is null then
      perform erro('meta_nao_existe', 'Esta meta não existe na campanha.');
    end if;
    perform auditar(c.membro_id, c.campanha_id, null, 'meta_tirar', 'meta', p_meta::text,
                    jsonb_build_object('alvo_tipo', m.alvo_tipo, 'alvo_id', m.alvo_id, 'pessoas', m.pessoas));
  end if;
  return jsonb_build_object('meta', p_meta, 'removida', true);
end $$;

-- ---------- regiões ----------
-- Cada região traz a meta vigente (ou nula), o número atual pela conta única e o filtro que abre a lista.
create or replace function multiplica.regiao_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'nome', r.nome, 'nivel', r.nivel, 'pai', r.pai, 'cor', r.cor,
             'municipios', (select coalesce(jsonb_agg(jsonb_build_object('cod', rm.municipio_cod, 'excecao', rm.excecao)), '[]')
                              from regiao_municipio rm where rm.regiao_id = r.id),
             'pessoas', x.atual,
             'atual', x.atual,
             'meta', (select jsonb_build_object('id', m.id, 'pessoas', m.pessoas, 'ate', m.ate)
                        from meta m where m.campanha_id = r.campanha_id and m.alvo_tipo = 'regiao'
                         and m.alvo_id = r.id::text and m.removido_em is null),
             'filtro', meta_filtro('regiao', r.id::text))
           order by r.nivel, r.nome)
      from regiao r
      -- offset 0: o banco não achata a subconsulta e conta 1 vez por região, não 1 vez por chave da saída.
      cross join lateral (select metrica_valor(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, 'rede_total',
                                               jsonb_build_object('regiao', r.id)) as atual offset 0) x
     where r.campanha_id = c.campanha_id), '[]'::jsonb);
end $$;

revoke execute on function multiplica.meta_filtro(text, text) from public, anon, authenticated;
revoke execute on function multiplica.meta_listar(uuid) from public;
revoke execute on function multiplica.meta_gravar(uuid, jsonb) from public;
revoke execute on function multiplica.meta_tirar(uuid, uuid) from public;
