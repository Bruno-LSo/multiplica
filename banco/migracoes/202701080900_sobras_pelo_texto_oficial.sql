-- Migração 86 (onda B22). As sobras pelo texto oficial: Resolução TSE 23.677/2021, arts. 8º, 11, 12 e 12-A (redação das
-- Resoluções 23.734/2024 e 23.748/2026), e Código Eleitoral, art. 109.
-- cadeiras_distribuir é o único lugar da conta e toma o lugar de quociente_distribuir. Ela diz a fase de cada cadeira.
-- Os percentuais (10, 80 e 20) vêm de regra_eleitoral, com a fonte e o ano da eleição em que passam a valer.
-- Cada lista do cenário pode trazer "candidatos": os votos nominais, sem nome. Lista sem eles conta como se tivesse candidatos
-- com o mínimo: o resultado de cenário já gravado só muda em empate de médias, que agora segue o art. 11, §§ 6º e 7º.
-- Nenhum dado de cadastro muda e nenhuma permissão muda.

create table multiplica.regra_eleitoral (
  desde_eleicao smallint primary key check (desde_eleicao between 2000 and 2100),
  candidato_quociente_pct numeric not null check (candidato_quociente_pct between 0 and 100),  -- art. 8º
  lista_sobras_pct numeric not null check (lista_sobras_pct between 0 and 100),                -- art. 11, § 2º
  candidato_sobras_pct numeric not null check (candidato_sobras_pct between 0 and 100),        -- art. 11, § 2º
  fonte text not null,
  fonte_url text not null check (fonte_url ~ '^https://')
);
alter table multiplica.regra_eleitoral enable row level security;
revoke all on multiplica.regra_eleitoral from public, anon, authenticated;
insert into multiplica.regra_eleitoral values (2024, 10, 80, 20,
  'Resolução TSE 23.677/2021, arts. 8º, 11 e 12-A, e Código Eleitoral, art. 109',
  'https://www.tse.jus.br/legislacao/compilada/res/2021/resolucao-no-23-677-de-16-de-dezembro-de-2021');

-- A regra que vale na eleição do ano dado: a mais nova que já começou. Ano anterior à 1ª regra usa a 1ª.
create function multiplica.regra_eleitoral_de(p_ano integer)
returns multiplica.regra_eleitoral language sql stable
set search_path = multiplica, pg_temp
as $$
  select r from regra_eleitoral r
   order by r.desde_eleicao <= p_ano desc, case when r.desde_eleicao <= p_ano then -r.desde_eleicao else r.desde_eleicao end
   limit 1
$$;

-- p_candidatos: 1 item por lista, com os votos nominais do maior para o menor, ou null quando não informados.
-- Fases: quociente (art. 8º), exigencias (art. 11, § 2º) e final (art. 11, § 4º). Sem partido com quociente, começa nas exigências (art. 12-A).
-- A média divide os votos pelo quociente partidário, mais as sobras já obtidas, mais 1 (art. 11, §§ 1º e 5º).
-- Empate de média: mais votos da lista, depois mais votos do candidato da vez (§§ 6º e 7º), depois a ordem do cenário.
create function multiplica.cadeiras_distribuir(p_votos bigint[], p_vagas integer, p_candidatos jsonb, p_regra multiplica.regra_eleitoral,
  out validos bigint, out qe bigint, out qp integer[], out pelo_quociente integer[], out cadeiras integer[],
  out vaga_lista integer[], out vaga_fase text[], out vaga_media double precision[], out vaga_candidato bigint[])
language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  n integer := cardinality(p_votos);
  bruto double precision;
  min_quociente bigint;
  min_lista bigint;
  min_sobras bigint;
  lugares bigint[] := '{}';       -- quociente partidário mais as sobras já obtidas, mais 1
  da_vez bigint[] := '{}';        -- votos do próximo candidato de cada lista; null quando a lista não informou
  informou boolean[] := '{}';
  fase text := 'exigencias';
  livres integer := p_vagas;
  quantos integer;
  melhor integer;
  dif numeric;
