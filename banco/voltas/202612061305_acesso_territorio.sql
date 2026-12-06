-- Volta da 06.
drop table if exists multiplica.contato_feito;
alter table if exists multiplica.link drop constraint if exists link_criado_por_fk;
alter table if exists multiplica.link drop constraint if exists link_perfil_fk;
drop table if exists multiplica.membro;
drop table if exists multiplica.regiao_municipio;
drop table if exists multiplica.regiao;
drop table if exists multiplica.perfil;
