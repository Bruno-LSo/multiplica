-- Volta da 33. Tira liderancas_listar.

drop function multiplica.liderancas_listar(uuid,jsonb,integer);

notify pgrst, 'reload schema';
