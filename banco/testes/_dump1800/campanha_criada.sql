CREATE OR REPLACE FUNCTION multiplica.campanha_criada()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  insert into link (slug, campanha_id, tipo, rotulo) values (new.slug, new.id, 'nomeado', 'Link da campanha');
  insert into perfil (campanha_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, so_propria_rede, fixo) values
    (new.id, 'Acesso total', 'acesso_total',
     array['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes'],
     true, true, true, false, true),
    (new.id, 'Liderança', 'lideranca', array['inicio', 'minha_rede', 'convites', 'planilhas'],
     true, false, false, true, true);
  return new;
end $function$
;
