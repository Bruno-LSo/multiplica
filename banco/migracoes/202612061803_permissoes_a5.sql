-- Multiplica 29: permissões das funções novas da onda A5. Padrão da 18 e da 25: sem execução para public;
-- anon e authenticated nas funções de tela, porque quem decide é conta_atual() e o perfil.
-- As internas (norm_nome_exibicao, nome_mostrar, pessoa_nome_exibicao, conta_nome_exibicao, candidatura_gravar,
-- detalhe_sem_partido) ficam sem grant.

revoke execute on all functions in schema multiplica from public;

grant execute on function multiplica.conta_nome_mudar(text) to anon, authenticated;
grant execute on function multiplica.organizacao_candidatura_ajustar(uuid, uuid, jsonb) to anon, authenticated;
