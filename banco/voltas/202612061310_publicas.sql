-- Volta da 11.
drop function if exists multiplica.titular_pedir(text, text, text, text);
drop function if exists multiplica.municipios_buscar(text, text);
drop function if exists multiplica.listas_cadastro();
drop function if exists multiplica.convite_cadastrar(text, jsonb);
drop function if exists multiplica.convite_abrir(text);
drop function if exists multiplica.primeiro_nome(text);
drop function if exists multiplica.campanha_tem_organizacao(uuid);
drop function if exists multiplica.termo_vigente(text);
drop function if exists multiplica.link_ativo(text);
drop function if exists multiplica.falha_muitas();
drop function if exists multiplica.falha(text, text, jsonb);
drop function if exists multiplica.limite(text, integer);
drop function if exists multiplica.origem_hash();
