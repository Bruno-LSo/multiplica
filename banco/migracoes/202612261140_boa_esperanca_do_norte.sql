-- Multiplica 55: população de Boa Esperança do Norte (MT), que estava gravada como 0.
-- O município foi instalado em 01/01/2025 e não existe no Censo 2022, a base dos outros. Vale a estimativa do IBGE de 2025
-- (SIDRA, tabela 6579, variável 9324): 5.877 pessoas, a mais próxima do Censo. O banco usa a população só na ordem da busca.

update multiplica.municipio set populacao = 5877 where cod_ibge = '5101837' and populacao = 0;
