CREATE OR REPLACE FUNCTION multiplica.pessoa_formato()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  -- Pessoa anonimizada a pedido do titular: fica o nome fixo e o município, sem outro dado.
  if new.removido_em is not null and new.celular_e164 is null then
    new.nome := 'Pessoa removida';
    new.nome_busca := sem_acento(new.nome);
    return new;
  end if;
  new.nome := norm_nome(new.nome);
  new.nome_busca := sem_acento(new.nome);
  new.pais_iso2 := upper(coalesce(new.pais_iso2, 'BR'));
  new.celular_e164 := norm_celular(new.pais_iso2, new.celular_e164);
  new.email := norm_email(new.email);
  new.cep := norm_cep(new.cep);
  new.numero := nullif(btrim(coalesce(new.numero, '')), '');
  if new.numero is not null and new.numero !~ '^[0-9]{1,6}$' then
    perform erro('numero_invalido', 'O número do endereço tem só dígitos. Sem número, marque a caixa "sem número".');
  end if;
  new.logradouro := nullif(regexp_replace(btrim(coalesce(new.logradouro, '')), '\s+', ' ', 'g'), '');
  new.bairro := nullif(regexp_replace(btrim(coalesce(new.bairro, '')), '\s+', ' ', 'g'), '');
  new.complemento := nullif(regexp_replace(btrim(coalesce(new.complemento, '')), '\s+', ' ', 'g'), '');
  if length(new.complemento) > 40 then
    perform erro('complemento_tamanho', 'O complemento tem até 40 caracteres.');
  end if;
  new.titulo_eleitor := nullif(digitos(new.titulo_eleitor), '');
  new.zona := nullif(digitos(new.zona), '');
  new.secao := nullif(digitos(new.secao), '');
  select m.uf into new.uf from municipio m where m.cod_ibge = new.municipio_cod;
  if new.uf is null then
    perform erro('municipio_invalido', 'Escolha a cidade na lista.');
  end if;
  if new.nascimento is not null then
    if new.nascimento > (current_date - interval '16 years')::date then
      perform erro('menor_de_16', 'O cadastro é só para quem tem 16 anos ou mais.');
    end if;
    if new.nascimento < date '1900-01-01' then
      perform erro('nascimento_invalido', 'Confira a data de nascimento.');
    end if;
  end if;
  return new;
end $function$
;
