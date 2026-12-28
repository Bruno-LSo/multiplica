-- Volta da 77. A senha trocada por código continua valendo; os códigos em aberto somem.
drop function multiplica.senha_codigo_usar(text, text, text);
drop function multiplica.senha_codigo_pedir(text);
drop table multiplica.senha_codigo;

notify pgrst, 'reload schema';
