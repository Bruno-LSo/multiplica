-- Multiplica 23: Simular votos (onda D das telas). Funções sobre aliado e cenario, criadas na migração 07.
-- O banco guarda as entradas do cenário (parametros). A conta é uma função única, cenario_conta, com a regra do
-- protótipo (app/js/telas2.js: CIC.distribuir, cenQuociente, cenAliancas, cenDobradinha, cenMeta), em ponto
-- flutuante como o JavaScript e com o arredondamento do Math.round (metade para cima).
-- O banco não tem votos por partido, por município nem eleitorado: o cenário recebe esses números digitados.
-- Quem vê: perfil com o destino "simular". Quem grava: o mesmo perfil com edição. Nada se apaga: removido_em.

alter table multiplica.aliado add column removido_em timestamptz;
alter table multiplica.cenario add column mudado_em timestamptz;
alter table multiplica.cenario add column removido_em timestamptz;
create index aliado_campanha_idx on multiplica.aliado (campanha_id) where removido_em is null;
create index cenario_campanha_idx on multiplica.cenario (campanha_id) where removido_em is null;

-- Exige o destino "simular" e, para gravar, a edição.
create or replace function multiplica.exigir_simular(c multiplica.contexto, p_gravar boolean)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  perform exigir(c, 'campanha');
  if not ('simular' = any (coalesce(c.destinos, '{}'))) then
    perform erro('sem_permissao', 'Seu perfil não abre Simular votos.');
  end if;
  if p_gravar then
    perform exigir(c, 'editar');
  end if;
end $$;

-- Math.round do JavaScript: metade para cima.
create or replace function multiplica.arredonda_js(x double precision)
returns bigint language sql immutable parallel safe
set search_path = pg_catalog
as $$ select floor(x + 0.5)::bigint $$;

-- CIC.distribuir: quociente eleitoral, cadeiras pelo quociente partidário, sobras pela maior média entre quem tem
-- 80% do quociente e, se ainda sobrar vaga, entre todos. Empate: a primeira da lista.
create or replace function multiplica.quociente_distribuir(p_votos bigint[], p_vagas integer)
returns jsonb language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  n integer := cardinality(p_votos);
  validos bigint := 0;
  qe_bruto double precision;
  qe bigint;
  qp integer[] := '{}';
  sobra integer[] := '{}';
  livres integer;
  i integer;
  melhor integer;
  m double precision;
  mb double precision;
begin
  for i in 1..n loop
    validos := validos + p_votos[i];
  end loop;
  qe_bruto := validos::double precision / p_vagas;
  qe := greatest(1, case when qe_bruto - floor(qe_bruto) > 0.5 then ceil(qe_bruto) else floor(qe_bruto) end)::bigint;
  for i in 1..n loop
    qp := qp || floor(p_votos[i]::double precision / qe)::integer;
    sobra := sobra || 0;
  end loop;
  livres := p_vagas;
  for i in 1..n loop
    livres := livres - qp[i];
  end loop;
  -- Sobras entre quem tem 80% do quociente.
  while livres > 0 loop
    melhor := null;
    for i in 1..n loop
      if p_votos[i] >= 0.8 * qe then
        m := p_votos[i]::double precision / (qp[i] + sobra[i] + 1);
        if melhor is null or m > mb then
          melhor := i; mb := m;
        end if;
      end if;
    end loop;
    exit when melhor is null;
    sobra[melhor] := sobra[melhor] + 1;
    livres := livres - 1;
  end loop;
  -- Vaga que ainda sobra: entre todos.
  while livres > 0 loop
    melhor := null;
    for i in 1..n loop
      m := p_votos[i]::double precision / (qp[i] + sobra[i] + 1);
      if melhor is null or m > mb then
        melhor := i; mb := m;
      end if;
    end loop;
    sobra[melhor] := sobra[melhor] + 1;
    livres := livres - 1;
  end loop;
  return jsonb_build_object('validos', validos, 'qe', qe, 'qp', to_jsonb(qp), 'sobra', to_jsonb(sobra));
end $$;

