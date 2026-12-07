CREATE OR REPLACE FUNCTION multiplica.quociente_distribuir(p_votos bigint[], p_vagas integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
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
end $function$
;
