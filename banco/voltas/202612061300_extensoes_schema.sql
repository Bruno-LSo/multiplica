-- Volta da 01. As extensões ficam: pgcrypto, unaccent e pg_trgm servem a outros schemas do Arquivologia,
-- e ltree pode passar a servir a outro projeto. Tirar ltree à mão só se nenhum schema usar.
drop function if exists multiplica.sem_acento(text);
drop function if exists multiplica.maiusculo(text);
drop function if exists multiplica.minusculo(text);
drop function if exists multiplica.erro(text, text);
drop schema if exists multiplica;