-- Inteiro maior ou igual a p_min, lido do JSON. Fora disso, cenario_invalido com o texto dado.
create or replace function multiplica.cenario_inteiro(p_valor jsonb, p_min bigint, p_texto text)
returns bigint language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  v numeric;
begin
  if p_valor is null or jsonb_typeof(p_valor) <> 'number' then
    perform erro('cenario_invalido', p_texto);
  end if;
  v := (p_valor #>> '{}')::numeric;
  if v <> trunc(v) or v < p_min or v > 1000000000000 then
    perform erro('cenario_invalido', p_texto);
  end if;
  return v::bigint;
end $$;

-- Número entre p_min e p_max (aceita fração). Ausente: p_padrao.
create or replace function multiplica.cenario_numero(p_valor jsonb, p_min numeric, p_max numeric, p_padrao numeric, p_texto text)
returns double precision language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  v numeric;
begin
  if p_valor is null or p_valor = 'null'::jsonb then
    return p_padrao;
  end if;
  if jsonb_typeof(p_valor) <> 'number' then
    perform erro('cenario_invalido', p_texto);
  end if;
  v := (p_valor #>> '{}')::numeric;
  if v < p_min or v > p_max then
    perform erro('cenario_invalido', p_texto);
  end if;
  return v::double precision;
end $$;

-- A conta única do cenário. Não grava. Erro cenario_invalido com o texto do que falta.
create or replace function multiplica.cenario_conta(c multiplica.contexto, p_tipo text, p_parametros jsonb)
returns jsonb language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  par jsonb := coalesce(p_parametros, '{}');
  reg uuid := ctx_regiao(c);
  -- quociente
  vagas integer;
  nossa integer;
  nomes text[] := '{}';
  votos bigint[] := '{}';
  d jsonb;
  d2 jsonb;
  validos bigint;
  qe bigint;
  tot integer;
  alvo integer;
  lo bigint;
  hi bigint;
  meio bigint;
  falta bigint;
  testes bigint[];
  -- alianças
  tx_forte double precision;
  tx_media double precision;
  tx_fraca double precision;
  -- dobradinha e meta
  tx double precision;
  sa double precision;
  sb double precision;
  vpc double precision;
  cpl double precision;
  meta_votos bigint;
  e jsonb;
  i integer;
  ok boolean;
begin
  if jsonb_typeof(par) <> 'object' then
    perform erro('cenario_invalido', 'As entradas do cenário vêm em formato inválido.');
  end if;

  if p_tipo = 'quociente' then
    vagas := cenario_inteiro(par -> 'vagas', 1, 'Informe as vagas em disputa: número inteiro, 1 ou mais.');
    if jsonb_typeof(par -> 'listas') <> 'array' or jsonb_array_length(par -> 'listas') = 0
       or jsonb_array_length(par -> 'listas') > 60 then
      perform erro('cenario_invalido', 'Informe de 1 a 60 partidos ou federações, cada um com nome e votos.');
    end if;
    for e in select x from jsonb_array_elements(par -> 'listas') x loop
      if jsonb_typeof(e) <> 'object' or length(btrim(coalesce(e ->> 'nome', ''))) not between 1 and 80 then
        perform erro('cenario_invalido', 'Cada partido ou federação tem nome de 1 a 80 caracteres.');
      end if;
      nomes := nomes || btrim(e ->> 'nome');
      votos := votos || cenario_inteiro(e -> 'votos', 0, 'Os votos de cada partido ou federação são número inteiro, 0 ou mais.');
    end loop;
    nossa := coalesce(cenario_inteiro(coalesce(par -> 'nossa', '0'::jsonb), 0, 'Escolha o seu partido na lista.'), 0);
    if nossa >= cardinality(votos) then
      perform erro('cenario_invalido', 'Escolha o seu partido na lista.');
    end if;
    d := quociente_distribuir(votos, vagas);
    validos := (d ->> 'validos')::bigint;
    if validos = 0 then
      perform erro('cenario_invalido', 'A soma dos votos tem de ser maior que 0.');
    end if;
    qe := (d ->> 'qe')::bigint;
    tot := (d -> 'qp' ->> nossa)::integer + (d -> 'sobra' ->> nossa)::integer;
    -- Votos que faltam para a próxima cadeira: busca binária entre 0 e 2 quocientes, como no protótipo.
    alvo := tot + 1;
    lo := 0;
    hi := qe * 2;
    testes := votos;
    testes[nossa + 1] := votos[nossa + 1] + hi;
    d2 := quociente_distribuir(testes, vagas);
    if (d2 -> 'qp' ->> nossa)::integer + (d2 -> 'sobra' ->> nossa)::integer >= alvo then
      while hi - lo > 1 loop
        meio := (lo + hi) / 2;
        testes[nossa + 1] := votos[nossa + 1] + meio;
        d2 := quociente_distribuir(testes, vagas);
        if (d2 -> 'qp' ->> nossa)::integer + (d2 -> 'sobra' ->> nossa)::integer >= alvo then
          hi := meio;
        else
          lo := meio;
        end if;
      end loop;
      falta := hi;
    end if;
    return jsonb_build_object(
      'tipo', 'quociente',
      'vagas', vagas,
      'validos', validos,
      'quociente', qe,
      'corte_sobras', ceil(qe * 0.8)::bigint,
      'nossa', nossa,
      'nossa_cadeiras', tot,
      'proxima_cadeira', tot + 1,
      'falta_proxima', falta,
      'listas', (select jsonb_agg(jsonb_build_object(
                          'nome', nomes[k], 'votos', votos[k],
                          'parte', votos[k]::double precision / validos * 100,
                          'pelo_quociente', (d -> 'qp' ->> (k - 1))::integer,
                          'pelas_sobras', (d -> 'sobra' ->> (k - 1))::integer,
                          'cadeiras', (d -> 'qp' ->> (k - 1))::integer + (d -> 'sobra' ->> (k - 1))::integer,
                          'abaixo_80', votos[k] < 0.8 * qe) order by k)
                   from generate_subscripts(votos, 1) k));

  elsif p_tipo = 'aliancas' then
    if par ? 'taxas' and jsonb_typeof(par -> 'taxas') <> 'object' then
      perform erro('cenario_invalido', 'Informe as taxas de transferência de 0 a 100.');
    end if;
    tx_forte := cenario_numero(par -> 'taxas' -> 'forte', 0, 100, 25, 'Informe as taxas de transferência de 0 a 100.');
    tx_media := cenario_numero(par -> 'taxas' -> 'media', 0, 100, 15, 'Informe as taxas de transferência de 0 a 100.');
    tx_fraca := cenario_numero(par -> 'taxas' -> 'fraca', 0, 100, 5, 'Informe as taxas de transferência de 0 a 100.');
    return (
      with a as (
        select al.*, mu.nome as municipio_nome, mu.uf,
               arredonda_js(al.base * case al.forca when 'forte' then tx_forte when 'media' then tx_media else tx_fraca end / 100) as esperado
          from aliado al left join municipio mu on mu.cod_ibge = al.municipio_cod
         where al.campanha_id = c.campanha_id and al.removido_em is null),
      g as (
        select r.id, r.nome, (select coalesce(sum(a.esperado), 0) from a
                                where a.municipio_cod in (select regiao_municipios(r.id))) as valor
          from regiao r where r.campanha_id = c.campanha_id and r.nivel = 0)
      select jsonb_build_object(
        'tipo', 'aliancas',
        'taxas', jsonb_build_object('forte', tx_forte, 'media', tx_media, 'fraca', tx_fraca),
        'total_esperado', (select coalesce(sum(esperado), 0) from a),
        'aliados_fortes', (select count(*) from a where forca = 'forte'),
        'base_somada', (select coalesce(sum(base), 0) from a),
        'aliados', (select coalesce(jsonb_agg(jsonb_build_object(
                             'id', a.id, 'nome', a.nome, 'cargo', a.cargo, 'municipio_cod', a.municipio_cod,
                             'municipio', a.municipio_nome, 'uf', a.uf, 'base', a.base, 'forca', a.forca,
                             'relacao', a.relacao, 'esperado', a.esperado) order by a.criado_em desc, a.id), '[]') from a),
        'por_regiao', (select coalesce(jsonb_agg(jsonb_build_object('regiao_id', g.id, 'nome', g.nome, 'valor', g.valor)
                                                 order by g.valor desc, g.nome), '[]') from g where g.valor <> 0)));

  elsif p_tipo = 'dobradinha' then
    tx := cenario_numero(par -> 'transferencia', 0, 100, 20, 'Informe a transferência de 0 a 100.');
    if par ? 'parceiro' and (jsonb_typeof(par -> 'parceiro') <> 'string' or length(par ->> 'parceiro') > 80) then
      perform erro('cenario_invalido', 'O nome da candidatura parceira tem até 80 caracteres.');
    end if;
    if jsonb_typeof(par -> 'municipios') <> 'array' or jsonb_array_length(par -> 'municipios') = 0
       or jsonb_array_length(par -> 'municipios') > 6000 then
      perform erro('cenario_invalido', 'Informe os votos de referência por município: código IBGE, nossos votos e votos do parceiro.');
    end if;
    i := 0;
    sa := 0;
    sb := 0;
    for e in select x from jsonb_array_elements(par -> 'municipios') x loop
      i := i + 1;
      if jsonb_typeof(e) <> 'object' or not exists (select 1 from municipio where cod_ibge = e ->> 'cod') then
        perform erro('cenario_invalido', 'Município fora da lista na linha ' || i || '.');
      end if;
      sa := sa + cenario_inteiro(e -> 'nossos', 0, 'Os votos são número inteiro, 0 ou mais (linha ' || i || ').');
      sb := sb + cenario_inteiro(e -> 'parceiro', 0, 'Os votos são número inteiro, 0 ou mais (linha ' || i || ').');
      if e ? 'eleitores' and e -> 'eleitores' <> 'null'::jsonb then
        perform cenario_inteiro(e -> 'eleitores', 1, 'Eleitores é número inteiro, 1 ou mais (linha ' || i || ').');
      end if;
    end loop;
    if (select count(distinct x ->> 'cod') from jsonb_array_elements(par -> 'municipios') x) <> i then
      perform erro('cenario_invalido', 'Cada município entra 1 vez só.');
    end if;
    if sa = 0 or sb = 0 then
      perform erro('cenario_invalido', 'A soma dos nossos votos e a soma dos votos do parceiro têm de ser maiores que 0.');
    end if;
    return (
      with m as (
        select o.ordem::integer as ordem, o.e ->> 'cod' as cod,
               ((o.e ->> 'nossos')::numeric)::bigint as nossos, ((o.e ->> 'parceiro')::numeric)::bigint as parceiro,
               case when o.e ? 'eleitores' and o.e -> 'eleitores' <> 'null'::jsonb
                    then ((o.e ->> 'eleitores')::numeric)::bigint end as eleitores
          from jsonb_array_elements(par -> 'municipios') with ordinality as o (e, ordem)),
      x as (
        select m.*, mu.nome, mu.uf,
               greatest(0, m.parceiro / sb - m.nossos / sa) * sb * (tx / 100) as g,
               m.nossos::double precision / m.eleitores as xa, m.parceiro::double precision / m.eleitores as xb
          from m join municipio mu on mu.cod_ibge = m.cod),
      est as (
        select count(*) as n, avg(xa) as ma, avg(xb) as mb, stddev_samp(xa) as da, stddev_samp(xb) as db,
               bool_and(eleitores is not null) as com_eleitores
          from x),
      reg0 as (
        select r.id, r.nome, arredonda_js((select coalesce(sum(x.g), 0) from x
                                             where x.cod in (select regiao_municipios(r.id)))) as valor
          from regiao r where r.campanha_id = c.campanha_id and r.nivel = 0)
      select jsonb_build_object(
        'tipo', 'dobradinha',
        'parceiro', par ->> 'parceiro',
        'transferencia', tx,
        'base_comum', (select sum(least(x.nossos / sa, x.parceiro / sb)) * 100 from x),
        -- Correlação de Pearson dos votos por eleitor, como no protótipo. Sem eleitorado de todos os municípios: nula.
        'correlacao', (select case when not est.com_eleitores then null
                                   when est.n < 2 or coalesce(est.ma, 0) = 0 or coalesce(est.da, 0) = 0 or coalesce(est.db, 0) = 0 then 0
                                   else (select sum((x.xa - est.ma) * (x.xb - est.mb)) from x) / ((est.n - 1) * est.da * est.db) end
                         from est),
        'ganho', (select arredonda_js(sum(x.g)) from x),
        'municipios_top', (select jsonb_agg(t.j order by t.g desc, t.ordem)
                             from (select jsonb_build_object('cod', x.cod, 'nome', x.nome, 'uf', x.uf, 'nossos', x.nossos,
                                                             'parceiro', x.parceiro, 'ganho', arredonda_js(x.g)) as j, x.g, x.ordem
                                     from x order by x.g desc, x.ordem limit 10) t),
        'por_regiao', (select coalesce(jsonb_agg(jsonb_build_object('regiao_id', r.id, 'nome', r.nome, 'valor', r.valor)
                                                 order by r.valor desc, r.nome), '[]') from reg0 r where r.valor <> 0)));

  elsif p_tipo = 'meta' then
    meta_votos := cenario_inteiro(par -> 'votos', 1, 'Informe a meta de votos: número inteiro, 1 ou mais.');
    vpc := cenario_numero(par -> 'votos_por_contato', 0.5, 1000, 3, 'Votos por contato vai de 0,5 a 1.000.');
    cpl := cenario_numero(par -> 'contatos_por_lideranca', 1, 100000, 40, 'Contatos por liderança vai de 1 a 100.000.');
    ok := par ? 'referencia' and par -> 'referencia' <> 'null'::jsonb;
    if ok then
      if jsonb_typeof(par -> 'referencia') <> 'array' or jsonb_array_length(par -> 'referencia') > 6000 then
        perform erro('cenario_invalido', 'Informe a votação de referência por município: código IBGE e votos.');
      end if;
      i := 0;
      for e in select x from jsonb_array_elements(par -> 'referencia') x loop
        i := i + 1;
        if jsonb_typeof(e) <> 'object' or not exists (select 1 from municipio where cod_ibge = e ->> 'cod') then
          perform erro('cenario_invalido', 'Município fora da lista na linha ' || i || '.');
        end if;
        perform cenario_inteiro(e -> 'votos', 0, 'Os votos são número inteiro, 0 ou mais (linha ' || i || ').');
      end loop;
      if (select count(distinct x ->> 'cod') from jsonb_array_elements(par -> 'referencia') x) <> i then
        perform erro('cenario_invalido', 'Cada município entra 1 vez só.');
      end if;
    end if;
    return (
      with f as (
        select x ->> 'cod' as cod, ((x ->> 'votos')::numeric)::bigint as votos
          from jsonb_array_elements(case when ok then par -> 'referencia' else '[]'::jsonb end) x),
      r0 as (
        select r.id, r.nome,
               (select coalesce(sum(f.votos), 0) from f where f.cod in (select regiao_municipios(r.id))) as ref,
               (select count(*) from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, jsonb_build_object('regiao', r.id)) y
                 where y.papel <> 'candidato') as cont,
               metrica_valor(c.campanha_id, c.raiz, reg, c.pessoa_id, 'liderancas', jsonb_build_object('regiao', r.id)) as lid
          from regiao r where r.campanha_id = c.campanha_id and r.nivel = 0),
      soma as (select coalesce(nullif(sum(ref), 0), 1) as s from r0),
      r1 as (
        select r0.*, case when ok then arredonda_js(meta_votos * r0.ref::double precision / soma.s) end as meta
          from r0, soma),
      r2 as (
        select r1.*, ceil(r1.meta / vpc)::bigint as pc from r1)
      select jsonb_build_object(
        'tipo', 'meta',
        'votos', meta_votos,
        'votos_por_contato', vpc,
        'contatos_por_lideranca', cpl,
        'referencia_informada', ok,
        'contatos_necessarios', ceil(meta_votos / vpc)::bigint,
        'contatos_hoje', (select count(*) from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') y
                           where y.papel <> 'candidato'),
        'liderancas_necessarias', ceil(meta_votos / vpc / cpl)::bigint,
        'liderancas_hoje', metrica_valor(c.campanha_id, c.raiz, reg, c.pessoa_id, 'liderancas'),
        'por_regiao', (select coalesce(jsonb_agg(jsonb_build_object(
                                 'regiao_id', r2.id, 'nome', r2.nome, 'meta', r2.meta,
                                 'contatos_meta', r2.pc, 'contatos_hoje', r2.cont,
                                 'falta', r2.pc - r2.cont,
                                 'liderancas_meta', ceil(r2.pc / cpl)::bigint, 'liderancas_hoje', r2.lid,
                                 'filtro', jsonb_build_object('regiao', r2.id))
                               order by r2.pc - r2.cont desc nulls last, r2.nome), '[]') from r2)));
  end if;
  perform erro('cenario_invalido', 'Escolha o tipo do cenário: quociente, aliancas, dobradinha ou meta.');
  return null;
end $$;

-- ---------- aliados ----------
create or replace function multiplica.aliado_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir_simular(c, false);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'cargo', a.cargo, 'municipio_cod', a.municipio_cod,
                                        'municipio', mu.nome, 'uf', mu.uf, 'base', a.base, 'forca', a.forca,
                                        'relacao', a.relacao, 'criado_em', a.criado_em)
                     order by a.criado_em desc, a.id)
      from aliado a left join municipio mu on mu.cod_ibge = a.municipio_cod
     where a.campanha_id = c.campanha_id and a.removido_em is null), '[]'::jsonb);
