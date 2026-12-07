CREATE OR REPLACE FUNCTION multiplica.norm_email(p text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  v text := lower(btrim(coalesce(p, '')));
begin
  if v = '' then
    return null;
  end if;
  if length(v) > 120 then
    perform erro('email_tamanho', 'O e-mail tem até 120 caracteres.');
  end if;
  if v !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' then
    perform erro('email_invalido', 'E-mail incompleto. Confira o @ e o domínio, por exemplo maria@gmail.com.');
  end if;
  return v;
end $function$
;