begin
  select sum(v) into validos from unnest(p_votos) v;
  bruto := validos::double precision / p_vagas;
  qe := greatest(1, case when bruto - floor(bruto) > 0.5 then ceil(bruto) else floor(bruto) end)::bigint;
  min_quociente := ceil(qe * p_regra.candidato_quociente_pct / 100);
  min_lista := ceil(qe * p_regra.lista_sobras_pct / 100);
  min_sobras := ceil(qe * p_regra.candidato_sobras_pct / 100);
  qp := '{}'; pelo_quociente := '{}'; vaga_lista := '{}'; vaga_fase := '{}'; vaga_media := '{}'; vaga_candidato := '{}';
  for i in 1..n loop
    informou[i] := coalesce(jsonb_typeof(p_candidatos -> (i - 1)) = 'array', false);
    qp[i] := p_votos[i] / qe;
    quantos := qp[i];
    if informou[i] then
      select least(quantos, count(*)) into quantos from jsonb_array_elements_text(p_candidatos -> (i - 1)) x where x::bigint >= min_quociente;
    end if;
    pelo_quociente[i] := quantos;
    livres := livres - quantos;
    lugares[i] := qp[i] + 1;
    for k in 1..quantos loop
      vaga_lista := vaga_lista || i;
      vaga_fase := vaga_fase || 'quociente'::text;
      vaga_media := vaga_media || null::double precision;
      vaga_candidato := vaga_candidato || (p_candidatos -> (i - 1) ->> (k - 1))::bigint;
    end loop;
    da_vez[i] := case when informou[i] then coalesce((p_candidatos -> (i - 1) ->> quantos)::bigint, 0) end;
  end loop;
  cadeiras := pelo_quociente;
  while livres > 0 loop
    melhor := null;
    for i in 1..n loop
      continue when fase = 'exigencias' and (p_votos[i] < min_lista or da_vez[i] < min_sobras);
      -- compara as frações sem dividir: o empate é exato
      dif := case when melhor is null then 1 else p_votos[i]::numeric * lugares[melhor] - p_votos[melhor]::numeric * lugares[i] end;
      if dif > 0 or (dif = 0 and (p_votos[i], coalesce(da_vez[i], 0)) > (p_votos[melhor], coalesce(da_vez[melhor], 0))) then
        melhor := i;
      end if;
    end loop;
    if melhor is null then
      fase := 'final';
      continue;
    end if;
    vaga_lista := vaga_lista || melhor;
    vaga_fase := vaga_fase || fase;
    vaga_media := vaga_media || (p_votos[melhor]::double precision / lugares[melhor]);
    vaga_candidato := vaga_candidato || case when p_candidatos -> (melhor - 1) ->> cadeiras[melhor] is null then null else da_vez[melhor] end;
    cadeiras[melhor] := cadeiras[melhor] + 1;
    lugares[melhor] := lugares[melhor] + 1;
    if informou[melhor] then
      da_vez[melhor] := coalesce((p_candidatos -> (melhor - 1) ->> cadeiras[melhor])::bigint, 0);
    end if;
    livres := livres - 1;
  end loop;
end $$;

-- O cenário de quociente: confere as entradas, distribui e procura os votos que faltam para a próxima cadeira.
create function multiplica.cenario_quociente(par jsonb, p_ano smallint)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  r regra_eleitoral := regra_eleitoral_de(coalesce(p_ano, extract(year from dia_br(now())))::integer);
  vagas integer;
  nossa integer;
  nomes text[] := '{}';
  votos bigint[] := '{}';
  candidatos jsonb := '[]';
  dela jsonb;
  soma bigint;
  e jsonb;
  d record;
  d2 record;
  testes bigint[];
  lo bigint := 0;
  hi bigint;
  meio bigint;
  falta bigint;
