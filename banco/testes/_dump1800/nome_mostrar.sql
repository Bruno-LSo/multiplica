CREATE OR REPLACE FUNCTION multiplica.nome_mostrar(p_nome text, p_nome_exibicao text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$ select coalesce(nullif(btrim(p_nome_exibicao), ''), p_nome) $function$
;
