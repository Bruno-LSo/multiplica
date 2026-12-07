-- Volta da 25. Tira o grant das funções de tela novas. As funções saem nas voltas 24 a 20.

revoke execute on function multiplica.link_reativar(uuid, text) from anon, authenticated;
revoke execute on function multiplica.meta_listar(uuid) from anon, authenticated;
revoke execute on function multiplica.meta_gravar(uuid, jsonb) from anon, authenticated;
revoke execute on function multiplica.meta_tirar(uuid, uuid) from anon, authenticated;
revoke execute on function multiplica.campanha_abrir(uuid) from anon, authenticated;
revoke execute on function multiplica.campanha_ajustar(uuid, jsonb) from anon, authenticated;
revoke execute on function multiplica.aliado_listar(uuid) from anon, authenticated;
revoke execute on function multiplica.aliado_gravar(uuid, jsonb) from anon, authenticated;
revoke execute on function multiplica.aliado_tirar(uuid, uuid) from anon, authenticated;
revoke execute on function multiplica.cenario_listar(uuid) from anon, authenticated;
revoke execute on function multiplica.cenario_gravar(uuid, jsonb) from anon, authenticated;
revoke execute on function multiplica.cenario_tirar(uuid, uuid) from anon, authenticated;
revoke execute on function multiplica.cenario_calcular(uuid, jsonb) from anon, authenticated;
revoke execute on function multiplica.gasto_mudar(uuid, uuid, jsonb) from anon, authenticated;
