CREATE OR REPLACE FUNCTION multiplica.origem_hash()
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  h jsonb;
  ip text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  ip := coalesce(nullif(btrim(h ->> 'cf-connecting-ip'), ''),
                 nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''),
                 nullif(btrim(h ->> 'x-real-ip'), ''),
                 'sem-origem');
  return encode(extensions.digest('multiplica|' || ip, 'sha256'), 'hex');
end $function$
;
