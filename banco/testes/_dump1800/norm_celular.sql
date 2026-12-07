CREATE OR REPLACE FUNCTION multiplica.norm_celular(p_pais text, p_numero text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  pa pais;
  d text := digitos(p_numero);
begin
  select * into pa from pais where iso2 = upper(coalesce(nullif(btrim(p_pais), ''), 'BR'));
  if not found then
    perform erro('pais_invalido', 'Escolha o país do celular na lista.');
  end if;
  if d = '' then
    perform erro('celular_vazio', 'Digite o DDD e o celular.');
  end if;
  if pa.iso2 = 'BR' then
    d := ltrim(d, '0');
    if length(d) = 13 and left(d, 2) = '55' then
      d := substr(d, 3);
    end if;
    if length(d) = 10 and substr(d, 3, 1) between '2' and '5' then
      perform erro('celular_fixo', 'Este número é de telefone fixo. Digite um celular: DDD, 9 e mais 8 números.');
    end if;
    if length(d) = 10 then
      perform erro('celular_sem_nove', 'Falta o 9 do celular. Digite o DDD, o 9 e mais 8 números.');
    end if;
    if length(d) <> 11 then
      perform erro('celular_tamanho', 'Digite o DDD e o celular: 11 números, por exemplo (11) 91234-5678.');
    end if;
    if not exists (select 1 from ddd where ddd.ddd = left(d, 2)) then
      perform erro('ddd_invalido', 'O DDD ' || left(d, 2) || ' não existe. Confira o código da sua cidade.');
    end if;
    if substr(d, 3, 1) <> '9' then
      perform erro('celular_fixo', 'Celular no Brasil começa com 9 depois do DDD.');
    end if;
    return '+55' || d;
  end if;
  if p_numero ~ '[^0-9 ().+/-]' then
    perform erro('celular_so_digitos', 'Digite só os números do celular.');
  end if;
  if btrim(p_numero) ~ '^(\+|00)' then
    d := regexp_replace(d, '^00', '');
    if left(d, length(pa.ddi)) <> pa.ddi then
      perform erro('celular_ddi_diferente', format('O número começa com outro código de país. O código de %s é +%s.',
                   pa.nome, pa.ddi));
    end if;
    d := substr(d, length(pa.ddi) + 1);
  end if;
  if length(d) < 4 or length(pa.ddi) + length(d) > 15 then
    perform erro('celular_tamanho_pais', format('Para %s, digite o número sem o código +%s: de 4 a %s dígitos.',
                 pa.nome, pa.ddi, 15 - length(pa.ddi)));
  end if;
  return '+' || pa.ddi || d;
end $function$
;
