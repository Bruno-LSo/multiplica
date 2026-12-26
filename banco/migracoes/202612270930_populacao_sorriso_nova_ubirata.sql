-- Multiplica 59: população de Sorriso e de Nova Ubiratã (MT). A do Censo 2022 ainda inclui a área que virou Boa Esperança do Norte.
-- Vale a estimativa do IBGE para 2025 (SIDRA, tabela 6579, variável 9324), a mesma base do município novo.

update multiplica.municipio set populacao = 124665 where cod_ibge = '5107925' and populacao = 110635;
update multiplica.municipio set populacao = 9760 where cod_ibge = '5106240' and populacao = 11530;
