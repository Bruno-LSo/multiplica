-- Migração 85 (onda B20), de acréscimo. A criação e "Mudar dados" aceitam a mesma faixa de ano da eleição.
-- eleicao_faixa é o único lugar da faixa: do ano de hoje, no horário de Brasília, a 8 anos à frente.
-- eleicao_ano_ler confere o ano pedido e recusa com ano_invalido. candidatura_gravar e organizacao_candidatura_criar a usam.
-- listas_cadastro manda a faixa para a tela. A criação aceitava de 2024 a 2100.
-- As 2 funções novas são internas. Nenhuma permissão muda. Candidatura que já existe não muda.

create function multiplica.eleicao_faixa(out de integer, out ate integer)
language sql stable
set search_path = multiplica, pg_temp
as $$
  select a.hoje, a.hoje + 8 from (select extract(year from dia_br(now()))::integer as hoje) a
$$;
revoke execute on function multiplica.eleicao_faixa() from public, anon, authenticated;

create function multiplica.eleicao_ano_ler(p_ano text)
returns smallint language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  f record;
begin
  select * into f from eleicao_faixa();
  if p_ano ~ '^[0-9]{4}$' and p_ano::integer between f.de and f.ate then
    return p_ano::smallint;
  end if;
  perform erro('ano_invalido', format('O ano da eleição vai de %s a %s.', f.de, f.ate));
end $$;
revoke execute on function multiplica.eleicao_ano_ler(text) from public, anon, authenticated;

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
  -- Trocar só o cargo não troca o ano: a tela sugere, e a pessoa decide.
  if d ? 'eleicao_ano' then
    v_ano := eleicao_ano_ler(d ->> 'eleicao_ano');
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

CREATE OR REPLACE FUNCTION multiplica.organizacao_candidatura_criar(p_acesso uuid, p_dados jsonb, p_admin_nome text, p_admin_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  o organizacao;
  ca campanha;
  g record;
  novo uuid;
  v_ano smallint;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados da candidatura.');
  end if;
  select * into o from organizacao where id = c.organizacao_id;
  -- Sem ano informado, vale a próxima eleição do cargo.
  v_ano := case when d ->> 'eleicao_ano' is null then eleicao_proxima(d ->> 'cargo') else eleicao_ano_ler(d ->> 'eleicao_ano') end;
  begin
    insert into campanha (nome, nome_urna, cargo, numero, partido_sigla, eleicao_ano, ufs, municipio_cod, slug,
                          meta_pessoas, campos_cadastro)
    values (btrim(d ->> 'nome'), btrim(d ->> 'nome_urna'), d ->> 'cargo', nullif(btrim(d ->> 'numero'), ''),
            coalesce(o.partido_sigla, nullif(upper(btrim(d ->> 'partido_sigla')), '')),
            v_ano,
            case when jsonb_typeof(d -> 'ufs') = 'array' then array(select jsonb_array_elements_text(d -> 'ufs')) else '{}' end,
            nullif(btrim(d ->> 'municipio'), ''), d ->> 'slug', (d ->> 'meta_pessoas')::integer,
            case when jsonb_typeof(d -> 'campos_cadastro') = 'array'
                 then array(select jsonb_array_elements_text(d -> 'campos_cadastro')) else '{}' end)
    returning * into ca;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este final do link já está em uso. Escolha outro.');
    when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation
         or numeric_value_out_of_range then
      perform erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
  end;
  insert into organizacao_campanha (organizacao_id, campanha_id) values (o.id, ca.id);
  select * into g from conta_garantir(p_admin_nome, p_admin_email, c.conta_id, c.membro_id, ca.id, o.id);
  insert into membro (usuario, campanha_id, perfil_id, criado_por)
  values (g.conta_id, ca.id, (select id from perfil where campanha_id = ca.id and tipo = 'acesso_total' and fixo), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, ca.id, o.id, 'organizacao_candidatura_criar', 'campanha', ca.id::text,
                  jsonb_build_object('nome_urna', ca.nome_urna, 'cargo', ca.cargo, 'conta', g.conta_id,
                                     'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('campanha_id', ca.id, 'slug', ca.slug, 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.listas_cadastro()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  if not limite('listas_cadastro', 60) then
    return falha_muitas();
  end if;
  return jsonb_build_object(
    'ok', true,
    'paises', (select jsonb_agg(jsonb_build_object('iso2', iso2, 'nome', nome, 'ddi', ddi) order by ordem, nome) from pais),
    'ddds', (select jsonb_agg(jsonb_build_object('ddd', ddd, 'uf', uf) order by ddd) from ddd),
    'ufs', (select jsonb_agg(jsonb_build_object('sigla', sigla, 'nome', nome) order by nome) from uf),
    'redes', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome, 'prefixo', prefixo, 'dica', dica,
                                                  'exemplo', exemplo, 'regra', regra_texto) order by ordem)
                from rede_social where ativa),
    'segmentos', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome) order by ordem) from segmento),
    'filtra_segmento', true,
    -- Ano da próxima eleição de cada cargo: a tela mostra este valor e deixa trocar.
    'eleicoes', (select jsonb_object_agg(chave, eleicao_proxima(chave)) from cargo),
    -- Anos que a criação e Mudar dados aceitam.
    'eleicao_faixa', (select to_jsonb(f) from eleicao_faixa() f),
    -- Valores do filtro consentimento da Rede.
    'autorizacoes', jsonb_build_array(jsonb_build_object('chave', 'mensagens', 'nome', 'Autorizou'),
                                      jsonb_build_object('chave', 'sem_mensagens', 'nome', 'Não autorizou')));
end $function$;

notify pgrst, 'reload schema';
