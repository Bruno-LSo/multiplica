CREATE OR REPLACE FUNCTION multiplica.senha_inicial()
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  n integer;
  mx integer;
  lim integer;
  v integer;
  b bytea;
  partes text[] := '{}';
begin
  select count(*), max(ordem) into n, mx from palavra_senha;
  if n < 1024 or mx <> n then
    perform erro('palavras_ausentes', 'A lista de palavras da senha inicial não está carregada.');
  end if;
  lim := 65536 - (65536 % n);
  while cardinality(partes) < 4 loop
    b := extensions.gen_random_bytes(2);
    v := get_byte(b, 0) * 256 + get_byte(b, 1);
    if v < lim then
      partes := partes || (select palavra from palavra_senha where ordem = 1 + v % n);
    end if;
  end loop;
  loop
    v := get_byte(extensions.gen_random_bytes(1), 0);
    exit when v < 200;
  end loop;
  return array_to_string(partes, '-') || '-' || lpad((v % 100)::text, 2, '0');
end $function$
;
