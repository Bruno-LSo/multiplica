CREATE OR REPLACE FUNCTION multiplica.sessao_cabecalho()
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  h jsonb;
  t text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  t := btrim(h ->> 'x-multiplica-sessao');
  if t is null or t !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  return encode(extensions.digest(t, 'sha256'), 'hex');
end $function$
;
