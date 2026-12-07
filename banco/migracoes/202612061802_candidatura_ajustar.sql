-- Multiplica 28: a organização e a plataforma mudam partido, cargo, UF, município e número da candidatura. Onda A5.
-- candidatura_gravar (interna) é a regra única: as mesmas validações da criação (partido da lista, cargo, UFs, município
-- pelo gatilho campanha_regras, número de 2 a 5 dígitos) e a regra do Partido (só candidatura do próprio partido).
-- organizacao_candidatura_ajustar: Acesso total da organização com edição, numa candidatura ativa dela. A Frente não vê
-- partido nem número, e por isso também não muda os 2 (campo_nao_editavel); a saída para ela não traz nenhum dos 2.
-- A plataforma usa a função que já existia, plataforma_candidatura_mudar, que passa a aceitar os mesmos 5 campos.
-- historico_listar: para conta da Frente, o detalhe sai sem partido e sem número (detalhe_sem_partido).

create or replace function multiplica.candidatura_gravar(p_campanha uuid, p_dados jsonb, p_frente boolean)
returns jsonb language plpgsql
set search_path = multiplica, extensions, pg_temp
as $$
declare
  d jsonb := coalesce(p_dados, '{}');
  ca campanha;
  nova campanha;
  k text;
  v_partido text;
  v_cargo text;
  v_ufs text[];
  v_mun text;
  v_numero text;
  sigla_partido text;
  antes jsonb;
  depois jsonb;
begin
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados da candidatura.');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('partido_sigla', 'cargo', 'ufs', 'municipio', 'numero') then
      perform erro('campo_nao_editavel', 'Aqui mudam só partido, cargo, UF, município e número. Este dado não muda aqui: ' || k || '.');
    elsif p_frente and k in ('partido_sigla', 'numero') then
      perform erro('campo_nao_editavel', 'A Frente não vê nem muda partido e número. Peça a mudança à plataforma.');
    end if;
  end loop;
  select * into ca from campanha where id = p_campanha for update;
  if ca.id is null then
    perform erro('campanha_nao_existe', 'Esta candidatura não existe.');
  end if;
  v_partido := ca.partido_sigla;
  v_cargo := ca.cargo;
  v_ufs := ca.ufs;
  v_mun := ca.municipio_cod;
  v_numero := ca.numero;
  if d ? 'partido_sigla' then
    v_partido := nullif(upper(btrim(coalesce(d ->> 'partido_sigla', ''))), '');
    if v_partido is not null and not exists (select 1 from partido where sigla = v_partido) then
      perform erro('partido_invalido', 'Escolha o partido na lista.');
    end if;
  end if;
  if d ? 'cargo' then
    v_cargo := d ->> 'cargo';
  end if;
  if d ? 'ufs' then
    if jsonb_typeof(d -> 'ufs') <> 'array' or exists (select 1 from jsonb_array_elements(d -> 'ufs') x where jsonb_typeof(x) <> 'string') then
      perform erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
    end if;
    v_ufs := array(select upper(btrim(x)) from jsonb_array_elements_text(d -> 'ufs') x);
  end if;
  if d ? 'municipio' then
    v_mun := nullif(btrim(coalesce(d ->> 'municipio', '')), '');
  end if;
  if d ? 'numero' then
    v_numero := nullif(btrim(coalesce(d ->> 'numero', '')), '');
  end if;
  -- O Partido só reúne candidatura do próprio partido (a mesma regra de organizacao_campanha_regras).
  select o.partido_sigla into sigla_partido
    from organizacao_campanha oc join organizacao o on o.id = oc.organizacao_id
   where oc.campanha_id = ca.id and oc.situacao = 'ativa' and o.tipo = 'partido'
   limit 1;
  if sigla_partido is not null and v_partido is distinct from sigla_partido then
    perform erro('partido_diferente', 'O Partido só reúne candidaturas do próprio partido.');
  end if;
  begin
    update campanha set partido_sigla = v_partido, cargo = v_cargo, ufs = v_ufs, municipio_cod = v_mun, numero = v_numero
     where id = ca.id
     returning * into nova;
  exception
    when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation then
      perform erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
  end;
  antes := jsonb_build_object('partido_sigla', ca.partido_sigla, 'cargo', ca.cargo, 'ufs', to_jsonb(ca.ufs),
                              'municipio', ca.municipio_cod, 'numero', ca.numero);
  depois := jsonb_build_object('partido_sigla', nova.partido_sigla, 'cargo', nova.cargo, 'ufs', to_jsonb(nova.ufs),
                               'municipio', nova.municipio_cod, 'numero', nova.numero);
  -- Só o que mudou.
  select coalesce(jsonb_object_agg(a.key, a.value), '{}'), coalesce(jsonb_object_agg(a.key, depois -> a.key), '{}')
    into antes, depois
    from jsonb_each(antes) a
   where a.value is distinct from depois -> a.key;
  return jsonb_build_object('antes', antes, 'depois', depois, 'campanha', to_jsonb(nova));
end $$;

