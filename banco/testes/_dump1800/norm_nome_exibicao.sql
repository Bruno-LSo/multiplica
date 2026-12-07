CREATE OR REPLACE FUNCTION multiplica.norm_nome_exibicao(p text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  letras constant text := 'A-Za-zÀ-ÖØ-öø-ÿĀ-ſ';
  msg constant text := 'Use de 2 a 40 caracteres, só letras, espaço, apóstrofo e hífen, sem número, e-mail ou site. '
                       'Para aparecer com o nome completo, deixe em branco.';
  v text;
  w text;
begin
  v := regexp_replace(coalesce(p, ''), '[’`´]', '''', 'g');
  v := btrim(regexp_replace(v, '\s+', ' ', 'g'));
  if v = '' then
    return null;
  end if;
  if length(v) not between 2 and 40 or v !~ ('^[' || letras || ''' -]+$') then
    perform erro('nome_exibicao_invalido', msg);
  end if;
  foreach w in array string_to_array(v, ' ') loop
    if w !~ ('[' || letras || ']') then
      perform erro('nome_exibicao_invalido', msg);
    end if;
  end loop;
  return v;
end $function$
;
