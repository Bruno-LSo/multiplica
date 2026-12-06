-- Volta da 07. O gatilho da auditoria recusa truncate, mas não impede drop table.
drop table if exists multiplica.tentativa;
drop table if exists multiplica.auditoria;
drop function if exists multiplica.auditoria_recusa();
drop table if exists multiplica.resumo_dia;
drop table if exists multiplica.cenario;
drop table if exists multiplica.aliado;
drop table if exists multiplica.pagamento;
drop table if exists multiplica.gasto;
drop table if exists multiplica.meta;
