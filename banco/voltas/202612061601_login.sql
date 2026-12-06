-- Volta da 15.
drop function if exists multiplica.conta_minha();
drop function if exists multiplica.senha_trocar(text, text);
drop function if exists multiplica.sair();
drop function if exists multiplica.entrar(text, text);
drop function if exists multiplica.conta_garantir(text, text, uuid, uuid, uuid, uuid);
drop function if exists multiplica.senha_nova_gravar(uuid, uuid, uuid, uuid, uuid);
drop function if exists multiplica.senha_inicial();
drop function if exists multiplica.senha_validar(text, text);
drop function if exists multiplica.conta_atual(boolean);
drop function if exists multiplica.sessao_cabecalho();
drop function if exists multiplica.auditar_conta(uuid, text, uuid, jsonb, uuid, uuid, uuid);
