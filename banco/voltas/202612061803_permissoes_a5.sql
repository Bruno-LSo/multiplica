-- Volta da 29. Tira o grant das funções de tela novas. As funções saem nas voltas 28 a 26.

revoke execute on function multiplica.conta_nome_mudar(text) from anon, authenticated;
revoke execute on function multiplica.organizacao_candidatura_ajustar(uuid, uuid, jsonb) from anon, authenticated;
