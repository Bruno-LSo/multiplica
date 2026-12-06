-- Volta da 10.
drop function if exists multiplica.numeros(uuid, extensions.ltree, uuid, uuid, text);
drop function if exists multiplica.metrica_valor(uuid, extensions.ltree, uuid, uuid, text, jsonb);
drop function if exists multiplica.filtro_validar(jsonb);
drop function if exists multiplica.pessoas_filtradas(uuid, extensions.ltree, uuid, uuid, jsonb);
drop function if exists multiplica.regiao_municipios(uuid);
drop function if exists multiplica.metricas();
drop table if exists multiplica.metrica;
drop function if exists multiplica.apresentacao(text, uuid, uuid);
drop function if exists multiplica.exigir(multiplica.contexto, text);
drop function if exists multiplica.like_seguro(text);
drop function if exists multiplica.acesso_contexto(uuid);
drop type if exists multiplica.contexto;