begin
  vagas := cenario_inteiro(par -> 'vagas', 1, 'Informe as vagas em disputa: número inteiro, 1 ou mais.');
  if jsonb_typeof(par -> 'listas') <> 'array' or jsonb_array_length(par -> 'listas') = 0
     or jsonb_array_length(par -> 'listas') > 60 then
    perform erro('cenario_invalido', 'Informe de 1 a 60 listas, cada uma com nome e votos.');
  end if;
  for e in select x from jsonb_array_elements(par -> 'listas') x loop
    if jsonb_typeof(e) <> 'object' or length(btrim(coalesce(e ->> 'nome', ''))) not between 1 and 80 then
      perform erro('cenario_invalido', 'Cada lista tem nome de 1 a 80 caracteres.');
    end if;
    nomes := nomes || btrim(e ->> 'nome');
    votos := votos || cenario_inteiro(e -> 'votos', 0, 'Os votos de cada lista são número inteiro, 0 ou mais.');
    dela := coalesce(nullif(e -> 'candidatos', '[]'::jsonb), 'null'::jsonb);
    if dela <> 'null'::jsonb then
      if jsonb_typeof(dela) <> 'array' or jsonb_array_length(dela) > 200 then
        perform erro('cenario_invalido', 'Informe até 200 candidatos em cada lista, só com os votos.');
      end if;
      select sum(cenario_inteiro(x, 0, 'Os votos de cada candidato são número inteiro, 0 ou mais.')) into soma from jsonb_array_elements(dela) x;
      if soma > votos[cardinality(votos)] then
        perform erro('cenario_invalido', 'Os candidatos somam mais votos que a lista ' || btrim(e ->> 'nome') || '.');
      end if;
      select jsonb_agg(x.v order by x.v desc) into dela from (select (t #>> '{}')::numeric::bigint as v from jsonb_array_elements(dela) t) x;
    end if;
    candidatos := candidatos || jsonb_build_array(dela);
  end loop;
  nossa := cenario_inteiro(coalesce(par -> 'nossa', '0'::jsonb), 0, 'Escolha a sua lista.');
  if nossa >= cardinality(votos) then
    perform erro('cenario_invalido', 'Escolha a sua lista.');
  end if;
  if (select sum(v) from unnest(votos) v) = 0 then
    perform erro('cenario_invalido', 'A soma dos votos tem de ser maior que 0.');
  end if;
  d := cadeiras_distribuir(votos, vagas, candidatos, r);
  -- Votos que faltam para a próxima cadeira: até 2 quocientes a mais para a lista, com os votos dos candidatos parados.
  -- Mais votos sobem o quociente e os mínimos do candidato: por isso olha de quarto em quarto antes de fechar o número.
  for k in 1..8 loop
    hi := d.qe * k / 4;
    testes := votos;
    testes[nossa + 1] := votos[nossa + 1] + hi;
    d2 := cadeiras_distribuir(testes, vagas, candidatos, r);
    if d2.cadeiras[nossa + 1] > d.cadeiras[nossa + 1] then
      while hi - lo > 1 loop
        meio := (lo + hi) / 2;
        testes[nossa + 1] := votos[nossa + 1] + meio;
        d2 := cadeiras_distribuir(testes, vagas, candidatos, r);
        if d2.cadeiras[nossa + 1] > d.cadeiras[nossa + 1] then
          hi := meio;
        else
          lo := meio;
        end if;
      end loop;
      falta := hi;
      exit;
    end if;
    lo := hi;
  end loop;
  return jsonb_build_object(
    'tipo', 'quociente',
    'vagas', vagas,
    'validos', d.validos,
    'quociente', d.qe,
    'corte_sobras', ceil(d.qe * r.lista_sobras_pct / 100)::bigint,
    'regra', jsonb_build_object('desde_eleicao', r.desde_eleicao, 'candidato_quociente', r.candidato_quociente_pct, 'lista_sobras', r.lista_sobras_pct,
                                'candidato_sobras', r.candidato_sobras_pct, 'fonte', r.fonte, 'fonte_url', r.fonte_url),
    'minimo_quociente', ceil(d.qe * r.candidato_quociente_pct / 100)::bigint,
    'minimo_sobras', ceil(d.qe * r.candidato_sobras_pct / 100)::bigint,
    'nossa', nossa,
    'nossa_cadeiras', d.cadeiras[nossa + 1],
    'proxima_cadeira', d.cadeiras[nossa + 1] + 1,
    'falta_proxima', falta,
    'listas', (select jsonb_agg(jsonb_build_object(
                        'nome', nomes[k], 'votos', votos[k],
                        'parte', votos[k]::double precision / d.validos * 100,
                        'quociente_partidario', d.qp[k],
                        'pelo_quociente', d.pelo_quociente[k],
                        'pelas_sobras', d.cadeiras[k] - d.pelo_quociente[k],
                        'na_fase_final', (select count(*) from unnest(d.vaga_lista, d.vaga_fase) as v (l, f) where v.l = k and v.f = 'final'),
                        'cadeiras', d.cadeiras[k],
                        'candidatos_informados', candidatos -> (k - 1) <> 'null'::jsonb,
                        'abaixo_80', votos[k] < ceil(d.qe * r.lista_sobras_pct / 100)) order by k)
                 from generate_subscripts(votos, 1) k),
    -- 1 item por cadeira, na ordem em que saiu. lista conta de 0, como "nossa"
    'por_cadeira', (select jsonb_agg(jsonb_build_object('lista', v.l - 1, 'fase', v.f, 'media', v.m, 'votos_candidato', v.c) order by v.n)
                      from unnest(d.vaga_lista, d.vaga_fase, d.vaga_media, d.vaga_candidato) with ordinality as v (l, f, m, c, n)));
end $$;

revoke execute on function multiplica.regra_eleitoral_de(integer), multiplica.cadeiras_distribuir(bigint[], integer, jsonb, multiplica.regra_eleitoral),
  multiplica.cenario_quociente(jsonb, smallint) from public, anon, authenticated;

-- O mesmo texto da migração 23, com o ramo do quociente em cenario_quociente.
create or replace function multiplica.cenario_conta(c multiplica.contexto, p_tipo text, p_parametros jsonb)
returns jsonb language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  par jsonb := coalesce(p_parametros, '{}');
  reg uuid := ctx_regiao(c);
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
    return cenario_quociente(par, (select k.eleicao_ano from campanha k where k.id = c.campanha_id));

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

drop function multiplica.quociente_distribuir(bigint[], integer);