end $$;

-- Inclui ou muda um aliado. dados: id (para mudar), nome, cargo, municipio, base, forca (forte, media, fraca),
-- relacao (mesmo_partido, federacao, outro_partido, sem_partido).
create or replace function multiplica.aliado_gravar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  v_id uuid;
  v_nome text;
  v_cargo text;
  v_mun text;
  v_base bigint;
  v_forca text;
  ufs text[];
begin
  perform exigir_simular(c, true);
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados do aliado.');
  end if;
  begin
    v_id := nullif(d ->> 'id', '')::uuid;
  exception when invalid_text_representation then
    perform erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
  end;
  if v_id is not null and not exists (select 1 from aliado where id = v_id and campanha_id = c.campanha_id and removido_em is null) then
    perform erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
  end if;
  v_nome := regexp_replace(btrim(coalesce(d ->> 'nome', '')), '\s+', ' ', 'g');
  v_cargo := nullif(regexp_replace(btrim(coalesce(d ->> 'cargo', '')), '\s+', ' ', 'g'), '');
  v_mun := nullif(btrim(coalesce(d ->> 'municipio', '')), '');
  v_forca := replace(lower(btrim(coalesce(d ->> 'forca', ''))), 'média', 'media');
  if length(v_nome) not between 3 and 80 or coalesce(length(v_cargo), 0) > 40
     or v_forca not in ('forte', 'media', 'fraca')
     or coalesce(d ->> 'relacao', '') not in ('mesmo_partido', 'federacao', 'outro_partido', 'sem_partido') then
    perform erro('dados_invalidos', 'Confira o aliado: nome de 3 a 80 caracteres, cargo até 40, força e relação da lista.');
  end if;
  begin
    v_base := cenario_inteiro(d -> 'base', 0, 'x');
  exception when sqlstate 'P0001' then
    perform erro('dados_invalidos', 'Os votos do aliado na última eleição são número inteiro, 0 ou mais.');
  end;
  if v_base > 2147483647 then
    perform erro('dados_invalidos', 'Os votos do aliado na última eleição são número inteiro, 0 ou mais.');
  end if;
  if v_mun is not null then
    select campanha.ufs into ufs from campanha where id = c.campanha_id;
    if not exists (select 1 from municipio m where m.cod_ibge = v_mun and (cardinality(ufs) = 0 or m.uf = any (ufs))) then
      perform erro('municipio_fora_da_campanha', 'O município não existe ou fica fora da área da candidatura.');
    end if;
  end if;
  if v_id is null then
    insert into aliado (campanha_id, nome, cargo, municipio_cod, base, forca, relacao)
    values (c.campanha_id, v_nome, v_cargo, v_mun, v_base, v_forca, d ->> 'relacao') returning id into v_id;
  else
    update aliado set nome = v_nome, cargo = v_cargo, municipio_cod = v_mun, base = v_base, forca = v_forca,
                      relacao = d ->> 'relacao'
     where id = v_id;
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'aliado_gravar', 'aliado', v_id::text,
                  jsonb_build_object('nome', v_nome, 'municipio', v_mun, 'base', v_base, 'forca', v_forca));
  return jsonb_build_object('id', v_id);
