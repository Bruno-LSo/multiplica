-- Volta da 66: a função nova sai. rede_abrir não mudou, e a web volta ao aviso com a contagem.
drop function if exists multiplica.rede_de_fora(uuid, uuid, jsonb, integer);

notify pgrst, 'reload schema';
