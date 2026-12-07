CREATE OR REPLACE FUNCTION multiplica.cpf_proteger(p text, OUT cifrado bytea, OUT hash text)
 RETURNS record
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  d text := norm_cpf(p);
  k text;
begin
  if d is null then
    return;
  end if;
  select s.decrypted_secret into k from vault.decrypted_secrets s where s.name = 'multiplica_cpf';
  if k is null or k = '' then
    perform erro('chave_cpf_ausente', 'O CPF não pode ser gravado agora. A chave de proteção não está configurada.');
  end if;
  cifrado := extensions.pgp_sym_encrypt(d, k);
  hash := encode(extensions.hmac(d, k, 'sha256'), 'hex');
end $function$
;
