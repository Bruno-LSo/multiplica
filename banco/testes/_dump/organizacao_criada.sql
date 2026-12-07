CREATE OR REPLACE FUNCTION multiplica.organizacao_criada()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  insert into link (slug, organizacao_id, tipo, rotulo) values (new.slug, new.id, 'candidatura', 'Convite de candidatura');
  insert into perfil (organizacao_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, fixo) values
    (new.id, 'Acesso total', 'acesso_total', array['candidaturas', 'convites', 'acessos', 'marca', 'historico'], true, true, true, true),
    (new.id, 'Organização (só números)', 'organizacao', array['candidaturas'], false, false, false, true);
  return new;
end $function$
;
