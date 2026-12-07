CREATE OR REPLACE FUNCTION multiplica.cenario_numero(p_valor jsonb, p_min numeric, p_max numeric, p_padrao numeric, p_texto text)
 RETURNS double precision
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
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
end $function$
;
