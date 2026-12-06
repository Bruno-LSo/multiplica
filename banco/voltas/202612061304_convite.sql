-- Volta da 05.
drop table if exists multiplica.link_dia;
alter table if exists multiplica.consentimento drop constraint if exists consentimento_link_slug_fk;
alter table if exists multiplica.pessoa drop constraint if exists pessoa_link_slug_fk;
drop table if exists multiplica.link;