-- Detalhe do histórico sem partido e sem número, para conta da Frente.
create or replace function multiplica.detalhe_sem_partido(p jsonb)
returns jsonb language sql immutable
set search_path = multiplica, pg_temp
as $$
  select case when jsonb_typeof(p) = 'object' then
           (p - array['partido_sigla', 'partido', 'numero'])
           || case when jsonb_typeof(p -> 'antes') = 'object'
                   then jsonb_build_object('antes', (p -> 'antes') - array['partido_sigla', 'partido', 'numero']) else '{}' end
           || case when jsonb_typeof(p -> 'depois') = 'object'
                   then jsonb_build_object('depois', (p -> 'depois') - array['partido_sigla', 'partido', 'numero']) else '{}' end
         else p end
$$;

-- A organização muda dados de uma candidatura ativa dela. Grava no histórico da candidatura o antes e o depois.
create or replace function multiplica.organizacao_candidatura_ajustar(p_acesso uuid, p_campanha uuid, p_dados jsonb)
returns jsonb language plpgsql security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  o organizacao;
  frente boolean;
  r jsonb;
  nova campanha;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  perform exigir_campanha_da_organizacao(c, p_campanha);
  select * into o from organizacao where id = c.organizacao_id;
  frente := o.tipo = 'frente';
  r := candidatura_gravar(p_campanha, p_dados, frente);
  nova := jsonb_populate_record(null::campanha, r -> 'campanha');
  if r -> 'antes' <> '{}' then
    perform auditar(c.membro_id, nova.id, o.id, 'organizacao_candidatura_ajustar', 'campanha', nova.id::text,
                    jsonb_build_object('antes', r -> 'antes', 'depois', r -> 'depois'));
  end if;
  return jsonb_build_object(
    'campanha_id', nova.id,
    'candidatura', apresentacao(null, o.id, nova.id) -> 'candidatura',
    'dados', jsonb_strip_nulls(jsonb_build_object(
               'cargo', nova.cargo, 'ufs', to_jsonb(nova.ufs), 'municipio', nova.municipio_cod,
               'numero', case when not frente then nova.numero end,
               'partido_sigla', case when not frente then nova.partido_sigla end)),
    'editaveis', case when frente then jsonb_build_array('cargo', 'ufs', 'municipio')
                      else jsonb_build_array('partido_sigla', 'cargo', 'ufs', 'municipio', 'numero') end);
end $$;

-- A plataforma: a função que já existia passa a aceitar partido, cargo, UF, município e número.
create or replace function multiplica.plataforma_candidatura_mudar(p_campanha uuid, p_dados jsonb)
returns jsonb language plpgsql security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  d jsonb := coalesce(p_dados, '{}');
  ca campanha;
  r jsonb := jsonb_build_object('antes', '{}'::jsonb);
begin
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira o nome, o nome de urna e a situação: ativa, suspensa ou encerrada.');
  end if;
  if not exists (select 1 from campanha where id = p_campanha) then
    perform erro('campanha_nao_existe', 'Esta candidatura não existe.');
  end if;
  if d ?| array['partido_sigla', 'cargo', 'ufs', 'municipio', 'numero'] then
    r := candidatura_gravar(p_campanha, (select jsonb_object_agg(e.key, e.value) from jsonb_each(d) e
                                          where e.key in ('partido_sigla', 'cargo', 'ufs', 'municipio', 'numero')), false);
  end if;
  begin
    update campanha set nome = coalesce(nullif(btrim(d ->> 'nome'), ''), nome),
                        nome_urna = coalesce(nullif(btrim(d ->> 'nome_urna'), ''), nome_urna),
                        situacao = coalesce(nullif(d ->> 'situacao', ''), situacao)
     where id = p_campanha returning * into ca;
  exception when check_violation then
    perform erro('dados_invalidos', 'Confira o nome, o nome de urna e a situação: ativa, suspensa ou encerrada.');
  end;
  perform auditar_conta(u, 'plataforma_candidatura_mudar', null,
                        d || case when r -> 'antes' <> '{}' then jsonb_build_object('antes', r -> 'antes', 'depois', r -> 'depois')
                                  else '{}'::jsonb end, null, ca.id, null);
  return jsonb_build_object('campanha_id', ca.id, 'nome_urna', ca.nome_urna, 'situacao', ca.situacao,
                            'cargo', ca.cargo, 'ufs', to_jsonb(ca.ufs), 'municipio', ca.municipio_cod,
                            'numero', ca.numero, 'partido_sigla', ca.partido_sigla);
end $$;

CREATE OR REPLACE FUNCTION multiplica.historico_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  frente boolean;
begin
  perform exigir(c, 'acesso_total');
  -- Conta da Frente (pela organização ou pela candidatura que ela abre): o detalhe sai sem partido e sem número.
  frente := exists (select 1 from organizacao o where o.id = coalesce(c.via_organizacao, c.organizacao_id) and o.tipo = 'frente');
  return (
    with h as (
      select a.* from auditoria a
       where (c.campanha_id is not null and a.campanha_id = c.campanha_id
              or c.organizacao_id is not null and a.organizacao_id = c.organizacao_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando,
                   'quem', coalesce((select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select co.email from conta co where co.id = x.conta_id)),
                   'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id)),
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id,
                   'detalhe', case when frente then detalhe_sem_partido(x.detalhe) else x.detalhe end) order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $function$
;