end $$;

create or replace function multiplica.aliado_tirar(p_acesso uuid, p_aliado uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  a aliado;
begin
  perform exigir_simular(c, true);
  update aliado set removido_em = now()
   where id = p_aliado and campanha_id = c.campanha_id and removido_em is null
  returning * into a;
  if a.id is null then
    perform erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'aliado_tirar', 'aliado', a.id::text, jsonb_build_object('nome', a.nome));
  return jsonb_build_object('id', a.id, 'removido', true);
end $$;

-- ---------- cenários ----------
create or replace function multiplica.cenario_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir_simular(c, false);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'tipo', x.tipo, 'nome', x.nome, 'parametros', x.parametros,
                                        'criado_em', x.criado_em, 'mudado_em', x.mudado_em)
                     order by coalesce(x.mudado_em, x.criado_em) desc, x.id)
      from cenario x
     where x.campanha_id = c.campanha_id and x.removido_em is null), '[]'::jsonb);
end $$;

-- Grava as entradas do cenário. dados: id (para mudar), tipo, nome, parametros. As entradas passam pela conta antes
-- de gravar: cenário que não fecha a conta não é gravado.
create or replace function multiplica.cenario_gravar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  v_id uuid;
  v_nome text;
begin
  perform exigir_simular(c, true);
  if jsonb_typeof(d) <> 'object' then
    perform erro('cenario_invalido', 'As entradas do cenário vêm em formato inválido.');
  end if;
  begin
    v_id := nullif(d ->> 'id', '')::uuid;
  exception when invalid_text_representation then
    perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
  end;
  if v_id is not null and not exists (select 1 from cenario where id = v_id and campanha_id = c.campanha_id and removido_em is null) then
    perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
  end if;
  v_nome := regexp_replace(btrim(coalesce(d ->> 'nome', '')), '\s+', ' ', 'g');
  if length(v_nome) not between 3 and 60 then
    perform erro('cenario_invalido', 'O nome do cenário tem de 3 a 60 caracteres.');
  end if;
  perform cenario_conta(c, d ->> 'tipo', coalesce(d -> 'parametros', '{}'));
  if v_id is null then
    insert into cenario (campanha_id, tipo, nome, parametros, criado_por)
    values (c.campanha_id, d ->> 'tipo', v_nome, coalesce(d -> 'parametros', '{}'), c.membro_id) returning id into v_id;
  else
    update cenario set tipo = d ->> 'tipo', nome = v_nome, parametros = coalesce(d -> 'parametros', '{}'), mudado_em = now()
     where id = v_id;
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'cenario_gravar', 'cenario', v_id::text,
                  jsonb_build_object('tipo', d ->> 'tipo', 'nome', v_nome));
  return jsonb_build_object('id', v_id);
