-- Multiplica 25: permissões das funções novas da onda D. Padrão da 18: sem execução para public;
-- anon e authenticated nas funções de tela, porque quem decide é conta_atual() e o perfil.
-- As internas (rede_numeros, meta_filtro, exigir_simular, arredonda_js, quociente_distribuir, cenario_*) ficam sem grant.

revoke execute on all functions in schema multiplica from public;

grant execute on function multiplica.link_reativar(uuid, text) to anon, authenticated;
grant execute on function multiplica.meta_listar(uuid) to anon, authenticated;
grant execute on function multiplica.meta_gravar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.meta_tirar(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.campanha_abrir(uuid) to anon, authenticated;
grant execute on function multiplica.campanha_ajustar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.aliado_listar(uuid) to anon, authenticated;
grant execute on function multiplica.aliado_gravar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.aliado_tirar(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.cenario_listar(uuid) to anon, authenticated;
grant execute on function multiplica.cenario_gravar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.cenario_tirar(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.cenario_calcular(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.gasto_mudar(uuid, uuid, jsonb) to anon, authenticated;
