CREATE OR REPLACE FUNCTION multiplica.cenario_inteiro(p_valor jsonb, p_min bigint, p_texto text)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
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
end $function$
;