end $$;

create or replace function multiplica.cenario_tirar(p_acesso uuid, p_cenario uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  x cenario;
begin
  perform exigir_simular(c, true);
  update cenario set removido_em = now()
   where id = p_cenario and campanha_id = c.campanha_id and removido_em is null
  returning * into x;
  if x.id is null then
    perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'cenario_tirar', 'cenario', x.id::text, jsonb_build_object('nome', x.nome));
  return jsonb_build_object('id', x.id, 'removido', true);
end $$;

-- Calcula o cenário sem gravar. dados: tipo e parametros, ou cenario (id de um cenário gravado).
create or replace function multiplica.cenario_calcular(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  x cenario;
begin
  perform exigir_simular(c, false);
  if jsonb_typeof(d) <> 'object' then
    perform erro('cenario_invalido', 'As entradas do cenário vêm em formato inválido.');
  end if;
  if d ? 'cenario' then
    begin
      select * into x from cenario
       where id = (d ->> 'cenario')::uuid and campanha_id = c.campanha_id and removido_em is null;
    exception when invalid_text_representation then
      x := null;
    end;
    if x.id is null then
      perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
    end if;
    return cenario_conta(c, x.tipo, x.parametros) || jsonb_build_object('cenario', x.id, 'nome', x.nome);
  end if;
  return cenario_conta(c, d ->> 'tipo', coalesce(d -> 'parametros', '{}'));
end $$;

revoke execute on function multiplica.exigir_simular(multiplica.contexto, boolean) from public, anon, authenticated;
revoke execute on function multiplica.arredonda_js(double precision) from public, anon, authenticated;
revoke execute on function multiplica.quociente_distribuir(bigint[], integer) from public, anon, authenticated;
revoke execute on function multiplica.cenario_inteiro(jsonb, bigint, text) from public, anon, authenticated;
revoke execute on function multiplica.cenario_numero(jsonb, numeric, numeric, numeric, text) from public, anon, authenticated;
revoke execute on function multiplica.cenario_conta(multiplica.contexto, text, jsonb) from public, anon, authenticated;
revoke execute on function multiplica.aliado_listar(uuid) from public;
revoke execute on function multiplica.aliado_gravar(uuid, jsonb) from public;
revoke execute on function multiplica.aliado_tirar(uuid, uuid) from public;
revoke execute on function multiplica.cenario_listar(uuid) from public;
revoke execute on function multiplica.cenario_gravar(uuid, jsonb) from public;
revoke execute on function multiplica.cenario_tirar(uuid, uuid) from public;
revoke execute on function multiplica.cenario_calcular(uuid, jsonb) from public;
