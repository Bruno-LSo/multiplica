-- Volta da 07. Os gatilhos da auditoria e do pedido do titular recusam truncate, mas não impedem drop table.
drop table if exists multiplica.pedido_titular;
drop function if exists multiplica.pedido_titular_regras();
drop table if exists multiplica.tentativa;
drop table if exists multiplica.auditoria;
drop function if exists multiplica.auditoria_recusa();
drop table if exists multiplica.resumo_dia;
drop table if exists multiplica.cenario;
drop table if exists multiplica.aliado;
drop table if exists multiplica.pagamento;
drop table if exists multiplica.gasto;
drop table if exists multiplica.meta;
