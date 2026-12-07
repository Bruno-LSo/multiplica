CREATE OR REPLACE FUNCTION multiplica.norm_cpf(p text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  d text := digitos(p);
  s int;
  r int;
begin
  if d = '' then
    return null;
  end if;
  if length(d) <> 11 then
    perform erro('cpf_tamanho', 'O CPF tem 11 números. Você digitou ' || length(d) || '.');
  end if;
  if d ~ '^(\d)\1{10}$' then
    perform erro('cpf_invalido', 'CPF inválido.');
  end if;
  for k in 9 .. 10 loop
    s := 0;
    for i in 1 .. k loop
      s := s + substr(d, i, 1)::int * (k + 2 - i);
    end loop;
    r := (s * 10) % 11;
    if r = 10 then r := 0; end if;
    if r <> substr(d, k + 1, 1)::int then
      perform erro('cpf_invalido', 'CPF inválido: os dígitos finais não conferem.');
    end if;
  end loop;
  return d;
end $function$
;
