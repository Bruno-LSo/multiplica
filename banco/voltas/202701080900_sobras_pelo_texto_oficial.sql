-- Volta da migração 86: a conta das sobras de antes, sem os votos dos candidatos.
-- O cenário gravado com "candidatos" fica como está; a conta de antes não lê esse campo.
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
revoke execute on function multiplica.quociente_distribuir(bigint[], integer) from public, anon, authenticated;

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
      perform erro('cenario_invalido', 'Informe de 1 a 60 listas, cada uma com nome e votos.');
    end if;
    for e in select x from jsonb_array_elements(par -> 'listas') x loop
      if jsonb_typeof(e) <> 'object' or length(btrim(coalesce(e ->> 'nome', ''))) not between 1 and 80 then
        perform erro('cenario_invalido', 'Cada lista tem nome de 1 a 80 caracteres.');
      end if;
      nomes := nomes || btrim(e ->> 'nome');
      votos := votos || cenario_inteiro(e -> 'votos', 0, 'Os votos de cada lista são número inteiro, 0 ou mais.');
    end loop;
    nossa := coalesce(cenario_inteiro(coalesce(par -> 'nossa', '0'::jsonb), 0, 'Escolha a sua lista.'), 0);
    if nossa >= cardinality(votos) then
      perform erro('cenario_invalido', 'Escolha a sua lista.');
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

drop function multiplica.cenario_quociente(jsonb, smallint);
drop function multiplica.cadeiras_distribuir(bigint[], integer, jsonb, multiplica.regra_eleitoral);
drop function multiplica.regra_eleitoral_de(integer);
drop table multiplica.regra_eleitoral;
