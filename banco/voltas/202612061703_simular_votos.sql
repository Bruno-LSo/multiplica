-- Volta da 23. Tira as funções do Simular votos e as colunas novas de aliado e cenario.
-- Antes da 23, nenhuma função gravava em aliado e cenario: a volta apaga os tirados (removido_em), para não voltarem.
drop function if exists multiplica.cenario_calcular(uuid, jsonb);
drop function if exists multiplica.cenario_tirar(uuid, uuid);
drop function if exists multiplica.cenario_gravar(uuid, jsonb);
drop function if exists multiplica.cenario_listar(uuid);
drop function if exists multiplica.aliado_tirar(uuid, uuid);
drop function if exists multiplica.aliado_gravar(uuid, jsonb);
drop function if exists multiplica.aliado_listar(uuid);
drop function if exists multiplica.cenario_conta(multiplica.contexto, text, jsonb);
drop function if exists multiplica.cenario_numero(jsonb, numeric, numeric, numeric, text);
drop function if exists multiplica.cenario_inteiro(jsonb, bigint, text);
drop function if exists multiplica.quociente_distribuir(bigint[], integer);
drop function if exists multiplica.arredonda_js(double precision);
drop function if exists multiplica.exigir_simular(multiplica.contexto, boolean);
delete from multiplica.aliado where removido_em is not null;
delete from multiplica.cenario where removido_em is not null;
drop index if exists multiplica.cenario_campanha_idx;
drop index if exists multiplica.aliado_campanha_idx;
alter table multiplica.cenario drop column removido_em;
alter table multiplica.cenario drop column mudado_em;
alter table multiplica.aliado drop column removido_em;
