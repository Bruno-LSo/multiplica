CREATE OR REPLACE FUNCTION multiplica.senha_validar(p_senha text, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if p_senha is null or length(p_senha) < 10 then
    perform erro('senha_curta', 'A senha tem de 10 a 72 caracteres, com letra e número, e é diferente do e-mail.');
  end if;
  if length(p_senha) > 72 or octet_length(p_senha) > 72 then
    perform erro('senha_longa', 'A senha tem de 10 a 72 caracteres, com letra e número, e é diferente do e-mail.');
  end if;
  if p_senha !~ '[[:alpha:]]' then
    perform erro('senha_sem_letra', 'A senha precisa de 1 letra ou mais.');
  end if;
  if p_senha !~ '[0-9]' then
    perform erro('senha_sem_numero', 'A senha precisa de 1 número ou mais.');
  end if;
  if lower(btrim(p_senha)) = lower(btrim(coalesce(p_email, ''))) then
    perform erro('senha_igual_email', 'A senha tem de ser diferente do e-mail.');
  end if;
end $function$
;
