-- Volta da 70. Pede antes a volta de cada população anual.

drop function multiplica.populacao_listar(uuid, text);
drop table multiplica.populacao_base;

notify pgrst, 'reload schema';
