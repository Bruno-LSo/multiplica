-- Migração 84 (onda B19), de acréscimo. O ano da eleição passa a mudar em "Mudar dados".
-- candidatura_gravar é a regra única: aceita eleicao_ano, do ano de hoje a 8 anos à frente (ano_invalido fora disso).
-- Quem muda é quem já mudava o cargo: Acesso total da organização com edição, também na Frente, e a plataforma.
-- A troca entra na auditoria com o antes e o depois. plataforma_resumo passa a trazer o ano, para a janela mostrar o atual.
-- Nenhuma função nova, nenhuma permissão muda e nenhuma candidatura muda aqui.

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
  v_ano smallint;
  ano_hoje integer := extract(year from dia_br(now()));
  sigla_partido text;
  antes jsonb;
  depois jsonb;
begin
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados da candidatura.');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('partido_sigla', 'cargo', 'ufs', 'municipio', 'numero', 'eleicao_ano') then
      perform erro('campo_nao_editavel', 'Aqui mudam só partido, cargo, ano da eleição, UF, município e número. Este dado não muda aqui: ' || k || '.');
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
  v_ano := ca.eleicao_ano;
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
  -- Do ano de hoje a 8 anos à frente. Trocar só o cargo não troca o ano: a tela sugere, e a pessoa decide.
  if d ? 'eleicao_ano' then
    if not (case when d ->> 'eleicao_ano' ~ '^[0-9]{4}$' then (d ->> 'eleicao_ano')::integer between ano_hoje and ano_hoje + 8 else false end) then
      perform erro('ano_invalido', format('O ano da eleição vai de %s a %s.', ano_hoje, ano_hoje + 8));
    end if;
    v_ano := (d ->> 'eleicao_ano')::smallint;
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
    update campanha set partido_sigla = v_partido, cargo = v_cargo, ufs = v_ufs, municipio_cod = v_mun, numero = v_numero,
                        eleicao_ano = v_ano
     where id = ca.id
     returning * into nova;
  exception
    when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation then
      perform erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
  end;
  antes := jsonb_build_object('partido_sigla', ca.partido_sigla, 'cargo', ca.cargo, 'ufs', to_jsonb(ca.ufs),
                              'municipio', ca.municipio_cod, 'numero', ca.numero, 'eleicao_ano', ca.eleicao_ano);
  depois := jsonb_build_object('partido_sigla', nova.partido_sigla, 'cargo', nova.cargo, 'ufs', to_jsonb(nova.ufs),
                               'municipio', nova.municipio_cod, 'numero', nova.numero, 'eleicao_ano', nova.eleicao_ano);
  -- Só o que mudou.
  select coalesce(jsonb_object_agg(a.key, a.value), '{}'), coalesce(jsonb_object_agg(a.key, depois -> a.key), '{}')
    into antes, depois
    from jsonb_each(antes) a
   where a.value is distinct from depois -> a.key;
  return jsonb_build_object('antes', antes, 'depois', depois, 'campanha', to_jsonb(nova));
end $$;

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
               'cargo', nova.cargo, 'ufs', to_jsonb(nova.ufs), 'municipio', nova.municipio_cod, 'eleicao_ano', nova.eleicao_ano,
               'numero', case when not frente then nova.numero end,
               'partido_sigla', case when not frente then nova.partido_sigla end)),
    'editaveis', case when frente then jsonb_build_array('cargo', 'ufs', 'municipio', 'eleicao_ano')
                      else jsonb_build_array('partido_sigla', 'cargo', 'ufs', 'municipio', 'numero', 'eleicao_ano') end);
end $$;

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
  if d ?| array['partido_sigla', 'cargo', 'ufs', 'municipio', 'numero', 'eleicao_ano'] then
    r := candidatura_gravar(p_campanha, (select jsonb_object_agg(e.key, e.value) from jsonb_each(d) e
                                          where e.key in ('partido_sigla', 'cargo', 'ufs', 'municipio', 'numero', 'eleicao_ano')), false);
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
                            'numero', ca.numero, 'partido_sigla', ca.partido_sigla,
                            'eleicao_ano', ca.eleicao_ano);
end $$;

create or replace function multiplica.plataforma_candidatura_json(p_campanha uuid)
returns jsonb language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select jsonb_build_object('campanha_id', ca.id, 'nome_urna', ca.nome_urna, 'cargo', (select nome from cargo where chave = ca.cargo),
                            'eleicao_ano', ca.eleicao_ano, 'slug', ca.slug, 'situacao', ca.situacao,
                            'numeros', numeros(ca.id, null, null, null, 'organizacao'))
    from campanha ca where ca.id = p_campanha
$$;

notify pgrst, 'reload schema';
