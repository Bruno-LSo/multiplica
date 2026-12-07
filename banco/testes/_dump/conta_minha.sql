CREATE OR REPLACE FUNCTION multiplica.conta_minha()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := conta_atual(true);
begin
  return (select jsonb_build_object('id', c.id, 'nome', c.nome, 'email', c.email, 'trocar_senha', c.trocar_senha,
                                    'plataforma', exists (select 1 from plataforma_admin a where a.conta_id = c.id))
            from conta c where c.id = u);
end $function$
;
