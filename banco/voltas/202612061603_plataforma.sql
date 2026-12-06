-- Volta da 17.
drop function if exists multiplica.plataforma_historico(jsonb, integer);
drop function if exists multiplica.plataforma_admin_tirar(uuid);
drop function if exists multiplica.plataforma_admin_incluir(text, text);
drop function if exists multiplica.plataforma_senha_nova(uuid);
drop function if exists multiplica.plataforma_acesso_tirar(uuid);
drop function if exists multiplica.plataforma_acesso_incluir(uuid, text, text, uuid);
drop function if exists multiplica.plataforma_acessos(uuid);
drop function if exists multiplica.plataforma_candidatura_mudar(uuid, jsonb);
drop function if exists multiplica.plataforma_organizacao_mudar(uuid, jsonb);
drop function if exists multiplica.plataforma_organizacao_criar(jsonb, text, text);
drop function if exists multiplica.plataforma_resumo();
drop function if exists multiplica.plataforma_iniciar(text, text);
drop function if exists multiplica.plataforma_candidatura_json(uuid);
drop function if exists multiplica.exigir_plataforma();
