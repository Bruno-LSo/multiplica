CREATE OR REPLACE FUNCTION multiplica.pessoa_anonimizar(p_pessoa uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  k record;
begin
  for k in select slug from link where dono_pessoa = p_pessoa loop
    update link set ativo = false,
                    slug = 'removida-' || encode(extensions.gen_random_bytes(8), 'hex')
     where slug = k.slug;
  end loop;
  delete from pessoa_rede where pessoa_id = p_pessoa;
  update consentimento set revogado_em = now() where pessoa_id = p_pessoa and revogado_em is null;
  update pessoa
     set nome = 'Pessoa removida', celular_e164 = null, email = null, cpf_cifrado = null, cpf_hash = null,
         nascimento = null, cep = null, logradouro = null, numero = null, sem_numero = false, complemento = null,
         bairro = null, titulo_eleitor = null, zona = null, secao = null,
         removido_em = coalesce(removido_em, now())
   where id = p_pessoa;
end $function$
;
