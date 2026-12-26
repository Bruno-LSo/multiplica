-- Volta da 54. Saem as 8 palavras.

delete from multiplica.palavra_reservada
 where palavra in ('404', 'erro', 'exemplo', 'ferramentas', 'fontes', 'integracao', 'publicacao', 'testes');
