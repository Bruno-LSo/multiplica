CREATE OR REPLACE FUNCTION multiplica.norm_nome(p text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  letras constant text := 'A-Za-zÀ-ÖØ-öø-ÿĀ-ſ';
  ligacao constant text[] := array['da', 'das', 'de', 'des', 'di', 'do', 'dos', 'du', 'e', 'em',
                                   'na', 'no', 'nas', 'nos', 'van', 'von', 'der', 'del', 'la', 'le'];
  v text;
  partes text[];
  saida text[] := '{}';
  w text;
begin
  v := regexp_replace(btrim(coalesce(p, '')), '[’`´]', '''', 'g');
  v := regexp_replace(v, '\s+', ' ', 'g');
  if v = '' then
    perform erro('nome_vazio', 'Digite o seu nome.');
  end if;
  if v !~ ('^[' || letras || ''' -]+$') then
    perform erro('nome_caractere', 'Use só letras, espaço, apóstrofo e hífen no nome.');
  end if;
  partes := string_to_array(minusculo(v), ' ');
  if cardinality(partes) < 2 then
    perform erro('nome_incompleto', 'Digite nome e sobrenome.');
  end if;
  for i in 1 .. cardinality(partes) loop
    w := partes[i];
    if w !~ ('[' || letras || ']') then
      perform erro('nome_caractere', 'Use só letras, espaço, apóstrofo e hífen no nome.');
    end if;
    if i > 1 and w = any (ligacao) then
      saida := saida || w;
    else
      saida := saida || (select string_agg(maiusculo(left(x, 1)) || substr(x, 2), '-' order by n)
                           from unnest(string_to_array(w, '-')) with ordinality as t (x, n));
    end if;
  end loop;
  v := array_to_string(saida, ' ');
  if length(v) not between 5 and 80 then
    perform erro('nome_tamanho', 'O nome tem de 5 a 80 caracteres.');
  end if;
  return v;
end $function$
;
