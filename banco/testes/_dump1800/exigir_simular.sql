CREATE OR REPLACE FUNCTION multiplica.exigir_simular(c multiplica.contexto, p_gravar boolean)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  perform exigir(c, 'campanha');
  if not ('simular' = any (coalesce(c.destinos, '{}'))) then
    perform erro('sem_permissao', 'Seu perfil não abre Simular votos.');
  end if;
  if p_gravar then
    perform exigir(c, 'editar');
  end if;
end $function$
;
