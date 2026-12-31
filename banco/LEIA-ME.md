# Banco da MultipliqueAi (schema `multiplica`)

Banco da aplicação real, para o Supabase Arquivologia. O desenho está em `PROJETO.md`, seções 3.1 a 3.8 e 8.2 a 8.6, mantido pelo cérebro da operação. Este documento diz como aplicar, como voltar e o que cada função recebe e devolve.

Autor: Bruno-LSO. Versão 23.1, de 31/12/2026.

## 1. Pastas

| Pasta | Conteúdo |
|---|---|
| `migracoes/` | 90 migrações, só de acréscimo, por data e hora (`AAAAMMDDHHMM_nome.sql`). As 90 estão em produção: 25 desde 06/12/2026, 4 da versão 5 (`2026120618*`) desde 07/12/2026, a da versão 6 (`202612231600`) desde 24/12/2026, 20 das versões 7 e 8 (`20261224*` e `20261225*`) desde 25/12/2026 e 16 das versões 9 a 14 (`20261226*` a `20261231*`) desde 27/12/2026. As 7 da versão 15 (`2027010109*` e `202701011000`) entraram em 28/12/2026. As 4 da versão 16 (`2027010209*`) entraram no mesmo dia. A da versão 17 (`202701030900`) entrou em 29/12/2026. A da versão 18 (`202701040900`) entrou no mesmo dia. As 4 da versão 19 (`2027010509*`) entraram em 30/12/2026. A da versão 20 (`202701060900`) entrou no mesmo dia. A da versão 21 (`202701070900`) entrou no mesmo dia. As 3 da versão 22 (`2027010809*`) entraram em 31/12/2026. As 2 da versão 23 (`2027010909*`) entraram no mesmo dia |
| `voltas/` | A volta de cada migração, com o mesmo nome |
| `cargas/` | Dados de referência: `gerar_cargas.py` gera `0100_uf_municipio.sql` e `0200_referencia.sql`; `partido_tse.py` gera `0300_partido.sql` a partir do arquivo de candidaturas do TSE; `gerar_palavras.py` gera `0400_palavra_senha.sql` a partir de `palavras_senha.txt` e `bloqueio_palavras.txt`; `populacao_anual.py` baixa a estimativa do IBGE e gera a troca anual da população (seção 8.16) |
| `exemplo/` | `gerar_exemplo.py` gera `0100_exemplo.sql`: dados e contas fictícios só para teste local. Nunca aplicar no Supabase |
| `testes/` | Provas com PGlite (Postgres em Node). `node_modules` fica fora do git |

## 2. Ordem de aplicação no Supabase

Banco novo, do zero:

1. Aplicar as 90 migrações de `migracoes/`, na ordem do nome. A 1ª instala `ltree` no schema `extensions` (pgcrypto, unaccent e pg_trgm já estão lá).
2. Aplicar as 4 cargas de `cargas/`, na ordem do nome (seções 4 e 8.4).
3. Criar a chave do CPF no Vault (seção 3).
4. No painel do Supabase, expor o schema na API (seção 6).
5. Criar o primeiro administrador da plataforma (seção 8.5).
6. Ligar o `pg_net` e o `pg_cron` e guardar a chave do envio no Vault, antes da migração 75 (seção 8.26).

Banco de produção: as 90 migrações e as 4 cargas estão aplicadas. As 2 da versão 23 (onda B23) entraram em 31/12/2026:

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202701090900_codigo_com_bilhete.sql` | Bilhete de 60 segundos para o código das telas restritas (seção 8.39) |
| 2 | `202701090910_tentativas_por_origem.sql` | Tentativa de outra origem não gasta o código de senha (seção 8.40) |

1 tabela nova, com RLS e sem `grant`: `acesso_bilhete`. 2 colunas novas em `senha_codigo`. 2 funções novas com `grant` para `anon` e `authenticated`: `acesso_abrir` e `acesso_conferir`. `meus_acessos`, `senha_codigo_pedir` e `senha_codigo_usar` mudam de texto, sem mudar de parâmetros. O banco foi antes da web (seção 13.0n). A prova 74 volta e aplica de novo.

As da versão 22 (onda B22) entraram em 31/12/2026:

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202701080900_sobras_pelo_texto_oficial.sql` | As sobras seguem a Resolução TSE nº 23.677/2021, com a fase de cada cadeira (seção 8.6) |
| 2 | `202701080910_codigo_por_origem_nova.sql` | O pedido de código de origem nova não gasta o limite da pessoa (seção 8.37) |
| 3 | `202701080920_emails_enviados.sql` | `plataforma_emails` com filtro, páginas e endereço mascarado (seção 8.38) |

2 tabelas novas, com RLS e sem `grant`: `regra_eleitoral` e `conta_origem`. Colunas novas: 1 em `email_parametro` e 1 em `email_envio`. 5 funções novas, internas: `regra_eleitoral_de`, `cadeiras_distribuir`, `cenario_quociente`, `origem_entrou` e `email_mascarado`. `quociente_distribuir` sai: `cadeiras_distribuir` toma o lugar dela. `cenario_conta` e `senha_codigo_pedir` mudam de texto. `email_enviar` e `plataforma_emails` mudam de parâmetros. Nenhum cenário gravado muda de número digitado; a conta dele segue a regra nova. Aplique antes de publicar a web (seção 13.0m). A prova 72 volta e aplica de novo.

A da versão 21 (onda B20) entrou em 30/12/2026:

| Arquivo | O que faz |
|---|---|
| `202701070900_faixa_do_ano.sql` | A criação e "Mudar dados" usam a mesma faixa do ano da eleição (seção 8.36) |

2 funções novas, internas, sem `grant`: `eleicao_faixa` e `eleicao_ano_ler`. 3 funções mudam de texto: `candidatura_gravar`, `organizacao_candidatura_criar` e `listas_cadastro`. Nenhuma tabela, coluna ou permissão de tela muda. Nenhuma candidatura existente muda. Aplique antes de publicar a web (seção 13.0l). A prova 69 volta e aplica de novo.

A da versão 20 (onda B19) entrou em 30/12/2026:

| Arquivo | O que faz |
|---|---|
| `202701060900_mudar_ano_da_eleicao.sql` | "Mudar dados" aceita o ano da eleição, na organização e na plataforma (seção 8.35) |

Nenhuma tabela, coluna ou função nova. 4 funções mudam de texto: `candidatura_gravar`, `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` e `plataforma_candidatura_json`. Nenhuma permissão muda. Nenhuma candidatura existente muda. Aplique antes de publicar a web (seção 13.0k). A prova 67 volta e aplica de novo.

As 4 da versão 19 (onda B17) entraram numa transação só em 30/12/2026, na ordem do nome:

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202701050900_ano_da_eleicao.sql` | cria `eleicao_proxima`; a candidatura nova sem ano recebe o do cargo; `listas_cadastro` devolve `eleicoes` (seção 8.31) |
| 2 | `202701050910_limite_de_emails.sql` | o total por dia não passa com pedidos simultâneos; "Esqueci a senha" ganha limite por origem (seção 8.32) |
| 3 | `202701050920_aviso_de_acesso_novo.sql` | quem já tem conta e ganha outro acesso recebe 1 e-mail (seção 8.33) |
| 4 | `202701050930_mudar_final_do_link.sql` | cria `link_final_mudar`; o final antigo continua a abrir o convite (seção 8.34) |

Nenhuma tabela nova. 1 função nova com `grant` para `anon` e `authenticated`: `link_final_mudar`. As outras 4 são internas: `eleicao_proxima`, `codigo_cabe_na_origem`, `nome_no_email` e `acesso_ganho`. Colunas novas: 2 em `email_parametro` e 1 em `link`. Nenhuma carga nova. Nenhuma candidatura existente muda. Aplique antes de publicar a web (seção 13.0j). A prova 65 volta e aplica de novo cada uma das 4.

A da versão 18 (onda B14) entrou em 29/12/2026: `202701040900_perfis_do_lugar.sql` (seção 8.30).

As 4 da versão 16 (onda B12) entraram juntas, numa transação só, na ordem do nome:

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202701020900_final_do_link.sql` | as mensagens de `slug_em_uso` e `slug_reservado` dizem "final do link", em 5 funções |
| 2 | `202701020910_email_envio.sql` | cria o envio de e-mail: `email_parametro`, `email_envio`, `email_enviar`, a conferência da resposta e `plataforma_emails` (seção 8.26) |
| 3 | `202701020920_aviso_da_conta.sql` | conta nova e senha nova avisam a pessoa por e-mail; 9 funções devolvem `aviso_email` (seção 8.27) |
| 4 | `202701020930_senha_por_codigo.sql` | cria `senha_codigo`, `senha_codigo_pedir` e `senha_codigo_usar` (seção 8.28) |

3 tabelas novas, com RLS e sem `grant`. 3 funções novas com `grant` para `anon` e `authenticated`: `senha_codigo_pedir`, `senha_codigo_usar` e `plataforma_emails`, que só responde ao administrador da plataforma. As outras 8 são internas. Nenhuma função muda de assinatura. Nenhuma carga nova. Publique a web desta versão e aplique logo depois (seção 13.0g). A prova 59 volta e aplica de novo cada uma das 4.

As 7 da versão 15 (onda B9), sobre as 66 primeiras, entraram numa transação só em 28/12/2026:

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202701010900_pediu_para_sair.sql` | "Pediu para sair" retira a autorização de mensagens na mesma gravação; o convite devolve a autorização por ato da própria pessoa (seção 8.18) |
| 2 | `202701010910_financeiro_so_com_permissao.sql` | gastos só para o Acesso total e para o perfil que recebeu a permissão dele; a permissão não combina com área restrita; nenhuma resposta a quem não tem a permissão fala de gastos (seção 8.23) |
| 3 | `202701010920_historico_sem_gastos.sql` | o Histórico da candidatura, da organização e da plataforma sem os gastos, para quem não tem a permissão; o texto passa a "Pessoa de fora da sua área" (seções 8.21 e 8.23) |
| 4 | `202701010930_populacao_base.sql` | cria a tabela `populacao_base` e a função `populacao_listar` (seção 8.16) |
| 5 | `202701010940_populacao_2026.sql` | população dos 5.571 municípios pela estimativa do IBGE para 2026 |
| 6 | `202701010950_campos_do_convite.sql` | campo sem uso deixa de ser aceito; declaração de 16 anos ou mais; ano da eleição e nome completo no convite; termo do cadastro na versão 2 (seção 8.24) |
| 7 | `202701011000_area_de_atuacao_e_origem.sql` | filtro e coluna da área de atuação; entradas por link e por QR (seção 8.25) |

1 tabela nova, `populacao_base`, com RLS e sem `grant`. 1 função nova da tela, `populacao_listar`, com `grant` para `anon` e `authenticated`. As outras funções novas são internas: `perfil_sem_gastos`, `perfil_oculto`, `exigir_quem_da_financeiro`, `planilha_desconhecida`, `historico_de_gasto` e `detalhe_sem_gasto`. Nenhuma função muda de assinatura e nenhuma coluna sai. As cargas `0100` e `0200` já saem com os valores novos, para banco do zero; não rode as cargas de novo na produção. Publique primeiro a web desta versão: ela atende o banco com 50 a 73 migrações (seção 13.0f). A prova 55 volta e aplica de novo cada uma das 7.

As 16 das versões 9 a 14 (ondas B3 a B8), sobre as 50 primeiras, entraram numa transação só em 27/12/2026:

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612261100_perfil_repetido.sql` | `perfil_criar` e `perfil_mudar` com nome repetido devolvem `perfil_repetido`, não o erro cru do banco |
| 2 | `202612261110_pedidos_no_inicio.sql` | `inicio.acoes` traz os pedidos de acesso à equipe que esperam resposta (seção 8.14) |
| 3 | `202612261120_limites_do_acesso.sql` | `financeiro`, `so_propria_rede` e `preso_a_regiao` em `meus_acessos` |
| 4 | `202612261130_palavras_reservadas.sql` | 8 palavras reservadas a mais: 7 que só a web recusava e `integracao`; a lista única fica com 50 (seção 8.15) |
| 5 | `202612261140_boa_esperanca_do_norte.sql` | população de Boa Esperança do Norte (MT), de 0 para 5.877 (seção 8.16) |
| 6 | `202612270900_erro_de_gravacao.sql` | cria `erro_de_gravacao`, a regra única do erro de restrição; `perfil_criar` e `perfil_mudar` passam por ela (seção 8.17) |
| 7 | `202612270910_erro_de_regiao.sql` | `regiao_criar` e `regiao_mudar` passam pela mesma regra |
| 8 | `202612270920_erro_de_restricao.sql` | `gasto_incluir`, `pagamento_incluir`, `link_criar` e `organizacao_ajustar` passam pela mesma regra |
| 9 | `202612270930_populacao_sorriso_nova_ubirata.sql` | população de Sorriso, de 110.635 para 124.665, e de Nova Ubiratã, de 11.530 para 9.760 (seção 8.16) |
| 10 | `202612280900_autorizacao_de_mensagens.sql` | cria `autorizam_mensagens` e o índice `consentimento_mensagens`; filtro `sem_mensagens`; campo `mensagens` nas linhas de pessoa e nas planilhas; `pessoa_acao` recusa contato por mensagem com quem não autorizou; `listas_cadastro` com as opções do filtro; o número `sem_contato` passa a se chamar "Sem contato" (seção 8.18) |
| 11 | `202612280910_acoes_e_ritmo_da_meta.sql` | `inicio` conta só quem autorizou em "Chame" e "Dê boas-vindas"; `inicio` e `meta_listar` trazem o que a conta do prazo usa (seção 8.19) |
| 12 | `202612280920_gasto_na_prestacao_de_contas.sql` | `gasto_mudar` aceita `lancado_spce`, também depois da aprovação |
| 13 | `202612280930_fonte_do_cenario.sql` | `cenario_gravar` confere `parametros.fonte` |
| 14 | `202612290900_so_a_propria_area.sql` | nenhuma resposta traz pessoa de fora da área de quem pede: cria `na_area` e `trilha_na_area`, e 9 funções passam por elas (seção 8.20) |
| 15 | `202612300900_historico_so_a_area.sql` | o Histórico e a planilha dele param na área de quem pede: cria `historico_fora`, e `historico_pagina` passa por ela (seção 8.21) |
| 16 | `202612310900_quem_veio_de_fora.sql` | Quem trouxe quem mostra toda pessoa da área: cria `rede_de_fora` (seção 8.22) |

Nestas 16, nenhuma tabela nova. 1 função nova da tela, `rede_de_fora`, com `grant` para `anon` e `authenticated`, como as outras. A saída de `redes_de`, interna, ganha 1 coluna: a função sai e volta na mesma transação. As outras funções novas são `erro_de_gravacao`, `autorizam_mensagens`, `na_area`, `trilha_na_area`, `linhas_na_area` e `historico_fora`, internas: `anon` e `authenticated` não as executam. As provas 35, 38, 41, 44, 47 e 50 voltam e aplicam de novo cada uma das 16.

As 20 das versões 7 e 8, sobre as 30 primeiras, entraram numa transação só em 25/12/2026. As 9 da versão 8 (onda B2):

| Passo | Arquivo | O que faz |
|---|---|---|
| 12 | `202612250900_chave_gravacao.sql` | chave única por gravação: a mesma ação não grava 2 vezes (seção 8.12) |
| 13 | `202612250910_partido_da_frente.sql` | candidatura com Frente ativa não mostra partido nem número fora de Ajustes (seção 10) |
| 14 | `202612250920_origem_e_entrada.sql` | origem que o cliente não escolhe; espera por origem e e-mail na senha errada; sessão velha apagada (seção 8.2) |
| 15 | `202612250930_destino_da_leitura.sql` | a leitura exige o destino da tela (seção 8.13) |
| 16 | `202612250940_convite_sem_aviso.sql` | o convite não diz que um e-mail, CPF ou rede social já existe (seção 7.4) |
| 17 | `202612250950_exclusao_na_trilha.sql` | a exclusão do titular chega à trilha e ao segmento (seção 8.1) |
| 18 | `202612251000_contrato_das_telas.sql` | `dado_pessoal` e `editar` em `meus_acessos`; `planilhas_contar`; `gestao_resumo`; rótulos; ponto de milhar |
| 19 | `202612251010_planilha_em_paginas.sql` | `planilha_pagina`; `planilha` de pessoas e lideranças por conjunto (seção 11.2) |
| 20 | `202612251020_pedido_de_acesso.sql` | o link de equipe cria pedido de acesso (seção 8.14) |

Nenhuma carga nova. 3 tabelas novas: `gravacao_chave`, `entrada_espera` e `pedido_acesso`, com RLS e sem `grant`. Nenhuma função pública muda de assinatura. A prova 32 volta e aplica de novo cada uma das 9.

As 11 da versão 7 (onda B1):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612240900_conta_da_rede.sql` | a candidatura sai da conta; 7 e 14 dias pelo calendário de São Paulo; diretas pela região do perfil; a regra vai para `conta_pessoas`, embutida nas consultas; `numeros` com 1 leitura (seção 9) |
| 2 | `202612240910_filtro_unico.sql` | filtro com `chaves`; `mapa_dados` e `rede_abrir` com `p_filtro`; `rede_abrir` com `p_raizes`; as 4 saídas pela mesma regra (seção 9.1) |
| 3 | `202612240920_liderancas_por_atividade.sql` | `liderancas_listar` |
| 4 | `202612240930_dado_pessoal.sql` | link, busca e gasto sem dado pessoal para quem não tem a permissão (seção 8.10) |
| 5 | `202612240940_perfil_criado.sql` | o perfil criado abre Equipe, Ajustes, metas e Pedidos, com teto (seção 8.9) |
| 6 | `202612240950_historico_planilhas.sql` | Histórico para o perfil criado, dia de São Paulo, planilha com total e corte avisado, planilhas novas, `plataforma_planilha` |
| 7 | `202612241000_soma_da_plataforma.sql` | `totais` em `plataforma_resumo`; `organizacoes` em `campanha_abrir` |
| 8 | `202612241010_convites.sql` | `link_mudar`, `link_dias`, quem liga e desliga, `link_listar` com 1 leitura |
| 9 | `202612241020_convite_de_candidatura.sql` | convite vencido não liga; repetir não tem efeito |
| 10 | `202612241030_indices.sql` | 5 índices medidos (seção 11.1) |
| 11 | `202612241040_resumo_dia_parado.sql` | `resumo_dia` deixa de ser gravada; a tabela fica |

Na versão 7, nenhuma carga nova e nenhuma tabela nova. `mapa_dados` e `rede_abrir` trocam de assinatura: a antiga sai e a nova entra na mesma transação, com valor padrão nos parâmetros novos. A web que está no ar segue sem mudança. A prova 25 aplica e volta 1 por vez, e compara as chamadas antigas.

Banco de produção, com as 29 primeiras e as 4 cargas já aplicadas (versão 6, aplicada em 24/12/2026; leitura com login depois de 1 minuto de sessão):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612231600_sessao_em_leitura.sql` | `conta_atual` não renova `usada_em` em transação só de leitura; `acesso_contexto` e as 22 funções de tela com login que estavam `STABLE` passam a `VOLATILE`; recarrega o cache do PostgREST com `notify pgrst` (seção 8.8) |

Nenhuma carga nova, nenhuma tabela, nenhum `grant`. A prova 21 mostra o defeito com as 29 primeiras, aplica a migração, volta e aplica de novo.

Banco de produção, com as 25 primeiras e as 4 cargas já aplicadas (versão 5, nome que aparece e organização que escolhe aparecer; aplicado em 07/12/2026):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612061800_nome_exibicao.sql` | colunas `conta.nome_exibicao` e `pessoa.nome_exibicao`; `norm_nome_exibicao`, `nome_mostrar`, gatilhos `pessoa_nome_exibicao` e `conta_nome_exibicao`; `conta_nome_mudar`; as saídas com nome passam por `nome_mostrar` (seção 8.7) |
| 2 | `202612061801_exibicao_organizacao.sql` | troca a restrição `organizacao_regra_partido_frente` por `organizacao_regra_partido_frente_exibicao` (Partido com `marca` ou `nada`); `apresentacao`, `quem_ve`, `organizacao_ajustar`, `plataforma_organizacao_criar` (Frente nasce com `nada`), `organizacao_resumo` (seção 10) |
| 3 | `202612061802_candidatura_ajustar.sql` | `candidatura_gravar` (interna), `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` com partido, cargo, UF, município e número; `historico_listar` sem partido e número para a Frente |
| 4 | `202612061803_permissoes_a5.sql` | `revoke` de `public` em todo o schema e `grant` de `conta_nome_mudar` e `organizacao_candidatura_ajustar` para `anon` e `authenticated` |

Nenhuma carga nova. A prova 19 monta o estado de produção (conferido por md5 com o catálogo do Arquivologia em 06/12/2026), grava dados (contas sem nome de exibição, organizações com cada exibição), aplica as 4, volta as 4 e aplica de novo.

Banco de produção da versão 4, com as 19 primeiras e as 4 cargas já aplicadas (aplicado em 06/12/2026):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612061700_filtros_rede_links.sql` | filtros `entrada_de`, `entrada_ate` e `sub_rede_de`; filtro `fonte` sem a própria fonte; `novos_14d` em `rede_abrir`; cadastros de `link_listar` pela conta única; `link_reativar` |
| 2 | `202612061701_metas.sql` | colunas `meta.criado_por`, `meta.criado_em`, `meta.removido_em` e `campanha.meta_ate`; `meta_listar`, `meta_gravar`, `meta_tirar`; `regiao_listar` com meta e número atual |
| 3 | `202612061702_ajustes_candidatura.sql` | coluna `campanha.convite_texto`; `campanha_abrir`, `campanha_ajustar`; `convite_abrir` devolve `texto` |
| 4 | `202612061703_simular_votos.sql` | colunas `aliado.removido_em`, `cenario.mudado_em`, `cenario.removido_em`; aliados, cenários e `cenario_calcular` |
| 5 | `202612061704_gastos_planilhas_historico.sql` | `gasto_listar` com saldo e totais; `gasto_mudar`; planilhas novas; `plataforma_historico` sem detalhe onde a plataforma não é membro |
| 6 | `202612061705_permissoes_telas.sql` | `revoke` de `public` em todo o schema e `grant` das 14 funções novas da tela para `anon` e `authenticated` |

Nenhuma carga nova. A prova 16 monta o estado de produção (conferido por md5 com o catálogo do Arquivologia em 06/12/2026), aplica as 6, volta as 6 e aplica de novo.

Banco de produção da versão 3, com as 13 primeiras já aplicadas (aplicado em 06/12/2026):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612061600_contas.sql` | `conta`, `sessao`, `plataforma_admin`, `palavra_senha`; `membro.usuario` passa a apontar para `conta`; perfis de organização da seção 8.6. Para com `membro_nao_vazio` se `membro` tiver linha |
| 2 | `202612061601_login.sql` | `conta_atual()`, regra da senha, senha inicial, `entrar`, `sair`, `senha_trocar`, `conta_minha` |
| 3 | `202612061602_organizacao_ve_tudo.sql` | troca `auth.uid()` por `conta_atual()`; a organização abre e edita as candidaturas dela |
| 4 | `202612061603_plataforma.sql` | funções `plataforma_*` |
| 5 | `202612061604_permissoes_contas.sql` | RLS e `revoke` nas tabelas novas; `grant` das funções com login para `anon` e `authenticated` |
| 6 | `202612061605_escopo_sem_pessoa.sql` | corrige `no_escopo` para acesso sem pessoa ligada (seção 12) |
| 7 | `cargas/0400_palavra_senha.sql` | 1.611 palavras da senha inicial |
| 8 | `select multiplica.plataforma_iniciar('<nome>', '<e-mail>');` | primeiro administrador; devolve a senha inicial 1 vez |

Não aplicar `exemplo/0100_exemplo.sql` no Supabase. O arquivo para sozinho quando encontra o papel `supabase_admin`.

Para voltar: aplicar os arquivos de `voltas/` na ordem inversa do nome. Para voltar só as 2 da versão 23, depois de voltar a web: `202701090910` e `202701090900`, nessa ordem. Para voltar as 3 da versão 22, depois das da 23: `202701080920`, `202701080910` e `202701080900`, nessa ordem. Essas voltas devolvem os textos e apagam as 2 tabelas e as 2 colunas novas. Para voltar só a da versão 21, depois delas: `202701070900`. Essa volta devolve os 3 textos e tira as 2 funções. Para voltar só a da versão 20, depois dela: `202701060900`. Essa volta devolve os 4 textos, e o ano já trocado fica. Para voltar só as 4 da versão 19, depois dela: `202701050930` até `202701050900`, nessa ordem. Essa volta apaga as 5 funções e as 3 colunas novas. Cada final antigo vira um link comum da mesma candidatura ou organização, e o convite já enviado continua a abrir. O ano já gravado fica. Para voltar só a da versão 18, depois delas: `202701040900`. Essa volta apaga `plataforma_perfis`, e a web volta a mostrar só os perfis em uso. Para voltar só a da versão 17, depois dela: `202701030900`. Para voltar só as 4 da versão 16, depois dela: `202701020930` até `202701020900`, nessa ordem. Essa volta apaga as 3 tabelas, com o registro dos envios, e a tarefa do `pg_cron`. Senha criada por código continua a valer. Para voltar só as 7 da versão 15, depois das 4: `202701011000` até `202701010900`, nessa ordem. Essa volta devolve o texto anterior das funções, apaga as 7 novas e `populacao_base`, e devolve a população de antes. Ela não devolve a permissão financeira ao perfil que a perdeu, nem a autorização retirada por "Pediu para sair". Para voltar só a da versão 14: `202612310900`, depois das 7. Essa volta apaga `rede_de_fora`, e a árvore volta a dizer só quantas pessoas não aparecem. Para voltar só a da versão 13: `202612300900`, depois da 14. Essa volta devolve o texto anterior de `historico_pagina`, apaga `historico_fora` e traz de novo o defeito da seção 8.21. Para voltar só a da versão 12: `202612290900`, depois da 13. Essa volta devolve o texto anterior das 9 funções, apaga as 3 novas e traz de novo o defeito da seção 8.20. Para voltar só as 4 da versão 11: `202612280930` até `202612280900`, nessa ordem. Essa volta devolve o texto anterior das 14 funções, apaga `autorizam_mensagens` e o índice dela e devolve o nome "Falta chamar". Para voltar só as 4 da versão 10: `202612270930` até `202612270900`, nessa ordem. Essa volta devolve o texto anterior das 8 funções, apaga `erro_de_gravacao` e devolve a população do Censo 2022 aos 2 municípios. Para voltar só as 5 da versão 9: `202612261140` até `202612261100`, nessa ordem. Essa volta devolve o texto anterior das 4 funções, tira as 8 palavras e devolve a população 0. Para voltar só as 9 da versão 8: `202612251020` até `202612250900`, nessa ordem. Essa volta apaga `gravacao_chave`, `entrada_espera` e `pedido_acesso` com o conteúdo. O texto apagado da trilha não volta. Link do tipo `repetido` é apagado, porque a versão 7 não conhece o tipo. Para voltar só as 11 da versão 7: `202612241040` até `202612240900`, nessa ordem. Essa volta devolve o texto anterior das funções, tira as novas e refaz `resumo_dia` a partir de `pessoa`; o que `link_mudar` gravou fica. Para voltar só a da versão 6: `202612231600`. Essa volta traz de novo o defeito da seção 8.8. Para voltar só as 4 da versão 5: `202612061803` até `202612061800`, nessa ordem. Essa volta devolve as funções mudadas com o texto exato da versão 4 e apaga as colunas `nome_exibicao` com o conteúdo. A volta da `202612061801` para com `partido_com_nada` se algum Partido estiver com `nada`: a restrição antiga só aceita a marca. Mude o Partido para `marca` antes de voltar. Para voltar só as 6 da versão 4: `202612061705` até `202612061700`, nessa ordem. Essa volta devolve as funções mudadas com o texto exato da versão 3 e apaga o que só existe na versão 4: o texto curto do convite (`convite_texto`), o prazo da meta da campanha (`meta_ate`), as metas gravadas por `meta_gravar` e as tiradas, e os aliados e cenários tirados. Metas, aliados e cenários que vieram de antes ficam. Para voltar as 6 da versão 3: `202612061605` até `202612061600`, nessa ordem. A volta da `202612061600` para com `membro_nao_vazio` se `membro` tiver linha e com `perfil_de_organizacao` se houver perfil personalizado de organização: as duas coisas dependem do login próprio. A volta apaga `conta`, `sessao`, `plataforma_admin` e `palavra_senha` com o conteúdo. A volta da 1ª migração apaga o schema e deixa as extensões, porque pgcrypto, unaccent e pg_trgm servem a outros schemas. Tirar `ltree` à mão só se nenhum schema usar.

Migração futura que criar tabela ou função repete o padrão da 13ª e da 18ª: RLS ligado, `revoke` geral (inclusive de `public`: função criada nasce executável por `public`) e `grant execute` só no que a tela chama. Função com login é `VOLATILE`, mesmo quando só lê (seção 8.8).

## 3. Chave do CPF no Vault

As migrações não criam a chave. O CPF é gravado cifrado (`pgp_sym_encrypt`) e com um hash HMAC-SHA256 para a unicidade. As duas contas usam o segredo `multiplica_cpf` do Vault.

Rodar uma vez, no editor SQL do Supabase, antes do primeiro cadastro com CPF:

```sql
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'multiplica_cpf',
                           'Chave do CPF da Multiplica. Não trocar: o CPF gravado deixa de abrir.');
```

O comando gera a chave dentro do banco, sem mostrar o valor. Sem a chave, o cadastro com CPF devolve `chave_cpf_ausente`; o cadastro sem CPF segue normal. Trocar ou apagar a chave deixa os CPFs gravados ilegíveis e quebra a conferência de CPF repetido.

## 4. Partidos do TSE

Fonte oficial: o arquivo de candidaturas dos dados abertos do TSE.

| Item | Valor |
|---|---|
| Link | `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2026.zip` |
| Ano usado | 2026 |
| Data do download | 06/12/2026 (arquivo gerado pelo TSE em 06/12/2026, às 08h30) |
| Conteúdo | 29 CSVs (Brasil, `BR` e 27 UFs), separador ponto e vírgula, latin-1 |
| Colunas lidas | `NR_PARTIDO`, `SG_PARTIDO`, `NM_PARTIDO` |
| Partidos | 30. Nenhuma sigla repetida, nenhum número repetido |
| Conferência | o CSV do Brasil e a soma dos CSVs por UF dão os mesmos 30 partidos |

Limite da fonte: o arquivo traz os partidos com candidatura em 2026, não o cadastro de partidos registrados no TSE. Partido registrado sem candidatura em 2026 não entra. A página do cadastro (`tse.jus.br/partidos/partidos-registrados-no-tse`) recusou o acesso automático (403) em 06/12/2026.

Os nomes ficam como estão no arquivo do TSE, em maiúsculas. O nome do PSTU vem com 2 espaços seguidos e ficou assim.

O zip traz dado pessoal de candidato e não vai para o git. Para gerar de novo:

```
py -3.12 -I banco/cargas/partido_tse.py <pasta fora do repositório>/consulta_cand_2026.zip <data do download AAAA-MM-DD>
```

O script lê só as 3 colunas do partido, confere os 2 caminhos e para se houver sigla ou número repetido.

## 5. Como a tela chama o banco

1. Tudo por RPC no schema `multiplica`. No supabase-js: `supabase.schema('multiplica').rpc('convite_abrir', { p_slug })`.
2. Sempre por POST (o padrão do `rpc`). `convite_abrir`, `convite_cadastrar` e o limite de tentativas gravam, e o PostgREST abre GET em transação só de leitura. Função `STABLE` ou `IMMUTABLE` também roda em transação só de leitura, inclusive em POST (seção 8.8).
3. Funções públicas devolvem `{"ok": true, ...}` ou `{"ok": false, "erro": "<código>", "mensagem": "<texto>"}`. O erro volta como resposta para o limite de tentativas ficar gravado.
4. Funções com login levantam erro: o PostgREST devolve HTTP 400 com `message` = código e `details` = texto em português.
5. `p_acesso` é o `acesso` de `meus_acessos()`: o id da linha em `membro` ou, para a organização que abre uma candidatura dela, o id da campanha. Toda função com login confere se o acesso é da conta da sessão e está ativo.
6. Login próprio, sem o Supabase Auth. A tela chama `entrar(p_email, p_senha)`, guarda o `token` em `sessionStorage` (ou em `localStorage`, se a pessoa marcar "Manter neste aparelho", `PROJETO.md` seção 8.2) e manda em toda chamada o cabeçalho `x-multiplica-sessao: <token>`. No supabase-js: `createClient(url, chave_anon, { global: { headers: { 'x-multiplica-sessao': token } } })`. A chave usada é a `anon`; quem decide é a sessão.
7. Sem cabeçalho, com token desconhecido, com sessão vencida ou encerrada, ou com a conta inativa, toda função com login levanta `sessao_invalida`: a tela volta para a entrada. Com `trocar_senha`, a tela abre a troca da senha inicial.
8. Número clicável: cada número traz `chave`. A lista que soma o número é `pessoas_listar(p_acesso, {"chave": "<chave>"})`; para `cidades`, é `mapa_dados(p_acesso, 'rede_total')`.
9. Toda chamada que grava leva 1 chave nova no cabeçalho `x-multiplica-chave` (seção 8.12).
10. Desde a versão 4, os números novos trazem `filtro`: o filtro de `pessoas_listar` que abre a lista com o mesmo total. Valem para cada dia de `link_listar`, cada link, cada fonte do Início, cada meta e cada região. O dia do crescimento do Início abre com `{"entrada_de": dia, "entrada_ate": dia}`.

## 6. O que fazer no painel do Supabase

1. Settings, API, Exposed schemas: incluir `multiplica`. Sem isso, o PostgREST não enxerga as funções.
2. Authentication: a MultipliqueAi não usa. A conta fica em `multiplica.conta`. `equipe_incluir` cria a conta pelo e-mail, se não existir, e devolve a senha inicial 1 vez.
3. Conferir que o PostgREST repassa o cabeçalho `x-multiplica-sessao` em `request.headers` (o Supabase repassa todo cabeçalho da chamada).
4. Conferir que o PostgREST repassa `cf-connecting-ip` em `request.headers`. O limite por origem usa esse cabeçalho. Sem ele, usa o último item de `x-forwarded-for`, nunca o primeiro, que o cliente pode escrever. Sem cabeçalho, todas as chamadas caem na mesma origem (`sem-origem`).
5. Rodar o Security Advisor depois de aplicar.

## 7. Funções públicas (anon e authenticated)

| Função | Entrada | Saída | Limite por origem |
|---|---|---|---|
| `entrar(p_email text, p_senha text)` | e-mail (maiúsculas e espaços não importam) e senha | `ok`, `token` (64 caracteres hexadecimais, 1 vez), `expira_em`, `trocar_senha`, `nome`, `plataforma`. Recusa: `entrada_recusada`, a mesma resposta para e-mail inexistente, senha errada, conta inativa e espera (seção 8.2). Na espera, vem também `espere_segundos` | 30 em 10 min |
| `senha_codigo_pedir(p_email text)` | e-mail | `ok`, igual com e sem conta. Sem a chave do envio: `email_nao_configurado` (seção 8.28) | 10 em 10 min |
| `senha_codigo_usar(p_email text, p_codigo text, p_nova text)` | e-mail, o código de 6 números e a senha nova | `ok`. Recusa: `codigo_invalido` ou a regra da senha | 30 em 10 min |
| `acesso_conferir(p_bilhete text, p_sessao text)` | o bilhete e a prova da sessão | `true` ou `false`. Só o servidor da web chama (seção 8.39) | sem limite: 1 leitura por chave |
| `sair()` | o cabeçalho da sessão | `ok`. Encerra a sessão do cabeçalho. Sem sessão, responde `ok` igual | sem limite |
| `convite_abrir(p_slug text)` | slug do link | `ok`, `slug`, `tipo` (pessoal, nomeado, equipe, candidatura). No link de equipe, `espera_aprovacao` = verdadeiro e `email` em `campos`, `rotulo` (nomeado), `quem_chamou` (primeiro nome; nome de urna quando é o candidato), `trazidas` (link pessoal: indicações diretas), `apresentacao` (seção 10; desde a versão 15, a candidatura traz `eleicao_ano`), `campos` (opcionais ligados), `termos` [`tipo`, `versao`, `texto`, `obrigatorio`] (sem o termo `organizacao`), `texto` (texto curto do convite que a campanha gravou em `campanha_ajustar`, ou nulo; versão 4), `quem_ve` (quem guarda e vê o cadastro: o nome completo de quem concorre, desde a versão 15, e, se houver, a organização; na Frente, sem partido), `exclusao` ("Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados."). Soma 1 visita em `link_dia` | 120 em 10 min |
| `convite_cadastrar(p_slug text, p_dados jsonb)` | `nome`, `pais` (ISO2, padrão BR), `celular`, `municipio` (código IBGE), `canal` (`link` ou `qr`), `consentimentos` {`cadastro`, `mensagens`} (`organizacao` é ignorado); e, se a campanha ligou: `email`, `cpf`, `tem_16_anos` (campo `nascimento` ligado: só `true` entra, e nada é guardado), `segmento`, `cep`, `redes` [{`rede`, `conta`}]. Campo antigo (data de nascimento, rua, número, complemento, bairro, título, zona e seção) é ignorado (versão 15, seção 8.24) | `ok`, `slug` (link pessoal novo), `nome` (como ficou gravado), `nivel` (posição na rede), `situacao`. No link de equipe, `espera_aprovacao` = verdadeiro. Celular repetido: `erro` = `celular_ja_na_rede`; `link` só quando o primeiro nome também bate (seção 7.1) | 20 em 10 min |
| `listas_cadastro()` | | `ok`, `paises` [`iso2`, `nome`, `ddi`], `ddds` [`ddd`, `uf`], `ufs`, `redes` [`chave`, `nome`, `prefixo`, `dica`, `exemplo`, `regra`], `segmentos`, `filtra_segmento` (versão 15: o banco aceita o filtro da área de atuação), `autorizacoes` [`chave`, `nome`] (versão 11), `eleicoes` {cargo: ano} (versão 19), `eleicao_faixa` {`de`, `ate`} (versão 21) | 60 em 10 min |
| `municipios_buscar(p_texto text, p_uf text default null)` | texto (2 letras ou mais, sem acento ou com) e UF opcional | `ok`, `municipios` [`cod`, `nome`, `uf`], até 20, quem começa com o texto primeiro, depois pela população | 300 em 10 min |
| `titular_pedir(p_slug text, p_pais text, p_celular text, p_tipo text)` | o link pessoal da própria pessoa, o país e o celular dela, e o tipo: `excluir` ou `parar_mensagens` | `ok`, `tipo`, `mensagem`. A mesma resposta para pedido aceito e para dados que não batem (seção 7.3). `revogar_organizacao` devolve `tipo_indisponivel` | 10 em 10 min |

Campo que a campanha não ligou em `campos_cadastro` é ignorado: não é gravado.

As 9 públicas têm `grant` para `anon` e `authenticated`.

### 7.1 Celular já cadastrado

`convite_cadastrar` só devolve o link de quem já está na rede quando o celular e o primeiro nome batem com o cadastro. O primeiro nome é comparado sem acento, em minúsculas e sem espaço sobrando.

| Situação | Resposta |
|---|---|
| Celular e primeiro nome batem, pessoa ativa, link ativo | `ok: false`, `erro: celular_ja_na_rede`, `mensagem`, `link` (slug de quem já está) |
| Só o celular bate; nome vazio; pessoa removida | `ok: false`, `erro: celular_ja_na_rede`, `mensagem`: "Este celular já está na rede. Confira o nome ou fale com quem te chamou." Sem slug, sem nome, sem outro dado |

Motivo: ninguém descobre o nome nem o link de outra pessoa pelo número.

### 7.2 Celular de outro país

Regra do padrão E.164 da UIT, igual para todo país diferente do Brasil:

1. Só dígitos. Espaço, parêntese, ponto, hífen, barra e + são tirados; letra é recusada (`celular_so_digitos`).
2. Número nacional com 4 dígitos ou mais.
3. DDI mais número com até 15 dígitos.
4. Número com + ou 00 na frente vem com o DDI, que tem de ser o do país escolhido (`celular_ddi_diferente`). Sem + nem 00, o número é o nacional.

Grava `+` DDI número. O Brasil segue a regra própria: DDD da tabela `ddd`, 9 e mais 8 dígitos.

As colunas `digitos_min` e `digitos_max` saíram da tabela `pais`, da carga e de `listas_cadastro`: a regra do Brasil não as usava, e as faixas por país vinham de conhecimento geral, sem fonte. A lista de 33 países e DDIs segue igual.

### 7.3 Pedido do titular (LGPD, art. 18; Resolução TSE 23.610, arts. 10 e 33)

1. O slug tem de ser o link pessoal da própria pessoa e o celular tem de ser o dela. O celular passa pela mesma regra do cadastro.
2. `parar_mensagens` revoga na hora o consentimento `mensagens` (grava `revogado_em`) e fica em `pedido_titular` já atendido, com `atendido_por` nulo (atendimento automático). Desde a versão 3, a organização vê o cadastro sempre (`PROJETO.md`, seção 8.6): `revogar_organizacao` devolve `tipo_indisponivel`, com o texto "A organização da candidatura vê o cadastro, como diz o convite. Para sair, peça a exclusão do cadastro." Os consentimentos `organizacao` gravados antes ficam como estão e deixam de valer como trava.
3. `excluir` abre o pedido, com `prazo_em` = `pedido_em` mais 48 horas. Um 2º `excluir` com o 1º aberto não abre outro.
4. A resposta depende só do tipo. Slug errado, link que não é pessoal, link de outra pessoa, celular errado ou em formato inválido: a resposta é a mesma do pedido aceito. A tentativa sem par fica no histórico (`titular_pedir_sem_par`), sem o celular.
5. Tipo fora da lista devolve `tipo_invalido`; `revogar_organizacao` devolve `tipo_indisponivel`. Esses erros não dependem dos dados da pessoa.
6. `pedido_titular` só aceita inclusão e o registro do atendimento (`atendido_em`, `atendido_por`). Outra alteração, exclusão e truncate devolvem `pedido_so_inclusao`.

### 7.4 E-mail, CPF e rede social já cadastrados (versão 8)

O convite não confirma a ninguém que um e-mail, um CPF ou uma rede social já está na candidatura. Os códigos `email_ja_na_rede`, `cpf_ja_na_rede`, `rede_ja_na_rede` e `dado_repetido` não saem mais.

| Situação | O que o banco faz |
|---|---|
| CPF repetido, ou e-mail ou rede social repetidos com o mesmo primeiro nome | É a mesma pessoa. Nenhum cadastro novo. Quem enviou recebe um link do tipo `repetido`, que mostra só o nome do envio |
| E-mail ou rede social repetidos com outro primeiro nome | A pessoa entra sem aquele dado |

A resposta tem os mesmos campos do cadastro novo. A equipe vê o caso no Histórico (`cadastro_dado_repetido`), sem o dado. `titular_pedir` aceita o link `repetido`. O celular repetido segue a seção 7.1.

## 8. Funções com login (sessão no cabeçalho; anon e authenticated)

| Função | Quem | Devolve |
|---|---|---|
| `conta_minha()` | toda sessão, mesmo com troca pendente | `id`, `nome` (o nome que aparece), `nome_completo`, `nome_exibicao`, `email`, `trocar_senha`, `plataforma` |
| `conta_nome_mudar(p_nome_exibicao text)` | todo login (com troca pendente: `trocar_senha`) | o mesmo de `conta_minha`. A conta da sessão muda o próprio nome de exibição; nulo ou vazio volta ao nome completo. Formato da seção 8.7 (`nome_exibicao_invalido`). Grava no histórico (`conta_nome_mudar`, antes e depois) só quando muda |
| `senha_trocar(p_atual, p_nova)` | toda sessão, mesmo com troca pendente | `ok`, `sessoes_encerradas`. Encerra as outras sessões da conta |
| `meus_acessos()` | todo login | [`acesso`, `tipo` (campanha ou organizacao), `campanha_id`, `organizacao_id`, `via_organizacao`, `organizacao`, `nome`, `cargo`, `perfil`, `perfil_tipo`, `destinos`, `dado_pessoal` e `editar` (versão 8, verdadeiro ou falso: o perfil vê dados pessoais; o perfil edita), `financeiro`, `so_propria_rede` e `preso_a_regiao` (versão 9, verdadeiro ou falso; pela organização, os 2 últimos são sempre falso)]. Versão 15: `financeiro` e o destino `gastos` só vêm para quem tem a permissão. Para os outros, a chave não existe. Para Acesso total e perfil personalizado de organização, 1 linha a mais por candidatura ativa da organização, com `acesso` = id da campanha e `via_organizacao` = id da organização |
| `gestao_resumo(p_acesso)` | todo acesso | Versão 8. O número de cada cartão da Gestão, em 1 chamada. Só vem o que o perfil abre: `equipe` {`valor`, `pedidos`} (na organização, `acessos` {`valor`}), `perfis` {`valor`}, `historico` {`valor`}, `metas` {`valor`}, `ajustes` {`situacao`}, `frente` {`ligada`, `lista`}, `simular` {`valor`}, `aliados` {`valor`}, `gastos` {`valor`: saldo a pagar em reais; só com a permissão financeira}, `marca` {`exibicao`} (organização) |
| `planilhas_contar(p_acesso)` | todo acesso | Versão 8. {`<planilha>`: linhas}: quantas linhas cada planilha tem, só das que o perfil baixa. Não grava no histórico |
| `planilha_pagina(p_acesso, p_qual, p_filtro jsonb default '{}', p_depois text default null)` | como `planilha` de `pessoas` e `liderancas` | Versão 8. `qual`, `linhas`, `por_pagina` (10.000), `proxima` (nulo na última) e `total` (só na 1ª página). Passe `proxima` em `p_depois` para a página seguinte. As linhas, a ordem e as colunas são as de `planilha`. Cada página grava no histórico |
| `equipe_pedido_listar(p_acesso)` | Equipe da candidatura | Versão 8. `total`, `linhas` [`pedido`, `pessoa_id`, `pedido_em`, `perfil_id`, `perfil`, `ja_estava`, `link`, `tem_email`, `pode_decidir`; com `ver_dados`, também `nome`, `nome_completo`, `celular`, `email`] (seção 8.14) |
| `equipe_pedido_aprovar(p_acesso, p_pedido, p_dados {email, perfil, regiao} default '{}')` | Equipe com edição, até o teto do perfil | Versão 8. `pedido`, `situacao`, `acesso`, `conta`, `conta_nova`, `senha_inicial` (só para conta nova, 1 vez) |
| `equipe_pedido_recusar(p_acesso, p_pedido)` | Equipe com edição, até o teto do perfil | Versão 8. `pedido`, `situacao` |
| `metricas()` | todo login (antes, sem login) | registro dos números: [`chave`, `rotulo`, `medida`, `cor`, `lista`, `contextos`, `descricao`, `filtro`] |
| `inicio(p_acesso)` | campanha e organização | campanha: `perfil`, `candidatura`, `meu_link`, `acoes` (até 3: `texto`, `chave`, `valor`), `numeros` [`chave`, `rotulo`, `medida`, `cor`, `lista`, `valor`], `meta` {`pessoas`, `valor`} (Acesso total e perfil criado que veem a rede inteira), `crescimento` [`dia`, `entradas`] (30 dias do calendário), `ultimas` (5), `fontes` (`pessoa_id`, `nome`, `novos_14d`, `filtro`). `pedidos_abertos` sai para quem abre a fila (seção 8.9). Organização: o mesmo de `organizacao_resumo` |
| `pessoas_listar(p_acesso, p_filtro jsonb, p_pagina int)` | campanha; organização com `campanha` no filtro | `total`, `pagina`, `por_pagina` (50), `filtro`, `linhas`. Filtro: `chave`, `regiao`, `municipio`, `uf`, `papel`, `situacao`, `fonte`, `indicado_por`, `link`, `rede`, `texto`, `consentimento` (seção 8.18), `segmento` (versão 15: chave da área de atuação), `campanha`, `entrada_de` e `entrada_ate` (AAAA-MM-DD, dia no fuso de São Paulo, os 2 inclusos), `chaves` (versão 7: lista de grupos; a pessoa está em todos), `sub_rede_de` (id de pessoa: a rede abaixo dela, sem ela). `total` é o da lista filtrada. `fonte` conta quem veio pela rede da fonte, sem a própria fonte (a mesma conta de `fontes` no Início). Data ou id inválido: `filtro_invalido`. Sem "ver dados pessoais", `texto` e `link` de alguém dão `sem_permissao` (seção 8.10). Organização com perfil que vê dado pessoal recebe todas as pessoas, sem depender de consentimento, na mesma linha da campanha; "Organização (só números)" recebe `sem_permissao` |
| `liderancas_listar(p_acesso, p_filtro jsonb default '{}', p_pagina int default 1)` | como `pessoas_listar` | Versão 7. `total`, `pagina`, `por_pagina` (50), `filtro`, `linhas`: a linha de `pessoas_listar` com `rede` e `novos_14d`. Ordem: mais entradas em 14 dias; no empate, quem entrou por último. O grupo `liderancas` entra sozinho no filtro |
| `pessoa_abrir(p_acesso, p_pessoa)` | campanha | sem `ver_dados`, `meu_link` só na própria ficha e `entrou_pelo_link` só com link da candidatura (seção 8.10). Ficha: dados da linha, `nome_completo` e `nome_exibicao` (só com `ver_dados`), `cpf_informado` (nunca o CPF), `segmento`, `endereco` (só `cep`), `canal`, `entrou_pelo_link`, `meu_link`, `fonte_inicial`, `trilha`, `redes`, `consentimentos`, `contatos`, `rede` |
| `pessoa_acao(p_acesso, p_ids uuid[], p_acao, p_valor jsonb)` | campanha | `acao`, `afetadas`, `linhas` (planilha). Ações: `registrar_contato` {`tipo`, `resultado`} (versão 8: com edição, ou Liderança; versão 11: `mensagem` só para quem autorizou; versão 15: com `pediu_para_sair`, a saída traz `mensagens_retiradas`, seção 8.18), `marcar_confirmado`, `marcar_pendente`, `mudar_papel` {`papel`}, `nome_exibicao` {`nome_exibicao`} (com edição; vazio volta ao nome completo; sem a chave: `nome_exibicao_invalido`), `remover`, `baixar_planilha` |
| `pessoa_trocar_indicador(p_acesso, p_pessoa, p_novo)` | Acesso total com edição | `pessoa`, `indicado_por`, `afetadas`. Recalcula caminho, nível e fonte da sub-rede e grava no histórico |
| `rede_abrir(p_acesso, p_pessoa default null, p_filtro jsonb default null, p_raizes boolean default false)` | campanha | `pessoa`, `meu_link`, `numeros` {`rede`, `diretas`, `novos_7d`, `novos_14d`, `cidades`} (sempre sem o filtro), `diretas` (cada uma com `rede` e `novos_14d`), `trilha`. Sem pessoa e sem nó do login: as raízes, cada uma com `rede` e `novos_14d`. A candidatura vem como raiz e não conta. Versão 7: com `p_filtro` ou `p_raizes`, a saída ganha `filtro`, `total`, `fora` e, em cada ramo, `combina` (seção 9.1). `p_raizes` abre as fontes iniciais mesmo com pessoa ligada ao acesso; quem só vê a própria rede abre nela. Liderança ativa = `novos_14d` maior que 0 |
| `rede_de_fora(p_acesso, p_pessoa default null, p_filtro jsonb default '{}', p_pagina default 1)` | campanha | Versão 14. Quem `rede_abrir` conta em `fora`: `filtro`, `total` (igual ao `fora` dos mesmos argumentos), `sairam`, `maior`, `ramos`, `pagina`, `por_pagina` (50) e `linhas`, cada uma com `rede`, `novos_14d` e `combina`. `total` é a soma de `rede` e `combina` de todas as páginas. A linha de quem veio por pessoa de fora sai sem `indicado_por` (seção 8.22) |
| `mapa_dados(p_acesso, p_indicador default 'rede_total', p_campanha default null, p_filtro jsonb default '{}')` | campanha; organização informa a campanha | `indicador`, `total`, `municipios` [`cod`, `nome`, `uf`, `valor`]. Versão 7: aceita o filtro de `pessoas_listar` e soma o grupo do indicador aos do filtro; com filtro, a saída traz `filtro`. Municípios da rede de uma pessoa: `{"sub_rede_de": id}` |
| `regiao_listar(p_acesso)` | campanha | regiões com `municipios`, `pessoas` e `atual` (o mesmo número: pessoas na rede da região, no escopo de quem pede), `meta` {`id`, `pessoas`, `ate`} ou nulo, `filtro` (`{"regiao": id}`) |
| `meta_listar(p_acesso)` | Ajustes; a Liderança não (versão 8) | [`id`, `alvo_tipo` (`campanha`, `regiao`, `municipio`, `pessoa`), `alvo_id`, `alvo_nome`, `pessoas`, `ate`, `atual`, `filtro`, `entradas_7d` e `dias_restantes` (versão 11, seção 8.19)]. A meta da campanha é `campanha.meta_pessoas` (a mesma do Início) e tem `id` = id da campanha. `atual` = total de `pessoas_listar` com `filtro`. Perfil criado preso a uma região vê só as metas de pessoa da área dele |
| `meta_gravar(p_acesso, p_dados {alvo_tipo, alvo_id, pessoas, ate})` | Ajustes com edição (seção 8.9) | `meta`, `alvo_tipo`, `alvo_id`, `pessoas`, `ate`. 1 meta vigente por alvo: gravar de novo troca a vigente. `alvo_id` vazio para `campanha`; id de região, código IBGE ou id de pessoa da campanha nos outros. Grava no histórico com o antes |
| `meta_tirar(p_acesso, p_meta)` | Ajustes com edição | `meta`, `removida`. Nada se apaga: a meta ganha `removido_em`. Com o id da campanha, limpa a meta da campanha |
| `campanha_abrir(p_acesso)` | Ajustes | `campanha_id`, `candidatura` (de `apresentacao`: na Frente, sem partido e sem número), `slug`, `eleicao_ano`, `nome_urna`, `situacao`, `situacoes` (`ativa`, `suspensa`), `campos_cadastro`, `campos_opcionais` [`chave`, `nome`, `ligado`], `convite_texto`, `convite_texto_max` (140), `meta` {`pessoas`, `ate`}, `organizacoes` {`ligada`, `lista` [`desde`, `nome`]} (versão 7; `nome` é o que a organização escolheu mostrar, ou nulo; pela Frente, o Partido fica fora da `lista`), `editaveis` |
| `campanha_ajustar(p_acesso, p_dados)` | Ajustes com edição | o mesmo de `campanha_abrir`. Muda só `nome_urna` (nome de exibição, 2 a 30 caracteres), `campos_cadastro`, `convite_texto` (1 a 140 caracteres, texto simples, sem `<`, `>` nem caractere de controle; nulo apaga) e `situacao` (`ativa` ou `suspensa`). Partido, cargo, UF, número e município: `campo_nao_editavel`. Grava no histórico o antes e o depois |
| `populacao_listar(p_acesso, p_uf)` | todo acesso | Versão 15. `ano`, `fonte`, `endereco` e `publicada_em` da base em uso, `uf` e `municipios` {`<código>`: população} do estado (seção 8.16) |
| `regiao_criar(p_acesso, p_nome, p_nivel, p_pai, p_cor)` | Acesso total com edição | id da região. Versão 15: `p_cor` é ignorado |
| `regiao_mudar(p_acesso, p_regiao, p_dados {nome})` | Acesso total com edição | nada. Versão 15: `cor` é ignorada |
| `regiao_municipio_incluir(p_acesso, p_regiao, p_municipios text[], p_excecao)` | Acesso total com edição | quantos entraram |
| `regiao_municipio_tirar(p_acesso, p_regiao, p_municipios text[])` | Acesso total com edição | quantos saíram |
| `link_listar(p_acesso)` | campanha e organização | links com `visitas`, `cadastros`, `por_link` e `por_qr` (versão 15, seção 8.25), `filtro`, `vencido` e `dias` (30 dias: `dia`, `visitas`, `cadastros`, `filtro`). Acesso total e perfil criado com Convites veem os nomeados e de equipe; os outros veem os próprios. Versão 7: `pode_mudar` diz se o acesso muda, liga e desliga aquele link; sem `ver_dados`, link de outra pessoa não vem. Desde a versão 4, `cadastros` é a conta única: pessoas ativas que entraram pelo link, no escopo de quem pede, igual ao total de `pessoas_listar` com `filtro`. Quem saiu da rede deixa de contar (antes, a soma de `link_dia` seguia com ela) |
| `link_criar(p_acesso, p_slug, p_tipo, p_rotulo, p_dono, p_perfil, p_validade)` | Convites com edição (nomeado; o de equipe pede também Equipe e respeita o teto do perfil); os outros, nomeado em nome próprio | `slug`, `tipo`, `rotulo` |
| `link_mudar(p_acesso, p_slug, p_dados {rotulo, dono, validade})` | o próprio link nomeado (nome e prazo); link de outra pessoa ou da candidatura, Convites com edição | Versão 7. `slug`, `tipo`, `rotulo`, `dono`, `validade`, `ativo`. Só o que vem em `p_dados` muda; nulo limpa dono e prazo. `validade` aceita AAAA-MM-DD (até o fim do dia em São Paulo) ou data com hora. O dono novo vale para quem entrar depois. Grava no histórico o antes e o depois |
| `link_final_mudar(p_acesso, p_final)` | candidatura: Ajustes com edição; Frente e Partido: Convites com edição | Versão 19. `slug`, `antes`. Muda o final do link da candidatura ou da organização do acesso (seção 8.34) |
| `link_dias(p_acesso, p_slug, p_de date default null, p_ate date default null)` | quem vê o link em `link_listar` | Versão 7. `slug`, `de`, `ate`, `visitas`, `cadastros`, `por_link` e `por_qr` (versão 15), `filtro`, `dias` [`dia`, `visitas`, `cadastros`, `filtro`]: todos os dias do período, com zero. Sem período, os últimos 30 dias. Até 366 dias (`periodo_invalido`) |
| `link_desativar(p_acesso, p_slug)` | dono do link; link de outra pessoa ou da candidatura, Convites com edição | nada |
| `link_reativar(p_acesso, p_slug)` | as mesmas de `link_desativar` | nada. Link já ativo: nada muda. Link vencido: `link_vencido`. Link de pessoa que saiu da rede: `link_de_pessoa_removida`. Fora da área: `fora_do_escopo`. Grava no histórico |
| `slug_livre(p_slug)` | todo login | `livre`, `slug`, `motivo`, `mensagem`, `sugestao` |
| `equipe_listar(p_acesso)` | Equipe | sem `ver_dados`, vem sem `nome`, `nome_completo`, `email` e `pessoa`. Acessos da campanha ou organização: `nome` (o nome que aparece), `nome_completo`, `email` da conta e `pessoa` (o nome que aparece da pessoa ligada). Versão 15: a quem não tem a permissão financeira, o perfil criado que a tem sai como "Outro perfil", com `perfil_id` nulo |
| `equipe_incluir(p_acesso, p_nome, p_email, p_perfil, p_regiao, p_pessoa)` | Equipe com edição, até o teto do perfil | `acesso`, `conta`, `conta_nova`, `senha_inicial` (só para conta nova, 1 vez). Cria a conta se o e-mail não existir, sem nome de exibição: a própria pessoa escolhe depois (`conta_nome_mudar`). Mudou a assinatura: antes era `(p_acesso, p_email, p_perfil, p_pessoa, p_regiao)` |
| `equipe_senha_nova(p_acesso, p_membro)` | Equipe com edição, até o teto do perfil | `conta`, `senha_inicial`. Encerra as sessões da conta. Recusa a própria conta (`nao_pode_a_si`) e conta com acesso em outro lugar ou da plataforma (`conta_em_outro_lugar`) |
| `organizacao_candidatura_criar(p_acesso, p_dados, p_admin_nome, p_admin_email)` | Acesso total da organização | `campanha_id`, `slug`, `acesso`, `conta`, `conta_nova`, `senha_inicial`. Dados: `nome`, `nome_urna`, `cargo`, `numero`, `partido_sigla` (Frente), `eleicao_ano`, `ufs`, `municipio`, `slug`, `meta_pessoas`, `campos_cadastro`. No Partido, a candidatura é do partido dele. A resposta não traz partido nem número. A conta nasce sem nome de exibição |
| `organizacao_candidatura_ajustar(p_acesso, p_campanha, p_dados)` | Acesso total da organização com edição, numa candidatura ativa dela | `campanha_id`, `candidatura` (de `apresentacao`), `dados` {`cargo`, `ufs`, `municipio`, `numero`, `partido_sigla`, `eleicao_ano`}, `editaveis`. Muda `partido_sigla`, `cargo`, `ufs`, `municipio` e `numero` com as validações da criação. Desde a versão 20, muda também `eleicao_ano` (seção 8.35), inclusive na Frente. Na Frente, `partido_sigla` e `numero` dão `campo_nao_editavel` e a saída não traz os 2: a Frente pede a mudança à plataforma. No Partido, o partido continua o dele (`partido_diferente`). Grava no histórico da candidatura o antes e o depois, só o que mudou |
| `equipe_mudar(p_acesso, p_membro, p_dados {perfil, regiao, pessoa, ativo})` | Equipe com edição, até o teto do perfil | nada. Ninguém muda o próprio acesso |
| `perfil_listar(p_acesso)`, `perfil_criar(p_acesso, p_dados)`, `perfil_mudar(p_acesso, p_perfil, p_dados)` | Equipe (criar e mudar: com edição, até o teto do perfil) | perfis; os fixos não mudam. Versão 15: quem não tem a permissão financeira não recebe o perfil criado que a tem, nem a chave `financeiro` nos outros. Só o Acesso total dá a permissão |
| `gasto_listar(p_acesso)` | perfil com financeiro | `pessoa` (o nome) só com `ver_dados`. Mudou na versão 4: `gastos` (cada um com `valor_combinado`, `pago`, `saldo` e `pagamentos`) e `totais` {`gastos`, `combinado`, `pago`, `saldo`, `aprovados`, `combinado_aprovado`, `a_aprovar`, `combinado_a_aprovar`}. Antes, a saída era só a lista. Os totais saem das mesmas linhas. Versão 11: `muda_spce` diz que `gasto_mudar` aceita a marca |
| `gasto_mudar(p_acesso, p_gasto, p_dados {valor_combinado, tipo_gasto, lancado_spce})` | financeiro | `gasto`, `valor_combinado`, `tipo_gasto`, `lancado_spce`. Valor e tipo, só antes da aprovação (`gasto_ja_aprovado`); `lancado_spce`, sempre (versão 11); o combinado nunca fica abaixo do pago (`combinado_abaixo_do_pago`). Outra chave: `campo_nao_editavel`. Grava no histórico o antes e o depois |
| `gasto_incluir(p_acesso, p_dados {pessoa, tipo_gasto, valor_combinado, lancado_spce})` | financeiro | id do gasto. Versão 15: `contrato_arquivo` é ignorado |
| `pagamento_incluir(p_acesso, p_gasto, p_dados {data, valor, forma})` | financeiro | id. A soma nunca passa do combinado. Versão 15: `comprovante_arquivo` é ignorado |
| `gasto_aprovar(p_acesso, p_gasto)` | financeiro; quem registrou não aprova | nada |
| `organizacao_resumo(p_acesso)` | organização | `organizacao` (apresentação), `organizacao_nome` e `exibicao` (o membro vê o nome da organização mesmo com `nada`), `candidaturas` [`campanha_id`, `desde`, `situacao` (versão 8), `apresentacao`, `numeros`] |
| `organizacao_campanha_incluir(p_acesso, p_slug_organizacao)` | Acesso total da campanha | apresentação. A campanha entra na organização pelo convite de candidatura. Versão 7: convite vencido dá `link_vencido` e organização desativada dá `link_inativo`; repetir devolve o mesmo, sem outra linha no histórico |
| `organizacao_ajustar(p_acesso, p_dados {exibicao, marca_nome, responsavel_nome})` | Marca com edição | apresentação. Versão 15: `marca_logo` é ignorado. Partido: `marca` ou `nada` (`partido_exibe_marca` para `responsavel`). Frente: `marca`, `responsavel` ou `nada`. Perfil sem o destino Marca: `sem_permissao` |
| `planilha(p_acesso, p_qual, p_filtro)` | campanha: `pessoas`, `liderancas`, `numeros`, `links`, `gastos` (financeiro), `equipe` e `historico` (Acesso total); organização: `numeros`, `pessoas` e `liderancas` (com `campanha` no filtro; perfil que vê dado pessoal), `links`, `equipe`, `historico` ("só números" baixa só `numeros`) | `qual`, `linhas`. `pessoas` e `liderancas` aceitam os filtros de `pessoas_listar`, inclusive os novos; `liderancas` traz `rede` em cada linha; `historico` usa o filtro de `historico_listar`, traz até 20.000 linhas e diz `total`, `limite` e `cortada` (versão 7); com corte, baixe por período (`desde`, `ate`). Versão 7: também `perfis`, `metas`, `cenarios`, `aliados` e `acessos` (a mesma de `equipe`), com as linhas da função de cada tela. `pessoas` traz `nome_completo` ao lado de `nome` (só com `ver_dados`); `equipe` traz as colunas de `equipe_listar`, com `nome_completo`. As linhas são as mesmas da tela, no mesmo escopo: nenhuma traz hash, senha ou token, e na Frente nenhuma traz partido ou número. Versão 15: `pessoas` e `liderancas` trazem `segmento`, o nome da área de atuação; sem a permissão financeira, `gastos` responde `planilha_invalida`, como nome que não existe. Grava no histórico |
| `aliado_listar(p_acesso)` | perfil com o destino `simular` | [`id`, `nome`, `cargo`, `municipio_cod`, `municipio`, `uf`, `base`, `forca`, `relacao`, `criado_em`] |
| `aliado_gravar(p_acesso, p_dados {id, nome, cargo, municipio, base, forca, relacao})` | `simular` com edição | `id`. Sem `id`, inclui; com `id`, muda. `forca`: `forte`, `media` (ou "média"), `fraca`. `relacao`: `mesmo_partido`, `federacao`, `outro_partido`, `sem_partido`. `base`: votos do aliado na última eleição, digitados por quem usa. Município fora das UFs da candidatura: `municipio_fora_da_campanha` |
| `aliado_tirar(p_acesso, p_aliado)` | `simular` com edição | `id`, `removido`. Nada se apaga: o aliado ganha `removido_em` |
| `cenario_listar(p_acesso)` | `simular` | [`id`, `tipo`, `nome`, `parametros`, `criado_em`, `mudado_em`] |
| `cenario_gravar(p_acesso, p_dados {id, tipo, nome, parametros})` | `simular` com edição | `id`. As entradas passam pela conta antes de gravar: cenário fora da regra não grava (`cenario_invalido`). `parametros.fonte` é opcional, de 1 a 160 caracteres, e não muda a conta (versão 11) |
| `cenario_tirar(p_acesso, p_cenario)` | `simular` com edição | `id`, `removido` |
| `cenario_calcular(p_acesso, p_dados)` | `simular` | a conta do cenário (seção 8.6), sem gravar. Entrada: `{tipo, parametros}` ou `{cenario: id}` de um cenário gravado (a saída ganha `cenario` e `nome`) |
| `historico_listar(p_acesso, p_filtro {acao, alvo_tipo, desde, ate}, p_pagina)` | Histórico | `desde` e `ate` são dias de São Paulo (versão 7). Sem `ver_dados`, a linha vem com `completo` = falso, sem `quem`, `nome`, `alvo_id` e `detalhe`. `total`, `pagina`, `por_pagina`, `linhas`. Cada linha ganhou `nome`: o nome que aparece de quem fez. Para conta da Frente, `detalhe` sai sem `partido_sigla`, `partido` e `numero` |
| `titular_listar(p_acesso)` | Pedidos (seção 8.9) | `total`, `linhas` [`pedido`, `tipo`, `pessoa_id`, `nome` e `nome_completo` (com `ver_dados`), `pedido_em`, `prazo_em`, `vencido`]: os pedidos sem atendimento, do prazo mais curto ao mais longo. Grava no histórico |
| `titular_atender(p_acesso, p_pedido)` | Pedidos com edição | `pedido`, `tipo`, `atendido_em`. `excluir` anonimiza a pessoa (seção 8.1). Grava no histórico |

Mudança de saída em `inicio`: para Acesso total, a 1ª ação de `acoes` é o pedido do titular com o prazo mais curto: `texto` ("Atenda o pedido de exclusão de um titular. Prazo até DD/MM às HH:MM."), `chave` = `pedidos_abertos`, `valor`, `pedido` e `prazo_em`. Os números de `inicio` e da planilha `numeros` só trazem `pedidos_abertos` para quem abre a fila, com a conta da área dele.

### 8.1 Anonimização (atender `excluir`)

| Campo | Depois |
|---|---|
| `nome` | "Pessoa removida" |
| `nome_exibicao` | nulo (gatilho `pessoa_nome_exibicao`) |
| `celular_e164`, `email`, `cpf_cifrado`, `cpf_hash`, `nascimento` | nulos |
| Endereço (`cep`, `logradouro`, `numero`, `complemento`, `bairro`) | nulos; `sem_numero` falso |
| `titulo_eleitor`, `zona`, `secao` | nulos |
| Redes (`pessoa_rede`) | apagadas |
| Links da pessoa (pessoal e nomeados) | desativados; o slug, que sai do nome, troca por `removida-` e 16 caracteres hexadecimais. As chaves estrangeiras do slug mudam em cascata |
| Consentimentos vigentes | revogados |
| `segmento` | nulo (versão 8) |
| Nome dos links da pessoa | "Convite removido" (versão 8) |
| Trilha de auditoria (versão 8) | nas linhas da pessoa, o nome que aparece, a busca e o nome do convite viram "[apagado]". A linha, a hora e o autor ficam |
| `removido_em` | gravado (mantém a data se a pessoa já tinha sido removida) |

O nó fica na rede: `caminho`, `nivel`, `indicado_por` e `fonte_inicial` não mudam, para não quebrar o caminho de quem veio abaixo. A pessoa removida sai de toda lista, planilha, ficha e dos números de pessoas ativas. A sub-rede continua contada. Na trilha da ficha de quem veio abaixo, o nó aparece como "Pessoa removida". Município e UF ficam, porque são obrigatórios e não identificam a pessoa sozinhos.

A trilha continua só de inclusão. O gatilho `auditoria_recusa` aceita 1 mudança só: a de `trilha_apagada`, com pedido de exclusão aberto da pessoa. A linha de `titular_atender` diz quantas linhas mudaram (`trilha_apagada`). Desde a versão 8, a linha nova de `planilha` guarda "[busca]" no lugar do texto, e a de `nome_exibicao` não guarda o nome.

Limites: exclusão atendida antes da versão 8 não é refeita. A conta de login da pessoa, se houver, fica: a equipe a desliga em Equipe.

O celular só fica nulo na pessoa anonimizada: a restrição `pessoa_celular_ou_anonimizada` recusa celular nulo em pessoa ativa.

### 8.2 Login próprio

| Item | Regra |
|---|---|
| Conta | `multiplica.conta`: e-mail único em minúsculas, nome, `senha_hash` (bcrypt, `crypt` com `gen_salt('bf', 10)`), `trocar_senha`, `ativo`, `falhas`, `bloqueada_ate` |
| Sessão | `multiplica.sessao`: só o SHA-256 do token (`token_hash`). O token sai 1 vez, em `entrar`, e nunca é gravado |
| Validade | 12 horas sem uso ou 7 dias depois de criada, o que vier antes. `usada_em` renova no máximo 1 vez por minuto, só em transação de escrita (seção 8.8) |
| Espera (versão 8) | Vale para o par origem e e-mail. Do 5º erro seguido em diante: 1, 2, 4, 8 e até 15 minutos. A resposta traz `espere_segundos`. Outra origem entra normalmente. E-mail sem conta espera igual. Entrada certa ou senha nova zera a contagem. `conta.falhas` e `conta.bloqueada_ate` ficam sem uso |
| Origem (versão 8) | `cf-connecting-ip`; sem ele, o último item de `x-forwarded-for`. IPv6 conta pela rede /64 |
| Limpeza (versão 8) | cada entrada apaga até 1.000 sessões sem uso há mais de 12 horas |
| Regra da senha | 10 a 72 caracteres (e até 72 bytes, o limite do bcrypt), 1 letra e 1 número no mínimo, diferente do e-mail |
| Senha inicial | sai 1 vez na resposta de quem cria a conta; a conta nasce com `trocar_senha`. Até trocar, só `conta_minha`, `senha_trocar` e `sair` respondem; as outras levantam `trocar_senha` |
| Tempo parecido | `entrar` calcula o bcrypt também quando o e-mail não existe, com um hash fixo |
| Histórico | `auditoria` com `conta_id`: `entrar`, `entrar_falha` (motivo `sem_conta`, `conta_inativa`, `bloqueada` ou `senha`), `conta_bloqueio`, `senha_troca`, `senha_nova`, `sair`. Nunca a senha nem o token |
| Internas | `conta_atual()`, `sessao_cabecalho()`, `senha_validar`, `senha_inicial`, `senha_nova_gravar`, `conta_garantir`, `auditar_conta`: sem `grant` |

As 4 tabelas novas têm RLS ligado, nenhuma política e nenhum `grant`. `select` direto de `anon` ou `authenticated` dá erro de permissão.

### 8.3 Organização vê tudo (`PROJETO.md`, seção 8.6)

1. Acesso total da organização tem `ver_dados_pessoais`, `editar` e `financeiro`. Ele abre cada candidatura ativa da organização passando o id da campanha como `p_acesso` e age como Acesso total dela: lê, edita, inclui equipe, cria perfil da candidatura.
2. Perfil personalizado da organização abre as candidaturas do mesmo jeito e segue `ver_dados_pessoais`, `editar` e `financeiro`.
3. "Organização (só números)" (o perfil fixo antes chamado "Organização") vê só os números, pelo acesso da organização.
4. Dado pessoal sai sem depender de consentimento. A candidatura desvinculada, encerrada ou de organização inativa deixa de abrir.
5. Na Frente, nenhuma saída traz partido nem número de urna, inclusive quando a Frente abre a candidatura (prova 5).
6. A edição feita pela organização fica no histórico da candidatura em nome do acesso da organização.

### 8.4 Senha inicial

Formato: 4 palavras e 2 dígitos, com hífen (`palavra-palavra-palavra-palavra-NN`). As palavras saem de `palavra_senha` (carga `0400`, 1.611 palavras, de 4 a 7 letras de a a z, sem acento, fora da lista de bloqueio). O sorteio usa `gen_random_bytes` com rejeição, sem viés. Entropia: 4 × log2(1.611) + log2(100) = 49,26 bits. Com menos de 1.024 palavras, `senha_inicial` levanta `palavras_ausentes`.

### 8.5 Plataforma (D16)

Administrador da plataforma: conta em `plataforma_admin`. Vê os números e o histórico de tudo. Dado pessoal, só onde também é membro.

| Função | Devolve |
|---|---|
| `plataforma_emails(p_filtro default '{}', p_pagina default 1)` | Versão 22. `ligado`, `pedidos_24h`, `limite_24h`, `total`, `total_sem_filtro`, `pagina`, `por_pagina` (50), `paginas`, `linhas` [`id`, `quando`, `tipo`, `situacao`, `motivo`, `para`], 1 por e-mail, da mais nova para a mais antiga. Filtro: `tipo`, `situacao`, `email`. `para` é o endereço mascarado, ou nulo sem conta. Nunca devolve o texto nem o código |
| `plataforma_iniciar(p_nome, p_email)` | `conta`, `senha_inicial`. Sem `grant`: só o dono do banco, no editor SQL. A 2ª chamada levanta `plataforma_ja_iniciada` |
| `plataforma_resumo()` | `organizacoes` [`organizacao_id`, `tipo`, `nome`, `slug`, `ativo`, `candidaturas` [`campanha_id`, `nome_urna`, `cargo`, `slug`, `situacao`, `numeros`, `desde`]], `avulsas` (candidaturas sem organização). Desde a versão 20, cada candidatura traz `eleicao_ano`. Os mesmos números de `organizacao_resumo`. Versão 7: `totais` {`organizacoes`, `organizacoes_ativas`, `candidaturas`, `numeros`}: cada candidatura conta 1 vez, mesmo em 2 organizações, e `cidades` conta cada município 1 vez |
| `plataforma_planilha(p_qual, p_alvo default null)` | Versão 7. `qual`, `linhas`. `acessos` (com `p_alvo`) ou `administradores`: as linhas de `plataforma_acessos`, com a baixa no histórico |
| `plataforma_organizacao_criar(p_dados, p_admin_nome, p_admin_email)` | `organizacao_id`, `slug`, `acesso`, `conta`, `conta_nova`, `senha_inicial`. Só a plataforma cria organização. Sem `exibicao`: Frente nasce com `nada` (antes, `marca`) e Partido com `marca`. A conta nasce sem nome de exibição |
| `plataforma_organizacao_mudar(p_organizacao, p_dados)` | `organizacao_id`, `nome`, `ativo` |
| `plataforma_candidatura_mudar(p_campanha, p_dados)` | `campanha_id`, `nome_urna`, `situacao`, `cargo`, `ufs`, `municipio`, `numero`, `partido_sigla`, `eleicao_ano`. Desde a versão 5, muda também partido, cargo, UF, município e número, com as validações de `organizacao_candidatura_ajustar` (a mesma regra, `candidatura_gravar`). Desde a versão 20, muda também `eleicao_ano`. É a forma de mudar partido e número numa candidatura de Frente |
| `plataforma_acessos(p_alvo default null)` | sem alvo: os administradores; com organização ou campanha: os acessos de lá. Cada linha com `nome` (o nome que aparece) e `nome_completo` |
| `plataforma_acesso_incluir(p_alvo, p_nome, p_email, p_perfil)` | `acesso`, `conta`, `conta_nova`, `senha_inicial` |
| `plataforma_acesso_tirar(p_membro)` | `acesso`, `ativo` |
| `plataforma_senha_nova(p_conta)` | `conta`, `senha_inicial`. Encerra as sessões da conta |
| `plataforma_admin_incluir(p_nome, p_email)` | `conta`, `conta_nova`, `senha_inicial` |
| `plataforma_admin_tirar(p_conta)` | `conta`, `administradores`. O último não sai (`ultimo_administrador`) |
| `plataforma_historico(p_filtro, p_pagina)` | `total`, `pagina`, `por_pagina` (50), `linhas` [`quando`, `quem` (e-mail da conta), `nome` (o nome que aparece de quem fez), `campanha_id`, `organizacao_id`, `acao`, `alvo_tipo`, `completo`, `alvo_id`, `detalhe`]. Filtro: `acao`, `alvo_tipo`, `campanha`, `organizacao`, `conta`, `desde`, `ate`. Desde a versão 4 (D16), `alvo_id` e `detalhe` só saem com `completo` = verdadeiro: linha sem campanha e sem organização (da própria plataforma), ou linha de campanha ou organização onde a conta da plataforma é membro ativo (inclusive pela organização da candidatura, com perfil diferente de "Organização (só números)"). Nas outras, a linha sai sem os 2 campos |

### 8.6 Simular votos (versão 4)

A conta é a do protótipo (`app/js/telas2.js`: `CIC.distribuir`, `cenQuociente`, `cenAliancas`, `cenDobradinha`, `cenMeta`), passada para o banco em ponto flutuante. O arredondamento segue o `Math.round` do JavaScript (metade para cima). As cadeiras seguem a resolução do TSE, na regra abaixo da tabela. A prova 14 compara 26 cenários de quociente, 3 de alianças, 7 de dobradinha e 4 de meta com a cópia da regra em JavaScript.

O banco não tem votos de eleição, eleitorado nem votos de referência por município. Esses números entram digitados por quem usa, nos `parametros`, e a saída nunca inventa o que falta.

| Tipo | `parametros` | Saída |
|---|---|---|
| `quociente` | `vagas` (1 ou mais), `nossa` (posição da nossa lista), `listas` [{`nome`, `votos`, `candidatos` (opcional: votos de cada candidato, até 200, sem nome)}] (votos digitados) | `vagas`, `validos`, `quociente`, `corte_sobras` (80% do quociente, para cima), `nossa`, `nossa_cadeiras`, `proxima_cadeira`, `falta_proxima` (votos a mais para a próxima cadeira, ou nulo), `listas` [{`nome`, `votos`, `parte`, `pelo_quociente`, `pelas_sobras`, `cadeiras`, `abaixo_80`}] |
| `aliancas` | `taxas` {`forte`, `media`, `fraca`} em % (padrão 25, 15 e 5). Os aliados vêm de `aliado_listar` | `total_esperado`, `aliados_fortes`, `base_somada`, `aliados` (com `esperado`), `por_regiao` [{`regiao_id`, `nome`, `valor`}] (regiões do nível 0, sem as de valor 0) |
| `dobradinha` | `transferencia` em % (padrão 20), `parceiro` (nome), `municipios` [{`cod`, `nossos`, `parceiro`, `eleitores` (opcional)}] | `base_comum` (%), `correlacao` (nula se algum município vier sem eleitorado), `ganho`, `municipios_top` (10), `por_regiao` |
| `meta` | `votos`, `votos_por_contato` (padrão 3), `contatos_por_lideranca` (padrão 40), `referencia` [{`cod`, `votos`}] (opcional, digitada) | `contatos_necessarios`, `liderancas_necessarias`, `contatos_hoje` (pessoas na rede, sem o candidato), `liderancas_hoje`, `referencia_informada`, `por_regiao` [{`regiao_id`, `meta`, `contatos_meta`, `contatos_hoje`, `falta`, `liderancas_meta`, `liderancas_hoje`, `filtro`}]. Sem referência, `meta` por região sai nula |

Regra das cadeiras, em `cadeiras_distribuir`, o único lugar da conta. Fonte: [Resolução TSE nº 23.677/2021](https://www.tse.jus.br/legislacao/compilada/res/2021/resolucao-no-23-677-de-16-de-dezembro-de-2021), arts. 8º, 11 e 12-A, e Código Eleitoral, art. 109.

1. Fase `quociente`: a lista leva 1 cadeira por quociente partidário. O candidato precisa de 10% do quociente eleitoral. A vaga sem candidato vai às sobras.
2. Fase `exigencias`: a cadeira é da maior média entre as listas com 80% do quociente eleitoral e com candidato de 20%.
3. Fase `final`: quando nenhuma lista cumpre as 2 exigências, a cadeira é da maior média entre todas, sem votação mínima.
4. A média é a dos votos da lista divididos pelo quociente partidário, mais as cadeiras das sobras já obtidas, mais 1. O quociente partidário entra inteiro, também quando a lista não preencheu todas as vagas dele.
5. Empate de médias: fica com a lista de mais votos e, depois, com o candidato de mais votos.
6. Os percentuais 10, 80 e 20 ficam em `regra_eleitoral`, com a fonte e a eleição em que começam a valer. Regra nova é linha nova.
7. Lista sem `candidatos`: a conta supõe candidatos com o mínimo, e a tela diz isso.

A saída do quociente tem também `regra`, `minimo_quociente`, `minimo_sobras`, `por_cadeira` [{`lista`, `fase`, `media`, `votos_candidato`}] e, por lista, `quociente_partidario`, `na_fase_final` e `candidatos_informados`. É um cálculo com os números digitados, não um resultado oficial.

Os números de hoje (`contatos_hoje`, `liderancas_hoje`) saem da conta única, com o `filtro` que abre a lista. As chaves de saída não usam a palavra partido: na Frente, a tela mostra "listas".

### 8.7 Nome que aparece (versão 5, D22)

A pessoa e a conta têm o nome completo (`nome`, obrigatório, com nome e sobrenome) e, se quiserem, o nome que aparece (`nome_exibicao`): um apelido ou o nome social.

| Item | Regra |
|---|---|
| Formato (`norm_nome_exibicao`, a regra única) | de 2 a 40 caracteres; letras (com acento), espaço, apóstrofo e hífen; cada palavra com 1 letra ou mais; sem número, sem `@`, ponto, barra ou dois-pontos (e-mail e site não passam); espaços repetidos viram 1; apóstrofo curvo vira reto; a caixa digitada fica; não exige sobrenome. Vazio vira nulo. Fora da regra: `nome_exibicao_invalido` |
| Qual nome aparece (`nome_mostrar(nome, nome_exibicao)`, a função única) | o nome de exibição, quando existe; senão, o nome completo. Toda saída que traz o nome de uma pessoa ou de uma conta passa por ela, no campo `nome` (e em `indicado_por_nome`, `pessoa`, `dono_nome`, `alvo_nome`, `trilha`, `fontes`, `quem_chamou`) |
| Onde sai `nome_completo` | `pessoa_abrir`, `equipe_listar`, `conta_minha`, `plataforma_acessos`, `titular_listar` e as planilhas `pessoas` e `equipe`. Só para quem vê o dado (`ver_dados`): a Liderança que não vê a ficha de alguém não recebe o nome completo dessa pessoa |
| Busca | `nome_busca` guarda os 2 nomes sem acento, separados por barra vertical. O filtro `texto` de `pessoas_listar` acha a pessoa pelos 2, com o mesmo índice trigrama |
| Entradas | `convite_cadastrar`: `nome_exibicao` opcional nos dados. `pessoa_acao`: ação `nome_exibicao`. `conta_nome_mudar`: a conta muda o próprio. `equipe_incluir`, `organizacao_candidatura_criar`, `plataforma_organizacao_criar`, `plataforma_acesso_incluir` e `plataforma_admin_incluir`: a conta nasce sem nome de exibição |
| Celular repetido (D13) | o `link` só volta quando o primeiro nome do nome completo bate. O nome de exibição não conta: ele é escolhido pela pessoa e não confirma quem é |
| Convite | `convite_abrir.quem_chamou`: o nome de exibição de quem convidou; sem ele, o primeiro nome do nome completo, como antes |
| Histórico | `historico_listar` e `plataforma_historico` trazem `nome`, o nome que aparece de quem fez |
| Anonimização | o nome de exibição vira nulo (seção 8.1) |

`nome_mostrar` não tem `set search_path`, de propósito: com `set`, o Postgres não embute a função, e `pessoas_listar` ficou até 34% mais lenta na medição. Ela não é `security definer`, usa só `coalesce`, `nullif` e `pg_catalog.btrim` e não tem `grant`.

### 8.8 Função com login é `VOLATILE` (versão 6)

Regra: toda função com `grant` que usa a sessão é `VOLATILE`, mesmo quando só lê.

| Método | `VOLATILE` | `STABLE` ou `IMMUTABLE` |
|---|---|---|
| POST | transação de escrita | transação só de leitura |
| GET | transação só de leitura | transação só de leitura |

1. Motivo: `conta_atual` renova `usada_em`. Em transação só de leitura, o Postgres recusa o `update` (`25006`, `cannot execute UPDATE in a read-only transaction`) e o PostgREST responde 405.
2. Defeito de 23/12/2026: as 22 funções de leitura com login eram `STABLE`. Elas falhavam em produção quando a sessão passava de 1 minuto sem renovar.
3. `conta_atual` confere a transação antes do `update`. Em transação só de leitura, ela valida a sessão e não renova `usada_em`.
4. A regra das 12 horas sem uso continua. Só a chamada em transação de escrita conta como uso. A tela chama tudo por POST, então toda chamada com login conta.
5. Função interna sem `grant` pode ser `STABLE` quando não alcança escrita. `acesso_contexto` alcança `conta_atual` e é `VOLATILE`.
6. A prova 21 falha se uma função `STABLE` alcançar `insert`, `update`, `delete` ou trava de linha, e se uma função com login não for `VOLATILE`.

### 8.9 Quem abre cada área (versão 7)

O Acesso total abre tudo. O perfil criado abre a área quando tem o destino. Gravar pede também a permissão de editar. Antes, estas áreas só abriam para o Acesso total.

| Área | Destino do perfil criado | Funções de leitura | Funções que gravam |
|---|---|---|---|
| Equipe | `equipe`; na organização, `acessos` | `equipe_listar`, `perfil_listar` | `equipe_incluir`, `equipe_mudar`, `equipe_senha_nova`, `perfil_criar`, `perfil_mudar` |
| Histórico | `historico` | `historico_listar`, planilha `historico` | |
| Ajustes e metas | `ajustes` | `campanha_abrir` | `campanha_ajustar`, `meta_gravar`, `meta_tirar` |
| Pedidos | `pessoas` | `titular_listar`, número `pedidos_abertos` | `titular_atender` |
| Convites | `convites` | `link_listar` com os da candidatura | `link_criar`, `link_mudar`, `link_desativar`, `link_reativar` |
| Marca | `marca` (organização) | | `organizacao_ajustar` |

1. Teto: quem não é Acesso total só cria, muda ou atribui perfil com os mesmos destinos ou menos e as mesmas permissões ou menos. Ele não muda o acesso nem a senha de quem tem mais. Erro: `perfil_acima_do_seu`.
2. Perfil preso à própria rede ou a uma região lê a parte dele: acessos da área, pedidos de pessoas da área e só o próprio histórico. Ele não grava em Equipe, Ajustes, metas nem Pedidos.
3. Só o Acesso total: papel, remoção e troca de indicador (`pessoa_acao`, `pessoa_trocar_indicador`), regiões (mudam o que os outros veem), entrada numa organização e criação de candidatura.
4. Perfil criado da organização que abre uma candidatura não recebe os destinos Equipe, Ajustes e Histórico (`destinos_pela_organizacao`, versão 3). Ele abre Pedidos e Convites conforme a permissão.

### 8.10 Dado pessoal (versão 7)

Quem não tem "ver dados pessoais" não recebe nome, celular, e-mail, endereço, rede social nem link pessoal de ninguém, em nenhuma função.

1. O endereço do link pessoal sai do nome. Por isso ele conta como dado pessoal.
2. `texto` e `link` de alguém no filtro dão `sem_permissao` na Lista, nas Lideranças, no Mapa, na árvore e na planilha. A resposta é a mesma para quem existe e para quem não existe.
3. Regra num lugar só: `filtro_do_acesso` (filtro), `pessoas_linhas` (linha da pessoa), `slug_da_pessoa` e `slug_de_entrada` (links), `convite_ve` (convites).
4. A prova 23 chama toda função com `grant` com perfis sem a permissão e procura dado pessoal na resposta. Função nova sem chamada e sem isenção com motivo faz a prova falhar.
5. Aliados do Simular votos têm nome digitado pela equipe e não são pessoas da rede. Ficam como antes, pelo destino `simular`.

### 8.11 Função do banco sem botão na tela

Nada foi removido. A web decide se cria o botão.

| Função ou campo | O que faz |
|---|---|
| `pessoa_acao` com `marcar_pendente` | volta o celular para "a confirmar" |
| `pessoa_acao` com `nome_exibicao` | muda o nome que aparece de 1 pessoa |
| `pessoa_acao` com `remover` | tira pessoas da rede; a rede abaixo delas continua contada |
| `regiao_municipio_incluir` com `p_excecao` | município que fica fora da região, mesmo com a região de baixo dentro |
| `equipe_mudar` com `pessoa` | liga o acesso a uma pessoa da rede |
| `planilha` da organização | números, pessoas, lideranças, links, equipe, perfis e histórico |
| `aprovados`, `a_aprovar`, `combinado_aprovado` e `combinado_a_aprovar` em `gasto_listar` | separa gasto aprovado do que espera aprovação |

Até a versão 14, a lista tinha também a cor da região, o título de eleitor e os arquivos do gasto. Desde a versão 15, o banco não os aceita (seção 8.24).

### 8.12 Chave da gravação (versão 8)

A rede pode cair depois da gravação e antes da resposta. O Chrome repete a chamada sozinho, e o banco gravava 2 vezes.

1. A tela cria 1 UUID (`crypto.randomUUID()`) por ação da pessoa e manda no cabeçalho `x-multiplica-chave`.
2. A mesma chave, da mesma sessão, em 24 horas, não grava de novo. Resposta: erro `gravacao_repetida` (HTTP 400).
3. No convite público, a chave vale por origem. Resposta: `{"ok": false, "erro": "gravacao_repetida"}`. Quem já está na rede recebe o `link` pela regra da seção 7.1.
4. Se a gravação falha, a chave fica livre. A tela pode repetir com a mesma.
5. Sem o cabeçalho, tudo segue como antes. Chave fora do formato: `chave_invalida`.
6. O banco guarda só o hash da chave e o da sessão ou da origem, em `gravacao_chave`.
7. Lugar único: `conta_atual`, por onde passa toda função com login. `convite_cadastrar` e `titular_pedir` chamam direto. `entrar`, `sair`, `convite_abrir`, `listas_cadastro` e `municipios_buscar` não usam a chave.
8. A leitura não precisa da chave. Se a tela mandar a mesma chave em 2 chamadas, a 2ª é recusada, mesmo que só leia.

### 8.13 Leitura por destino (versão 8)

O que a tela esconde, o banco recusa com `sem_permissao`. O perfil precisa de 1 dos destinos da linha. O Acesso total abre tudo.

| Função | Destinos na candidatura | Destinos na organização |
|---|---|---|
| `inicio` | `inicio`, `planilhas` | `candidaturas`, `marca` |
| `organizacao_resumo` | | `candidaturas`, `marca` |
| `pessoa_abrir`, `pessoa_acao` | `inicio`, `pessoas`, `minha_rede`, `mapa`, `convites`, `ajustes` | |
| `pessoas_listar` | `inicio`, `pessoas`, `minha_rede`, `mapa`, `convites`, `ajustes`, `planilhas`; com busca por texto, também `gastos` e `equipe` | `candidaturas` |
| `rede_abrir`, `rede_de_fora` | `pessoas`, `minha_rede`, `mapa` | |
| `liderancas_listar` | `pessoas`, `minha_rede` | `candidaturas` |
| `mapa_dados` | `mapa`, `pessoas`, `minha_rede`, `inicio` | `candidaturas` |
| `regiao_listar` | `mapa`, `pessoas`, `minha_rede`, `equipe`, `ajustes` | |
| `link_listar` | `convites`, `planilhas` | `convites`, `planilhas` |
| `link_dias` | `convites` | `convites` |
| `meta_listar` | `ajustes` | |
| `gasto_listar` | `gastos` (e a permissão de financeiro) | |
| `planilha` de pessoas e lideranças, `planilha_pagina` | `planilhas`, `pessoas`, `minha_rede`, `mapa` | `candidaturas` |

### 8.14 Pedido de acesso pelo link de equipe (versão 8)

1. Quem se cadastra pelo link de equipe entra na rede e abre 1 pedido de acesso. Nenhum acesso nasce sozinho.
2. O pedido guarda o perfil do link. Quem já está na rede também pode pedir, e `ja_estava` diz isso à equipe.
3. 1 pedido aberto por pessoa. Pedir de novo não troca o e-mail do pedido aberto.
4. A equipe aprova ou recusa em `equipe_pedido_aprovar` e `equipe_pedido_recusar`. Vale o teto do perfil (seção 8.9).
5. Na aprovação, a equipe pode trocar o e-mail, o perfil e a região. Sem e-mail no pedido, ela informa um (`email_obrigatorio`).
6. A conta nova recebe a senha inicial 1 vez, na resposta da aprovação. Se a resposta se perder, use `equipe_senha_nova`.
7. Cada passo fica no histórico: `equipe_pedir`, `equipe_pedido_aprovar`, `equipe_pedido_recusar`.
8. A recusa e a exclusão do titular apagam o e-mail do pedido. Depois da recusa, a pessoa pode pedir de novo.

9. A partir da versão 9, `inicio.acoes` traz 1 tarefa com a chave `pedidos_acesso`, o `valor` e o `destino` `equipe`. O número é o de `gestao_resumo.equipe.pedidos`: só pedidos abertos, dentro do alcance do perfil, e só para quem abre Equipe.

### 8.15 Palavras reservadas (versão 9)

A lista única é a tabela `palavra_reservada`, com 50 palavras. Ela sai de `RESERVADAS`, em `cargas/gerar_cargas.py`. `norm_slug` recusa a palavra em link, candidatura e organização; `slug_disponivel` a evita no endereço que nasce do nome. A web repete a lista, e um teste dela lê `cargas/0200_referencia.sql` e prova que as 2 são iguais. Palavra nova: entre em `RESERVADAS`, numa migração e na web.

### 8.16 População dos municípios (versão 15)

1 base e 1 ano para o país inteiro: a estimativa anual mais recente do IBGE. Ela troca a cada ano, até sair o próximo Censo.

| Item | Valor |
|---|---|
| Ano em uso | 2026, com data de referência em 1º de julho de 2026 |
| Fonte | IBGE, Estimativas de População, SIDRA, tabela 6579, variável 9324 |
| Publicação | 28/08/2026. Consulta em 27/12/2026: era o ano mais recente publicado para todos os municípios |
| Municípios | 5.571, todos com valor |
| Soma | 214.211.951 pessoas, igual ao total do Brasil publicado pelo IBGE |
| Antes | 203.098.893 pessoas: Censo 2022 em 5.568 municípios e estimativa de 2025 em 3 |

Conferência por um segundo caminho: a planilha `POP2026_20261029.xlsx`, do diretório de arquivos do IBGE, traz os mesmos 5.571 valores.

| Total | SIDRA, soma dos municípios | IBGE, total publicado |
|---|---:|---:|
| Brasil | 214.211.951 | 214.211.951 |
| São Paulo | 46.179.008 | 46.179.008 |
| Rio de Janeiro | 17.225.410 | 17.225.410 |
| Mato Grosso | 3.950.330 | 3.950.330 |

**Onde fica o ano.** Num lugar só: a linha de maior `ano` em `populacao_base`. `municipio.populacao` traz os valores dela. `populacao_listar` entrega à tela o ano, a fonte e a população de 1 UF. O Mapa escreve a fonte e o ano na legenda. A malha do mapa não traz população. O banco também usa a população na ordem da busca de município.

**Troca anual, em 1 comando:**

```
py -3.12 banco/cargas/populacao_anual.py 2027
```

O comando baixa o ano do IBGE, confere e grava a migração, a volta, a carga `0100`, `cargas/populacao.json` e a cópia do modo exemplo. Se 1 conferência falhar, ele para e não grava nada. Ele confere:

1. O IBGE já publicou o ano pedido.
2. Os municípios são os mesmos da base, todos com população.
3. A soma é igual ao total do Brasil e ao total de cada uma das 27 UFs.
4. Nenhum município varia mais que o limite: 12% por ano desde a base em uso. `--limite` muda o limite. `--aceitar` recebe os códigos já conferidos na fonte.

Depois, rode `node rodar.mjs 53` em `banco/testes` e aplique a migração. Com `--conferir`, o comando baixa de novo e compara com os arquivos gravados, sem gravar:

```
py -3.12 banco/cargas/populacao_anual.py 2026 --conferir
```

Fonte: <a href="https://sidra.ibge.gov.br/tabela/6579" target="_blank" rel="noopener noreferrer">IBGE, SIDRA, tabela 6579</a>.

### 8.17 Erro de restrição (versão 10)

Entrada fora da regra devolve sempre um erro tratado: código estável e mensagem que diz a regra. A regra fica num lugar só, `erro_de_gravacao(tabela, restrição, coluna)`. A função que grava põe o comando num bloco, pega o erro das classes 23 (restrição) e 22 (formato) e chama `erro_de_gravacao`. Restrição que a lista não conhece vira `dados_invalidos`, nunca o texto do banco.

A lista das funções saiu de uma varredura. A prova 37 chama as 90 funções com `grant` com entrada inválida. Antes da versão 10, 8 delas deixavam sair o erro cru 23514, 23502 ou 23505. Depois, nenhuma.

Restrição nova em tabela que a tela grava: acrescente o caso em `erro_de_gravacao`, na mesma migração. Função nova que grava: repita o bloco. A prova 37 falha se uma delas deixar sair erro de restrição.

### 8.18 Autorização de mensagens (versão 11)

Quem não autorizou mensagens não recebe oferta de mensagem. Autorizou quem marcou a autorização `mensagens` no convite e não a retirou.

| Peça | O que faz |
|---|---|
| `autorizam_mensagens()` | A regra única, interna: as pessoas com a autorização vigente. O índice parcial `consentimento_mensagens` responde sem ler a tabela |
| Filtro `consentimento` | Aceita `mensagens` (autorizou), `sem_mensagens` (não autorizou, ou retirou), `cadastro` e `organizacao`. Outro valor: `filtro_invalido` |
| `listas_cadastro` | `autorizacoes` [`chave`, `nome`]: as opções do filtro. A tela usa a lista para saber se o banco conhece `sem_mensagens` |
| Linha de pessoa | `mensagens` (sim ou não) em `pessoas_listar`, `liderancas_listar`, `pessoa_abrir`, `rede_abrir`, `inicio.ultimas`, `baixar_planilha` e nas 2 planilhas de pessoas |
| `inicio.acoes` | "Chame" e "Dê boas-vindas" contam só quem autorizou e trazem `filtro`, o que a lista abre |
| `inicio.numeros` | `sem_contato` e `novos_7d` trazem `autorizaram`, fora da organização |
| `pessoa_acao`, `registrar_contato` | `tipo` = `mensagem` com 1 pessoa ou mais sem autorização: `mensagem_sem_autorizacao`, e nada é gravado. Ligação, visita e evento valem para todos |

O banco recusa, em vez de marcar, porque a tela já tira a opção: uma chamada assim é erro ou desvio. Parar as mensagens em Meus dados grava `revogado_em` e tira a pessoa de tudo isso na chamada seguinte.

**"Pediu para sair" (versão 15).** Quando a equipe grava o contato com o resultado `pediu_para_sair`, a pessoa deixa de autorizar mensagens na mesma gravação. `pessoa_acao` grava `revogado_em` e devolve `mensagens_retiradas`: quantas pessoas perderam a autorização. A linha do Histórico traz o mesmo número. `autorizam_mensagens` continua a fonte única.

Nenhuma função da equipe devolve a autorização. A pessoa volta a autorizar por ato dela: entra de novo pelo convite, com o mesmo celular e o mesmo primeiro nome, e marca a autorização. O cadastro não se repete.

O número `sem_contato` continua a somar todos: quem não autorizou pode receber ligação ou visita. Por isso o nome deixou de ser "Falta chamar".

### 8.19 Ritmo da meta (versão 11)

`meta_listar` traz `entradas_7d` e `dias_restantes` em cada meta. `inicio.meta` traz os 2 e `ate`. `dias_restantes` é o prazo menos o dia de hoje em São Paulo: 0 no dia do prazo, negativo depois dele, nulo sem prazo. `entradas_7d` é igual ao total de `pessoas_listar` com o filtro da meta e a chave `novos_7d`.

O banco manda os números e não faz a conta. A conta fica num lugar só, `ritmoDaMeta`, em `web/js/regras.js`.

### 8.20 Só a própria área (versão 12)

A resposta inteira de cada função para na área de quem pede. A área é:

| Perfil | Área |
|---|---|
| Liderança, e perfil criado com "só a própria rede" | a própria pessoa e a rede dela |
| Perfil criado preso à região | quem mora nos municípios da região, e a própria pessoa do acesso |
| Os outros | a rede inteira da candidatura |

`na_area` é a regra única. Quem vê a rede inteira recebe a mesma resposta de antes.

| Peça | Regra |
|---|---|
| `trilha` ("Quem trouxe") | Começa no topo da área. Com 1 pessoa de fora no meio, começa logo abaixo dela: juntar as 2 pontas diria que uma trouxe a outra |
| `indicado_por`, `indicado_por_nome` e `fonte_inicial` | Só saem quando a pessoa está na área |
| `entrou_pelo_link` | Não sai quando o dono do link está fora: o endereço costuma ter o nome do dono |
| `inicio.fontes` | Só as fontes que estão na área |
| `equipe_listar` | `pessoa_id` e `pessoa` do acesso só saem quando a pessoa está na área |

O que saía antes, medido pela prova 43 com a volta da 64. O número é a quantidade de valores de pessoa de fora (id, nome, link ou celular) na varredura:

| Função | O que devolve de outra pessoa | Liderança | Preso à região |
|---|---|---:|---:|
| `pessoa_abrir` | quem trouxe, fonte inicial, caminho e link de entrada | 59 | 743 |
| `rede_abrir` | quem trouxe e caminho | 6 | 573 |
| `inicio` | quem trouxe, em "Quem entrou agora", e "Fontes que mais cresceram" | 0 | 14 |
| `pessoas_listar` (Lista e busca) | quem trouxe | 0 | 60 |
| `liderancas_listar` | quem trouxe | 0 | 54 |
| `planilha`, pessoas e lideranças | quem trouxe | 0 | 578 |
| `planilha_pagina`, pessoas e lideranças | quem trouxe | 0 | 578 |
| `pessoa_acao`, planilha das marcadas | quem trouxe | 0 | 155 |
| `equipe_listar` | pessoa ligada ao acesso | recusa | 2 |

Com a 64, as 9 linhas dão 0. Não vazavam: `link_listar`, `mapa_dados`, `regiao_listar`, `meta_listar`, `equipe_pedido_listar`, `titular_listar`, `gestao_resumo`, `planilhas_contar`, `campanha_abrir`, `aliado_listar` e `cenario_listar`. `historico_listar` vazava, e a medida desta versão não viu: a prova não tinha ação antiga sobre pessoa de fora. A seção 8.21 corrige.

`nivel` não mudou: é a distância até a candidatura e não identifica ninguém.

### 8.21 O Histórico para na área (versão 13)

O perfil restrito vê no Histórico só as ações dele. Uma ação antiga pode citar pessoa que depois saiu da área: a cidade saiu da região, ou a pessoa mudou de rede. A linha continua, porque a ação aconteceu. `historico_fora` troca quem está fora, pela regra única `na_area`.

| Parte da linha | O que sai para o perfil restrito |
|---|---|
| Identificador de pessoa de fora, em qualquer campo do detalhe | "Pessoa de fora da sua área", o mesmo texto das outras telas (até a versão 14, "pessoa fora da sua área") |
| Convite de pessoa de fora | o mesmo texto, no endereço e no nome do convite: os 2 costumam ter o nome do dono |
| Filtro de planilha pelo link de pessoa de fora | o mesmo texto |
| Texto digitado na busca de uma planilha | "[busca]", como `planilha_pagina` já grava |
| Quem fez, quando, ação e tipo | sem mudança |

`fora_da_area` diz quantas pessoas da linha estão fora. Só vem quando há 1 ou mais. Vale em `historico_listar` e na planilha do Histórico. Quem vê a rede inteira recebe a mesma resposta de antes. A trilha gravada não muda.

Antes da 65, medido pela prova 43: 27 valores de pessoa de fora em `historico_listar` e 27 na planilha, no perfil preso à região e no perfil criado com "só a própria rede". Com a 65, 0.

### 8.22 Toda pessoa da área aparece na árvore (versão 14)

`rede_abrir` conta em `total` toda pessoa da área e mostra em `diretas` só quem tem à vista quem a trouxe. Quem veio por pessoa de fora ficava só em `fora`: o número do alto e a árvore não fechavam.

`rede_de_fora` traz essas pessoas, no ponto da árvore em que o caminho se perde. Vem só a mais alta de cada caminho. Quem ela trouxe já está no ramo dela, então ninguém aparece 2 vezes.

| Caso | Perfil | Em `sairam` |
|---|---|---|
| Quem trouxe mora fora da região | preso à região | não |
| Quem trouxe é da área e saiu da rede | todos | sim |

`sairam` separa os 2 casos, para a tela dar o nome certo ao grupo. A resposta não traz nome, identificador nem convite de quem está fora. As provas 23, 37 e 43 chamam a função em cada perfil.

Medido pela prova 49 com as 1.500 pessoas de exemplo e 2 que saíram da rede: 21 de 21 árvores inteiras, 7 perfis com 3 filtros, com alto = soma dos ramos = `pessoas_listar` = contagem direta na tabela.

### 8.23 Gastos só para quem tem a permissão (versão 15)

Regra: vê e lança gastos quem tem o Acesso total, ou o perfil criado que recebeu a permissão financeira de uma conta de Acesso total. Os outros não recebem nenhum sinal de que gastos existem.

| Ponto | Regra |
|---|---|
| Quem dá a permissão | Só o Acesso total da candidatura. Cada ato fica no Histórico. A organização e a plataforma não dão |
| Área restrita | `financeiro` não combina com `so_propria_rede` nem com `preso_a_regiao`. A restrição `perfil_financeiro_sem_restricao` recusa: `perfil_financeiro_restrito` |
| Perfil que já tinha os 2 | Perde a financeira na migração, com linha no Histórico |
| Destino `gastos` | O gatilho `perfil_sem_gastos` o tira do perfil sem a permissão |
| `meus_acessos`, `perfil_listar`, `gestao_resumo`, `planilhas_contar` | Sem a permissão, a chave não vem. Não vem nem como falso |
| Nome do perfil que tem a permissão | "Outro perfil", com `perfil_id` nulo, em `equipe_listar`, `equipe_pedido_listar`, `link_listar` e `plataforma_acessos`. `perfil_listar` não o traz. A web troca por "Perfil criado pela equipe" e usa o mesmo texto em todo perfil criado que o acesso não pode dar |
| Funções de gasto | `sem_permissao`, com o texto de qualquer área fechada |
| Planilha `gastos` | `planilha_invalida`, como nome que não existe |
| Histórico | Saem as linhas de gasto, de pagamento, da planilha de gastos e do perfil que tem a permissão. O `total` acompanha. Nas outras, o detalhe perde a chave `financeiro` e o destino `gastos` |

Limite: criar perfil com o mesmo nome de um perfil escondido devolve `perfil_repetido`. O nome é único na candidatura. A resposta não diz o que o perfil abre.

A prova 52 e a sonda da pasta `integracao` varrem a resposta de cada função, com cada perfil sem a permissão, e procuram dado, contagem ou palavra de gasto. Resultado: 0.

### 8.24 Campo sem uso não é pedido nem guardado (versão 15)

As colunas ficam, vazias. Nada foi apagado. O campo antigo que chega de uma página aberta antes da troca é ignorado e não entra no Histórico.

| Campo | O que muda |
|---|---|
| Rua, número, complemento e bairro | O convite pede só o CEP. A cidade vem dele. O CEP só é guardado com o campo `endereco` ligado |
| Data de nascimento | Vira a declaração "Tenho 16 anos ou mais". Com o campo `nascimento` ligado, `tem_16_anos` precisa ser `true` (`idade_nao_declarada`). Nem a data nem a declaração são guardadas |
| Título de eleitor, zona e seção | O campo `titulo` sai de toda candidatura, e a restrição `campanha_campos_em_uso` o recusa |
| Arquivo do contrato e do comprovante, logotipo, cor da região | Ignorados nas 6 funções que os recebiam |
| Ano da eleição | Sai em `apresentacao`: a tela mostra em Ajustes e no convite |
| Nome completo de quem concorre | Sai em `quem_ve`: o convite mostra em "quem guarda o seu cadastro" |

O termo `cadastro` ganha a versão 2, com a lista do que pode ser pedido. A situação dele é "a validar com advogado". Quem aceitou a versão 1 continua com ela.

### 8.25 Área de atuação e origem da entrada (versão 15)

1. O filtro `segmento` vale na Lista, em Quem trouxe quem, no Mapa e nas planilhas. Valor fora da lista: `filtro_invalido`. As planilhas de pessoas e de lideranças trazem a coluna `segmento`, com o nome da área.
2. `link_listar` e `link_dias` dividem as entradas em `por_link` e `por_qr`. O que não veio do QR conta como link. `por_link` + `por_qr` = `cadastros`, sempre.

### 8.26 Envio de e-mail (versão 16)

1. `email_enviar(p_tipo, p_para, p_codigo, p_acesso)` é a única função que chama o Resend. Ela lê a chave no Vault, no segredo `multiplica_resend_envio`. Nenhuma função aberta devolve a chave.
2. O pedido vai ao `pg_net`, que envia depois do `commit`. Gravação desfeita não manda e-mail.
3. `email_enviar` nunca levanta erro. Ela devolve `pedido`, `recusado_limite`, `falhou` ou `nao_configurado`.
4. `email_parametro` tem 1 linha: endereço do serviço, remetente, site e limites. O endereço só pode ser o do Resend ou `127.0.0.1`, para a prova.
5. Limites, em janelas corridas: 3 por hora e 6 por 24 horas para cada destinatário; 80 por 24 horas no total. O plano grátis do Resend aceita 100 por dia e 3.000 por mês.
6. `email_envio` só aceita inclusão: 1 linha no pedido e 1 linha com o resultado, com o mesmo `envio`. Guarda o hash do destinatário. Não guarda e-mail, corpo nem código.
7. Quem confere a resposta: a tarefa `multiplica_email_conferir` do `pg_cron`, a cada 30 minutos, e `plataforma_emails`, ao abrir. O `pg_net` guarda a resposta por 6 horas. Sem resposta nesse prazo, a linha diz `sem_resposta`.
8. `enviado` diz que o Resend aceitou o e-mail. Não diz que ele chegou. Devolução e spam ficam no painel do Resend.

Guardar a chave, 1 vez, no editor SQL do Supabase. O valor nunca entra em arquivo:

```sql
select vault.create_secret('<chave>', 'multiplica_resend_envio', 'Envio de e-mail da MultipliqueAi');
```

Conferir sem mostrar a chave: `select multiplica.email_ligado();`

Parar todo envio: apagar o segredo. A web volta a mandar pedir a senha à equipe.

### 8.27 Aviso da conta (versão 16)

1. Conta criada e senha nova mandam 1 e-mail à pessoa. Ele diz para usar "Esqueci a senha" e nunca leva a senha inicial.
2. O e-mail não cita candidatura, Frente, partido nem pessoa.
3. Conta que já existia recebe o aviso de acesso novo desde a versão 19 (seção 8.33).
4. As 9 funções que devolvem `senha_inicial` devolvem também `aviso_email`: `pedido`, `recusado_limite`, `falhou` ou `nao_configurado`. Desde a versão 19, o campo vem também para a conta que já existia.
5. Falha no aviso não desfaz a criação da conta.

### 8.28 Senha por código (versão 16)

| Item | Regra |
|---|---|
| Código | 6 números. Vale 15 minutos, serve 1 vez e aceita 5 tentativas de quem o pediu (seção 8.40). Pedir outro anula o anterior |
| Guarda | `senha_codigo`, 1 linha por conta, com o hash bcrypt do código |
| Pedido | A mesma resposta e o tempo mínimo de 0,6 s, com e sem conta |
| Uso | A regra da senha é conferida antes do código, e não gasta tentativa. Código errado, vencido, usado ou de outra pessoa: `codigo_invalido` |
| Depois de gravar | Encerra todas as sessões da conta, zera a espera da entrada e tira `trocar_senha` |
| Histórico | `senha_codigo_pedir`, `senha_codigo_falha` e `senha_codigo_usar`. Nunca o código nem a senha |

### 8.29 Nome de perfil e rede social (versão 17)

| Ponto | Regra |
|---|---|
| Nome do perfil | 1 vez só na mesma candidatura ou organização. A comparação não conta maiúscula, acento, espaço nas pontas nem espaço repetido |
| Onde fica | 2 índices únicos: `perfil_nome_igual_campanha` e `perfil_nome_igual_organizacao` |
| Resposta | `perfil_repetido`: "Já existe um perfil com este nome. Escolha outro nome." |
| Rede social | `norm_rede` tira todos os sinais "@" do começo: "@@maria" grava "maria" |

A migração não muda dado. Se já houver 2 nomes iguais no mesmo lugar, ela para e nada muda. Troque 1 dos nomes na tela Perfis e aplique de novo.

### 8.30 Perfis do lugar em Incluir acesso (versão 18)

`plataforma_perfis(p_alvo)` devolve os perfis da candidatura ou da organização: `id`, `nome`, `tipo` e `fixo`.

| Ponto | Regra |
|---|---|
| Quem chama | Só a administração da plataforma. Os outros recebem `sem_permissao` |
| O que traz | Todos os perfis do lugar, também os que ninguém usa. O fixo vem primeiro |
| O que não traz | As permissões do perfil. O perfil com a permissão financeira continua oculto |
| Lugar que não existe | `alvo_nao_existe` |

Antes, a tela só conhecia os perfis que já tinham alguém. Na Frente recém-criada, aparecia só "Acesso total".

### 8.31 Ano da eleição pelo cargo (versão 19)

`eleicao_proxima(p_cargo, p_dia)` é a única conta do banco. O dia padrão é o de São Paulo.

| Cargo | Ano |
|---|---|
| Municipal | próximo ano divisível por 4: 2028, 2032 |
| Estadual, distrital e federal | próximo ano par que não é municipal: 2026, 2030 |
| De entidade, como conselho | o ano do dia. Não há calendário definido para eles |

1. O ano da eleição vale até o 1º domingo de outubro, inclusive. Depois dele, a conta passa à eleição seguinte.
2. `organizacao_candidatura_criar` grava o ano informado, dentro da faixa da seção 8.36. Sem ano, grava o calculado.
3. `listas_cadastro` devolve `eleicoes`, com o ano de cada cargo. A tela só mostra o que veio do banco.
4. Nenhuma candidatura existente muda.

### 8.32 Limites do e-mail com pedidos simultâneos (versão 19)

1. `email_enviar` prende o destinatário e, depois, o total do dia. As 2 travas duram até o fim da transação. Assim, conta e registro acontecem 1 de cada vez.
2. Cada transação envia a 1 destinatário só. A ordem das travas é sempre a mesma, e 2 pedidos não se travam.
3. `senha_codigo_pedir` conta os pedidos de cada origem para o mesmo e-mail: até 2 por hora e 3 por dia (`origem_por_hora` e `origem_por_dia`, em `email_parametro`). A conta fica em `tentativa`, que se apaga em 1 dia.
4. A resposta e o tempo mínimo são os mesmos com conta, sem conta e acima do limite. O Histórico grava `recusado_origem`.
5. Limite conhecido até a versão 21: 2 ou mais origens juntas gastavam os 3 códigos por hora da pessoa. A versão 22 resolve (seção 8.37). Pessoas na mesma rede contam como 1 origem.

### 8.33 Aviso do acesso novo (versão 19)

1. Quem já tem conta e ganha um acesso recebe 1 e-mail: o perfil, onde ele vale e o endereço de entrada. Sem senha e sem código.
2. Quem envia é `email_enviar`, com o tipo `acesso_novo`, o mesmo remetente, o mesmo visual e os mesmos limites.
3. O gatilho `acesso_ganho`, em `membro` e em `plataforma_admin`, pede o envio. Vale nas funções que incluem pessoa por e-mail.
4. A organização com exibição `nada` não tem o nome citado: "O nome do lugar aparece depois que você entra." O perfil com a permissão financeira também não tem o nome citado. Nome com cara de endereço não sai.
5. Falha no aviso não desfaz o acesso. `aviso_email` diz o resultado.

### 8.34 Mudar o final do link (versão 19)

`link_final_mudar(p_acesso, p_final)` vale para a candidatura, a Frente e o Partido do acesso.

| Ponto | Regra |
|---|---|
| Quem muda | Na candidatura, quem abre Ajustes com edição. Na organização, quem abre Convites com edição |
| Final novo | As mesmas regras da criação. Usado hoje ou antes por outro convite: `slug_ja_usado` |
| Final antigo | Fica em `link` com o tipo `antigo` e a coluna `atual`. Abre o mesmo convite. Não aparece em lista, número nem planilha |
| Voltar atrás | Quem mudou pode voltar a um final que já foi seu |
| Visitas e cadastros | Seguem no final atual |
| Histórico | `link_final_mudar`, com o final de antes e o de depois |

### 8.35 Mudar o ano da eleição (versão 20)

A regra está em `candidatura_gravar`, que serve a `organizacao_candidatura_ajustar` e a `plataforma_candidatura_mudar`.

| Ponto | Regra |
|---|---|
| Quem muda | Quem já mudava o cargo: Acesso total da organização com edição, numa candidatura ativa dela, e a administração da plataforma |
| Faixa | Do ano de hoje, no dia de São Paulo, a 8 anos à frente. Fora dela, vazio ou com letra: `ano_invalido` |
| Trocar só o cargo | Não troca o ano. A tela sugere o de `eleicao_proxima`, e a pessoa decide |
| Ajustes | `campanha_ajustar` continua a recusar o ano com `campo_nao_editavel` |
| Histórico | `eleicao_ano` no antes e no depois, só quando muda |

Desde a versão 21, a criação usa a mesma faixa (seção 8.36).

### 8.36 A mesma faixa do ano na criação e na mudança (versão 21)

| Função | O que faz |
|---|---|
| `eleicao_faixa()` | Interna. É o único lugar da faixa: `de` é o ano de hoje, no dia de São Paulo, e `ate` é 8 anos à frente |
| `eleicao_ano_ler(texto)` | Interna. Lê o ano e recusa o que está fora da faixa, com `ano_invalido` |

1. `organizacao_candidatura_criar` e `candidatura_gravar` chamam `eleicao_ano_ler`.
2. Na criação, sem ano ou com `null`, vale o de `eleicao_proxima`.
3. `listas_cadastro` devolve `eleicao_faixa`, e a tela confere antes de enviar.
4. A candidatura que já existe com o ano fora da faixa não muda. Gravar outro campo dela não pede ano novo.

### 8.37 Código de senha por origem nova (versão 22)

| Quem pede | Limite |
|---|---|
| Origem que já entrou na conta (a sem uso há 180 dias sai na próxima entrada) | o da pessoa: 3 por hora e 6 por dia. Os pedidos de origem nova não contam |
| Origem que nunca entrou na conta | 2 por hora e 3 por dia, por origem, e teto de 6 por dia por conta, somadas todas (`origem_nova_por_dia`, em `email_parametro`) |

1. `conta_origem` guarda o hash de cada origem que entrou com a senha. O gatilho `sessao_origem` grava. `sessao` não serve: a linha some com 12 horas sem uso.
2. `email_envio.origem_nova` marca o pedido. `email_enviar` conta os 2 grupos em separado.
3. A resposta e o tempo mínimo são os mesmos nos 2 casos. O total de 80 e-mails por dia não muda.
4. Limite conhecido: quem pede de um aparelho novo divide o teto de 6 por dia com quem pede de fora.
5. Limite conhecido até a versão 22: 5 tentativas erradas, de qualquer origem, anulavam o código aberto. A versão 23 resolve (seção 8.40).

### 8.38 E-mails enviados (versão 22)

1. `plataforma_emails` devolve 1 linha por e-mail, com a última situação dele. Só o administrador da plataforma lê.
2. O banco guarda só o hash do destinatário. `para` sai da conta com o mesmo hash, com a 1ª letra e o domínio (`email_mascarado`).
3. O texto e o código não estão no registro, então não há como devolvê-los.

### 8.39 Código com bilhete (versão 23)

1. `acesso_abrir(p_acesso)` devolve `bilhete`, `modulo` e `junto` (os outros arquivos, para a web pedir todos ao mesmo tempo) a quem tem a permissão financeira no acesso. Para os outros, a resposta é a de uma função que não existe.
2. O bilhete vale 60 segundos. `acesso_bilhete` guarda só o hash dele e a sessão de quem pediu.
3. `acesso_conferir(p_bilhete, p_sessao)` diz só `true` ou `false`. `p_sessao` é um resumo do token, nunca o token. Sessão encerrada, vencida ou de conta inativa: `false`.
4. `meus_acessos` traz `mais: true` a quem tem a permissão. `financeiro` continua, para a web anterior.
5. Limite conhecido: quem perde a permissão ainda usa por até 60 segundos o bilhete que já tinha. O dado é negado na hora.

### 8.40 Tentativas do código por origem (versão 23)

| Quem tenta | Tentativas erradas por código |
|---|---|
| A origem que pediu o código | 5 |
| Cada outra origem | 3 |
| Todas as outras origens, somadas | 5 |

1. Contra 1 código são 10 tentativas no máximo. Antes eram 5. A chance de acertar por sorteio é de 10 em 1 milhão por código.
2. A resposta é a mesma em todos os casos: `codigo_invalido`.
3. O código aberto antes da migração 90 não tem origem e segue a regra antiga.
4. Limite conhecido: quem pede numa rede e usa em outra divide as 5 tentativas com as outras origens. Ele volta à rede de antes ou pede outro código.

## 9. Números (registro em `metrica`)

| Chave | Rótulo | Medida | Contextos |
|---|---|---|---|
| `rede_total` | Pessoas na rede | pessoas | Acesso total, liderança, organização |
| `diretas` | Convidadas por você | pessoas | liderança |
| `confirmados` | Celular confirmado pela equipe | pessoas | Acesso total, liderança, organização |
| `pendentes` | Celular a confirmar | pessoas | Acesso total |
| `novos_7d` | Entraram em 7 dias | pessoas | Acesso total, liderança, organização |
| `novos_14d` | Entraram em 14 dias | pessoas | Acesso total, organização |
| `liderancas` | Lideranças | pessoas | Acesso total, organização |
| `liderancas_ativas` | Lideranças com entrada em 14 dias | pessoas | Acesso total, organização |
| `cidades` | Municípios com pessoas | municípios | Acesso total, liderança, organização |
| `sem_contato` | Sem contato (até a versão 10: Falta chamar) | pessoas | Acesso total, liderança |
| `pedidos_abertos` | Pedidos de exclusão | pedidos | Acesso total |

`pedidos_abertos` tem `lista` = `pedidos`: o filtro `{"chave": "pedidos_abertos"}` abre `titular_listar`. A conta é a dos pedidos sem atendimento da campanha, a mesma da lista. `pessoas_listar` e `mapa_dados` recusam essa chave com `chave_de_outra_lista`.

Os outros números saem de `conta_pessoas`, a conta única (versão 7; `pessoas_filtradas` é o nome antigo e chama a mesma regra). `inicio`, `organizacao_resumo`, `mapa_dados`, `planilha`, `rede_abrir`, `liderancas_listar`, `link_dias` e `pessoas_listar` passam por ela.

Desde a versão 7:

1. A pessoa da própria candidatura (papel `candidato`) não conta. "Pessoas na rede" é quem entrou por convite. Ela segue como raiz da árvore, com ficha.
2. 7, 14 e 30 dias são dias do calendário de São Paulo: hoje e os 6, 13 ou 29 anteriores. O número fecha com o gráfico por dia.
3. `diretas` de cada pessoa conta só a região do perfil, como `rede`. Diretas nunca passam da rede.
4. O gráfico por dia lê `pessoa`. `resumo_dia` está parada: ninguém lê nem grava.

 Liderança: 3 indicações diretas ou mais, ou papel `lideranca`, sem o candidato. Liderança ativa: liderança com 1 entrada ou mais na sub-rede em 14 dias. As 3 indicações contam a rede inteira, também para o perfil preso a uma região.

### 9.1 O mesmo filtro em todas as visões (versão 7)

O filtro de `pessoas_listar` vale em `mapa_dados`, `rede_abrir`, `liderancas_listar` e nas planilhas `pessoas` e `liderancas`. Para o mesmo filtro:

`total` da Lista = soma dos municípios do Mapa = `total` da árvore = linhas da planilha.

1. `chaves` aceita até 10 grupos. A pessoa precisa estar em todos: `{"chaves": ["liderancas", "novos_7d"]}` são as lideranças que entraram em 7 dias. `chave` continua valendo e soma com `chaves`.
2. Na árvore com filtro, `rede` e `novos_14d` de cada ramo contam só quem está no filtro. `combina` diz se a própria pessoa está nele. Ramo sem ninguém não vem.
3. `total` conta as pessoas do filtro abaixo do ponto aberto. `fora` conta as que não têm ramo à vista: raiz fora da região do perfil ou pessoa removida no meio do caminho. `total` = soma de `rede` e de `combina` dos ramos, mais `fora`.
4. Para quem escreve função no banco: passe o filtro a `conta_pessoas` numa variável do plpgsql, nunca numa expressão. Só assim o banco usa os índices.

## 10. Partido e Frente

`apresentacao(slug, organizacao, campanha)` é a única função que decide o que aparece. Ela devolve `contexto` (`frente`, `partido` ou `campanha`), `organizacao` e `candidatura`.

1. Contexto de Frente: sem sigla, sem nome de partido e sem número de urna (o número começa pelo número do partido). A organização aparece pela `exibicao`: a marca, o nome do responsável ou nada. Frente criada sem `exibicao` nasce com `nada` (D23).
2. Partido (versão 5, D21): `exibicao` = `marca` ou `nada`; criado sem `exibicao`, nasce com `marca`. Restrição `organizacao_regra_partido_frente_exibicao`: Partido com sigla e sem `responsavel`; Frente sem sigla.
3. Com `nada`, igual para Partido e Frente: `apresentacao` devolve `organizacao` nulo, e `convite_abrir`, `quem_ve`, `inicio`, `campanha_abrir` e toda saída vista pela conta da candidatura ou pelo apoiador não trazem nome, marca nem logo da organização. `quem_ve` diz "a coordenação da candidatura" no lugar do nome: o aviso continua (D19). `meus_acessos` só traz o nome da organização para quem é membro dela. Quem é membro da organização (`organizacao_resumo`: `organizacao_nome`, `exibicao`) e a plataforma (`plataforma_resumo`) continuam vendo o nome.
4. Partido com `nada`: o partido do candidato continua na candidatura (`candidatura.partido`, `numero`), porque é dado da candidatura. Só a organização some.
5. Só o Acesso total da organização muda a escolha, por `organizacao_ajustar`.
6. O contexto vem do link: link com `organizacao_id` de Frente. Versão 8: link ou acesso sem organização também é contexto de Frente quando a candidatura tem Frente ativa (`esconde_partido`). Partido e número saem só em Ajustes. O link do próprio Partido segue mostrando o partido. O link pessoal de quem entra por um link da Frente herda a Frente.
7. Partido só reúne candidatura do próprio partido. A campanha fica sob 1 Partido ativo no máximo. A Frente aceita qualquer partido.

## 11. Testes locais

```
cd banco/testes
npm install
node rodar.mjs
```

| Prova | Arquivo | Casos |
|---|---|---|
| Ida, volta e nova ida das migrações | `t1_ida_volta.mjs` | 6 |
| Formato (nome, celular, e-mail, CPF, CEP, 9 redes, slug) | `t2_formato.mjs` | 116 |
| Unicidade por campanha e funções públicas | `t3_unicidade_publicas.mjs` | 32 |
| Permissão | `t4_permissao.mjs` | 77 |
| Frente sem partido (inclui as saídas do pedido do titular, da organização que abre a candidatura, as 46 saídas novas da versão 4 e as 4 da versão 5) | `t5_frente.mjs` | 146 |
| Números iguais à lista e ao SQL direto (inclui `pedidos_abertos`); `resumo_dia` parada | `t6_numeros.mjs` | 93 |
| Rede em 6 níveis e troca de indicador | `t7_rede.mjs` | 26 |
| Medição e planos; filtros novos; antes e depois da versão 4 no mesmo processo (61 pares de chamadas alternadas); `entrar` e `conta_atual()` com 50.000 sessões | `t8_medicao.mjs` | tempos e 9 casos |
| Celular já cadastrado e pedido do titular | `t9_titular.mjs` | 56 |
| Países (E.164) e partidos do TSE | `t10_referencia.mjs` | 20 |
| Login, sessão, bloqueio, regra da senha, senha inicial (1.000 sorteios) | `t11_login.mjs` | 68 |
| Permissão com o login próprio, organização, plataforma | `t12_contas_permissao.mjs` | 87 |
| Ida e volta das 6 da versão 3 a partir do estado de produção da versão 2 | `t13_producao.mjs` | 18 |
| Números das telas da versão 4 iguais à lista e a uma 2ª conta em JavaScript; Simular votos igual ao protótipo | `t14_telas_numeros.mjs` | 216 |
| Permissão das 14 funções novas, organização pela seção 8.3, `plataforma_historico`, planilhas sem senha | `t15_telas_permissao.mjs` | 82 |
| Ida e volta das 6 da versão 4 a partir do estado de produção, conferido por md5 | `t16_producao_a4.mjs` | 21 |
| Nome que aparece: formato, `nome_mostrar` nas 18 funções com nome, busca pelos 2 nomes, `nome_completo` só para quem pode, D13, `conta_nome_mudar`, anonimização | `t17_nome.mjs` | 90 |
| Aparecer ou não: criação, escolha, 83 saídas com organização em `nada`, membro e plataforma veem; dados da candidatura pela organização e pela plataforma; permissão e `grant` | `t18_exibicao.mjs` | 165 |
| Ida e volta das 4 da versão 5 a partir do estado de produção (md5), com dados gravados antes | `t19_producao_a5.mjs` | 29 |
| Chave da gravação: toda função com login, falha que solta a chave, convite, 24 horas | `t27_chave.mjs` | 39 |
| Frente na própria candidatura; origem; espera; destinos; convite sem aviso; exclusão na trilha | `t28_seguranca.mjs` | 108 |
| Contrato das telas: `meus_acessos`, contagens iguais às linhas de cada planilha, rótulos, milhar | `t29_contrato.mjs` | 97 |
| Planilha em páginas igual à inteira e à anterior | `t30_planilha.mjs` | 20 |
| Pedido de acesso pelo link de equipe | `t31_equipe.mjs` | 35 |
| Volta e nova ida de cada uma das 9 da versão 8, com cadastro gravado | `t32_volta_b2.mjs` | 43 |
| Itens da versão 9: perfil repetido, pedidos no Início iguais a `gestao_resumo`, limites em `meus_acessos`, 50 palavras, município novo. `node t33_fecho.mjs 50` mostra os defeitos de antes (13 de 50) | `t33_fecho.mjs` | 50 |
| Erro tratado: nome de perfil e de região, cor e nível; as 92 funções com `grant` chamadas com entrada inválida, sem erro cru de restrição. `node t37_erro_tratado.mjs 55` mostra as 8 de antes | `t37_erro_tratado.mjs` | 236 |
| Regiões: `regiao_mudar`, `regiao_municipio_incluir`, `regiao_municipio_tirar` | `t34_regioes.mjs` | 55 |
| Volta e nova ida de cada uma das 5 da versão 9 | `t35_volta_b3.mjs` | 20 |
| Tempo de `inicio` e `meus_acessos` antes e depois da versão 9 | `t36_medicao_b3.mjs` | 11 |
| Volta e nova ida de cada uma das 4 da versão 10 | `t38_volta_b4.mjs` | 17 |
| Tempo das 8 funções tocadas, antes e depois da versão 10 | `t39_medicao_b4.mjs` | 8 |
| Autorização de mensagens em 5 perfis (filtro, linha, planilha, ações de Hoje, contato, Meus dados), ritmo da meta, marca da prestação de contas e fonte do cenário | `t40_mensagens_metas.mjs` | 120 |
| Volta e nova ida de cada uma das 4 da versão 11 | `t41_volta_b5.mjs` | 17 |
| Tempo das leituras tocadas, antes e depois da versão 11 | `t42_medicao_b5.mjs` | 11 |
| Só a própria área: a resposta inteira de cada leitura varrida em 7 perfis, caminho sem furo, fontes, e a mesma varredura com a volta. Permanente | `t43_so_a_area.mjs` | 1.026 |
| Volta e nova ida da 64 | `t44_volta_b6.mjs` | 9 |
| Tempo das leituras tocadas, antes e depois da versão 12, em 3 perfis | `t45_medicao_b6.mjs` | 21 |
| O Histórico para na área: cada tipo de ação, em lista e em planilha, nenhuma linha some, e a mesma leitura com a volta. Permanente | `t46_historico_area.mjs` | 89 |
| Volta e nova ida da 65 | `t47_volta_b7.mjs` | 9 |
| Tempo do Histórico, das contagens e do resumo, antes e depois da versão 13, em 3 perfis | `t48_medicao_b7.mjs` | 14 |
| A árvore inteira, ramo a ramo, em 7 perfis e com 3 filtros: cada pessoa da área 1 vez, no lugar certo, soma igual à Lista e à tabela, páginas e permissão. Permanente | `t49_arvore_inteira.mjs` | 103 |
| Volta e nova ida da 66 | `t50_volta_b8.mjs` | 9 |
| "Pediu para sair" retira a autorização em cada ponto de contato; só a pessoa a devolve | `t51_pediu_para_sair.mjs` | 21 |
| Gastos só com a permissão: quem dá, área restrita, perfil que perde, e a varredura de toda função com `grant` em cada perfil sem a permissão. Permanente | `t52_financeiro.mjs` | 52 |
| Base da população: ano num lugar só, soma do país e das UFs, `populacao_listar` | `t53_populacao.mjs` | 15 |
| Campos do convite, termo, filtro e coluna da área de atuação, entradas por link e por QR contra o total | `t54_campos_e_origem.mjs` | 28 |
| Volta e nova ida de cada uma das 7 da versão 15 | `t55_volta_b9.mjs` | 12 |
| Tempo das funções tocadas, antes e depois da versão 15, em 3 perfis | `t56_medicao_b9.mjs` | 30 |
| Senha por código: resposta e tempo iguais com e sem conta, validade, uso único, tentativas, limites, sessões | `t57_senha_codigo.mjs` | 17 |
| Envio de e-mail: limites, registro, resposta conferida, textos, aviso nas funções que criam conta, chave que não sai | `t58_email.mjs` | 52 |
| Volta e nova ida de cada uma das 4 da versão 16 | `t59_volta_b12.mjs` | 13 |
| Nome de perfil sem repetição, rede social com 1 sinal, banco com nomes repetidos, volta e nova ida da 78 | `t60_perfil_nome.mjs` | 34 |
| Perfis do lugar para a plataforma: também sem uso, recusa aos outros perfis, volta e nova ida da 79 | `t61_perfis_do_lugar.mjs` | 9 |
| Ano da eleição por cargo e por dia, ano informado, candidatura antiga sem mudança | `t62_ano_da_eleicao.mjs` | 33 |
| Aviso do acesso novo e limite por origem em "Esqueci a senha". Com uma pasta como argumento, grava o e-mail em texto e em HTML | `t63_email_acesso.mjs` | 38 |
| Final do link que muda: antigo que abre, final usado, volta ao próprio, Histórico e recusa por perfil | `t64_final_do_link.mjs` | 37 |
| Volta e nova ida de cada uma das 4 da versão 19 | `t65_volta_b17.mjs` | 16 |
| Ano da eleição em "Mudar dados": faixa, erro, Histórico e recusa por perfil | `t66_mudar_ano.mjs` | 49 |
| Volta e nova ida da migração da versão 20 | `t67_volta_b19.mjs` | 8 |
| A mesma faixa do ano na criação e na mudança, candidatura antiga sem mudança | `t68_faixa_do_ano.mjs` | 29 |
| Volta e nova ida da migração da versão 21 | `t69_volta_b20.mjs` | 9 |
| Antes e depois da versão 5 com 3.000 pessoas (61 pares de chamadas alternadas) e plano da busca | `t20_medicao_a5.mjs` | tempos e 12 casos |
| Função com login no modo de transação do PostgREST: defeito nas 29 primeiras, POST e só leitura nas 22 funções, regra permanente, 12 horas sem uso, ida e volta da versão 6 | `t21_sessao_leitura.mjs` | 68 |
| Conta da rede e filtro único: candidatura fora, dias do calendário, 39 filtros em 3 acessos iguais em 4 saídas e em JavaScript, árvore inteira, lideranças, diretas na região | `t22_conta_filtro.mjs` | 150 |
| Dado pessoal: toda função com `grant`, 6 perfis sem a permissão, busca e filtro por link, vazamento no estado anterior. Permanente | `t23_dado_pessoal.mjs` | 411 |
| Perfis criados e teto, pedidos, Histórico, planilhas, plataforma, ligação, convites e números por dia | `t24_perfis_convites.mjs` | 115 |
| Tempo antes (30 migrações) e depois (versão 7), 27 chamadas em pares alternados. Critério: mediana das razões, com piora plantada | `t26_medicao_b1.mjs` | 27 |
| Da produção para a versão 7: sonda, volta e nova ida de cada uma das 11; as 11 juntas; 56 chamadas antigas comparadas | `t25_producao_b1.mjs` | 106 |
| Sobras pela resolução do TSE: casos montados à mão, banco igual ao modo exemplo, votos de candidato inválidos | `t70_sobras.mjs` | 120 |
| 2 origens estranhas não gastam o limite da pessoa; e-mails enviados com filtro, páginas e endereço mascarado | `t71_codigo_e_emails.mjs` | 33 |
| Volta e nova ida das migrações da versão 22 | `t72_volta_b22.mjs` | 11 |
| Bilhete: quem recebe, validade, sessão, recusa igual à de função que não existe; tentativas do código por origem | `t73_codigo_com_bilhete.mjs` | 28 |
| Volta e nova ida das migrações da versão 23 | `t74_volta_b23.mjs` | 7 |

Total: 72 provas, 5.073 casos em 31/12/2026 (versão 21: 69 provas, 4.909 casos; versão 20: 67 provas, 4.872 casos; versão 19: 65 provas, 4.815 casos; versão 18: 61 provas, 4.675 casos; versão 17: 60 provas, 4.660 casos; versão 16: 59 provas, 4.629 casos; versão 15: 56 provas, 4.541 casos; versão 14: 50 provas, 4.393 casos; versão 13: 48 provas, 4.267 casos; versão 12: 45 provas, 4.148 casos; versão 11: 42 provas, 3.092 casos; versão 10: 39 provas, 2.948 casos; versão 9: 36 provas, 2.696 casos; versão 8: 32 provas, 2.559 casos; versão 7: 26 provas, 2.196 casos; versão 6: 21 provas, 1.435 casos; versão 5: 20 provas, 1.368 casos; versão 4: 16 provas, 1.065 casos; versão 3: 13 provas, 697 casos). A `t14` varia com o dia: ela conta 1 caso por dia com cadastro nos últimos 30 dias. Deu 216 em 07/12/2026, 215 em 23/12/2026, na `main` e na versão 6, 216 em 27/12/2026, 215 em 28/12/2026 e 212 em 29/12/2026.

Fora da bateria, `api_b2.mjs` prova pela API local (PostgREST em `127.0.0.1:8793`, pasta `integracao`) o que 1 conexão não mostra: chamadas ao mesmo tempo com a mesma chave e origem forjada. São 10 casos com as 50 migrações. `node api_b2.mjs antes` mostra o defeito da origem com 41.

`correio.mjs` faz o papel do `pg_net` e do Resend nas provas 57 e 58 e na prova real: 1 servidor em `127.0.0.1`, com chave falsa.

**Provas de tempo t20, t26 e t45 (versão 15).** O limite era 1 ms ou 20% em leitura de 4 a 11 ms, e a oscilação da máquina passava dele. Agora cada prova faz de 7 a 8 rodadas de pares alternados e usa a mediana das razões. Cada prova também planta uma piora de 35% e falha se não a acusar. Medido em 6 execuções: a piora plantada apareceu entre 32% e 41%, e a função contra ela mesma ficou entre -2% e 5%. O Hoje da Liderança tem teto próprio de 40%, porque custa de 22% a 29% a mais desde a versão 7.

**Provas de tempo t42 e t48 (versão 19).** A causa da oscilação estava na prova. Ela media cada lado num bloco, com a troca das funções no meio. A carga da máquina que mudava entre os 2 blocos virava diferença. Agora são 2 bancos com os mesmos dados, o velho e o novo, em pares de chamadas alternados, com a mediana das razões e a piora plantada de 35%. Os limites são os mesmos: 20% e 1 ms.

As provas 16 e 19 comparam o md5 das funções com o de produção. Elas pedem os arquivos com fim de linha LF, como manda o `.gitattributes`. Cópia antiga com CRLF falha nas duas: apague os arquivos e rode `git checkout -- .`.

O PGlite simula o mínimo do Supabase: schema `extensions`, papéis `anon`, `authenticated` e `service_role`, `auth.users` e `auth.uid()` (as 13 primeiras migrações citam `auth.users`, como em produção), cabeçalhos em `request.headers` e `vault.decrypted_secrets` com uma chave de teste. A sessão de teste é gravada direto em `multiplica.sessao`, só pelo hash, e o token vai no cabeçalho `x-multiplica-sessao`.

Parte das instâncias do PGlite 0.6.1 nasce com o `digest` do pgcrypto quebrado (`Cannot use "sha256": Cipher cannot be initialized`). `novoBanco` confere o `digest` na criação, avisa no log e troca a instância. A causa dentro do PGlite não foi achada.

Medição local (PGlite, 06/12/2026): `conta_atual()` custa 0,153 ms por chamada com 50.004 sessões, pelo índice `sessao_pkey`; `entrar` com a senha certa custa 101,5 ms (mediana de 7), quase todo no bcrypt.

### 11.1 Tempo com 5.000 e 100.000 pessoas (versão 7)

Milissegundos, mediana de 3 chamadas depois de aquecer, no PGlite 0.3 (Postgres 17.5, a mesma versão principal da produção). A rede é fictícia: 6 níveis, entradas em 120 dias, 16 cidades. Serve para comparar antes e depois, não como tempo de produção.

| Função e filtro | Perfil | 5.000, antes | 5.000, depois | 100.000, antes | 100.000, depois |
|---|---|---:|---:|---:|---:|
| inicio | Acesso total | 544,0 | 48,4 | 9.548,4 | 881,4 |
| pessoas_listar | Acesso total | 102,1 | 17,2 | 1.842,7 | 54,7 |
| pessoas_listar texto | Acesso total | 473,9 | 17,5 | 8.865,2 | 62,0 |
| pessoas_listar liderancas | Acesso total | 93,7 | 28,5 | 1.237,1 | 411,0 |
| pessoas_listar celular | Acesso total | 431,0 | 7,3 | 9.667,7 | 15,6 |
| pessoas_listar link | Acesso total | 30,3 | 9,8 | 439,1 | 18,5 |
| pessoas_listar liderancas_ativas | Acesso total | 82,7 | 47,4 | 1.441,2 | 631,7 |
| pessoas_listar, página alta | Acesso total | 75,9 | 14,1 | 2.000,5 | 448,1 |
| mapa_dados | Acesso total | 62,9 | 11,9 | 1.495,9 | 124,1 |
| mapa_dados liderancas | Acesso total | 76,5 | 12,2 | 1.128,0 | 287,6 |
| rede_abrir | Acesso total | 66,1 | 26,1 | 1.629,8 | 690,2 |
| rede_abrir de 1 pessoa | Acesso total | 41,7 | 10,5 | 775,6 | 45,7 |
| regiao_listar | Acesso total | 51,4 | 9,0 | 974,3 | 201,8 |
| meta_listar | Acesso total | 130,5 | 13,0 | 2.917,0 | 169,3 |
| link_listar | Acesso total | 431,4 | 34,5 | 5.666,3 | 291,6 |
| pessoa_abrir | Acesso total | 55,0 | 7,4 | 827,9 | 20,8 |
| historico_listar | Acesso total | 16,9 | 6,2 | 55,5 | 22,8 |
| planilha liderancas | Acesso total | 6.523,5 | 126,9 | não terminou | 4.177,0 |
| planilha historico | Acesso total | 2.195,6 | 145,9 | não medido | 758,8 |
| inicio | Liderança | 119,1 | 22,1 | 905,1 | 66,6 |
| pessoas_listar | Liderança | 35,8 | 16,2 | 242,3 | 35,0 |
| pessoas_listar texto | Liderança | 44,5 | 10,2 | 343,9 | 31,2 |
| pessoas_listar liderancas | Liderança | 44,9 | 16,1 | 712,4 | 891,0 |
| mapa_dados | Liderança | 31,6 | 8,7 | 356,3 | 14,3 |
| mapa_dados liderancas | Liderança | 49,9 | 12,9 | 532,6 | 265,2 |
| rede_abrir | Liderança | 25,7 | 15,9 | 169,9 | 46,4 |
| regiao_listar | Liderança | 26,4 | 9,4 | 256,5 | 17,2 |
| meta_listar | Liderança | 7,5 | 4,4 | 8,4 | 5,0 |
| link_listar | Liderança | 20,9 | 7,1 | 167,4 | 8,8 |
| inicio | Preso à região | 341,6 | 56,1 | 6.927,9 | 1.094,7 |
| pessoas_listar | Preso à região | 62,9 | 24,8 | 828,3 | 135,4 |
| pessoas_listar texto | Preso à região | 268,0 | 39,0 | 6.845,0 | 41,7 |
| pessoas_listar liderancas | Preso à região | 63,4 | 36,4 | 1.005,2 | 331,3 |
| mapa_dados | Preso à região | 67,6 | 21,6 | 1.448,5 | 137,4 |
| mapa_dados liderancas | Preso à região | 64,6 | 24,7 | 1.347,6 | 290,9 |
| rede_abrir | Preso à região | 31,2 | 43,9 | 1.204,3 | 410,0 |
| regiao_listar | Preso à região | 49,5 | 18,4 | 1.522,6 | 179,4 |
| meta_listar | Preso à região | 10,2 | 4,2 | 15,3 | 5,1 |
| link_listar | Preso à região | 7,8 | 3,2 | 79,6 | 4,8 |
| plataforma_resumo | Plataforma | 266,3 | 92,4 | 3.893,4 | 596,5 |
| planilha pessoas | Acesso total | 987,2 | 560,8 | não medido | não medido |

Duas linhas da tabela sobem por ruído das 3 repetições: `rede_abrir` do perfil regional com 5.000 pessoas e `pessoas_listar liderancas` da Liderança com 100.000. Em 25 pares alternados, deram de 26,9 para 27,3 ms e de 577,4 para 391,9 ms.

Planilhas com 100.000 pessoas no estado anterior: a de lideranças foi parada sem terminar e a do histórico não foi medida.

### 11.2 Tempo da versão 8 (Postgres 17 local)

Mediana em milissegundos, neste computador, com 30.000 pessoas fictícias. Antes = 41 migrações; depois = 50. Perfil: Acesso total, salvo indicação.

| Função | Antes | Depois |
|---|---:|---:|
| `meus_acessos` | 3,6 | 3,7 |
| `inicio` | 148,6 | 149,4 |
| `inicio` da Liderança | 18,7 | 18,7 |
| `pessoas_listar` | 20,4 | 19,6 |
| `pessoas_listar` com texto | 28,5 | 26,9 |
| `mapa_dados` | 36,2 | 36,9 |
| `rede_abrir` | 133,1 | 130,0 |
| `pessoa_abrir` | 27,6 | 28,0 |
| `liderancas_listar` | 187,6 | 185,6 |
| `link_listar` | 2,9 | 3,0 |
| `regiao_listar` | 29,6 | 27,7 |
| `rede_abrir` das fontes iniciais | 131,1 | 130,0 |
| `historico_listar` | 0,7 | 0,8 |
| `planilha` de pessoas, inteira | 2.166,4 | 1.496,8 |
| `planilha` de lideranças, inteira | 1.515,2 | 500,3 |

A chave da gravação custa cerca de 0,17 ms por chamada.

Com 100.000 pessoas, a `planilha` de pessoas inteira foi de 8.246,1 para 5.496,7 ms. Ela ainda passa do teto de 3 segundos do papel `anon`. Use `planilha_pagina`: 696,2 ms na 1ª página de pessoas e 1.506,2 ms na 1ª de lideranças.

### 11.3 Tempo da versão 9 (Postgres 17 local)

Mediana em milissegundos de 28 chamadas por lado, neste computador, com 30.000 pessoas fictícias. Antes = 50 migrações; depois = 55.

| Função e perfil | Pedidos abertos | Antes | Depois |
|---|---:|---:|---:|
| `inicio`, Acesso total | 0 | 139,7 | 140,9 |
| `inicio`, Liderança | 0 | 21,5 | 21,9 |
| `inicio`, preso à região, com Equipe | 0 | 108,2 | 107,6 |
| `inicio`, Acesso total | 40 | 153,9 | 174,6 |
| `inicio`, Liderança | 40 | 23,1 | 22,6 |
| `inicio`, preso à região, com Equipe | 40 | 150,6 | 120,9 |
| `meus_acessos`, Acesso total | 0 | 2,7 | 3,0 |
| `meus_acessos`, Acesso total | 40 | 3,2 | 2,8 |

Com 40 pedidos, a diferença muda de sinal entre os perfis (+20,7 ms e -29,7 ms): é ruído da máquina. A consulta nova, medida sozinha, custa de 1,14 a 2,20 ms.

### 11.4 Tempo da versão 10 (Postgres 17 local)

Mediana em milissegundos de 480 chamadas por lado, em ordem alternada, com 30.000 pessoas fictícias. Antes = 55 migrações; depois = 59. É a 3ª de 3 medições; as outras 2 estão na mesma faixa, de 0,8 a 1,5 ms.

| Função | Antes | Depois |
|---|---:|---:|
| `perfil_criar` | 1,034 | 0,981 |
| `perfil_mudar` | 1,070 | 1,150 |
| `regiao_criar` | 0,771 | 0,779 |
| `regiao_mudar` | 0,836 | 0,784 |
| `gasto_incluir` | 0,832 | 0,837 |
| `pagamento_incluir` | 0,913 | 0,933 |
| `link_criar` | 1,104 | 1,107 |
| `organizacao_ajustar` | 0,912 | 1,050 |

A maior diferença é de 0,138 ms.

### 11.5 Tempo da versão 11 (Postgres 17 local)

Mediana em milissegundos de 36 chamadas por lado, em sessões alternadas, em 2 bancos com os mesmos dados. São 30.000 pessoas fictícias na candidatura, e 21.318 pessoas autorizaram mensagens.

| Função | 59 migrações | 63 migrações |
|---|---:|---:|
| inicio | 109,18 | 121,53 |
| meta_listar | 22,97 | 26,38 |
| pessoas_listar | 9,57 | 10,10 |
| pessoas_listar, autorizou | 51,65 | 41,69 |
| pessoas_listar, sem contato | 30,70 | 30,40 |
| liderancas_listar | 148,07 | 149,53 |
| mapa_dados | 24,07 | 22,85 |
| rede_abrir | 120,02 | 124,86 |
| pessoa_abrir | 10,24 | 10,13 |
| pessoa_acao, 50 pessoas | 5,43 | 5,26 |
| planilha_pagina, 10.000 | 446,77 | 458,86 |
| listas_cadastro | 1,24 | 1,17 |
| gasto_listar | 2,35 | 2,51 |
| gasto_incluir + gasto_mudar | 2,03 | 2,04 |
| cenario_gravar | 1,19 | 1,26 |

`inicio` do Acesso total sobe porque passa a contar também quem autorizou. A diferença fica dentro do critério das provas de tempo, de até 20%. Para pagar parte dela, a leitura de quem está acima de uma entrada recente abre menos linhas. Para quem vê parte da rede, 1 leitura só serve ao gráfico por dia e a quem entrou por último.

### 11.6 Tempo da versão 12 (Postgres 17 local)

31.500 pessoas fictícias, 2 bancos com os mesmos dados, um com 63 e outro com 64 migrações. Mediana de 36 chamadas de cada lado, em sessões alternadas.

| Perfil | Função | 63 migrações, ms | 64 migrações, ms |
|---|---|---:|---:|
| Acesso total | `inicio` | 114,92 | 118,90 |
| Acesso total | `pessoas_listar` | 9,96 | 10,47 |
| Acesso total | `liderancas_listar` | 142,27 | 146,59 |
| Acesso total | `rede_abrir`, raiz | 99,87 | 100,13 |
| Acesso total | `rede_abrir`, pessoa no fundo da rede | 5,79 | 6,23 |
| Acesso total | `pessoa_abrir`, pessoa no fundo da rede | 9,45 | 10,14 |
| Acesso total | `pessoa_acao`, 1 contato | 2,04 | 2,10 |
| Acesso total | `planilha_pagina` | 457,71 | 466,13 |
| Acesso total | `equipe_listar` | 1,58 | 1,76 |
| Liderança | `inicio` | 25,09 | 25,06 |
| Liderança | `pessoas_listar` | 9,48 | 9,36 |
| Liderança | `liderancas_listar` | 52,09 | 54,53 |
| Liderança | `rede_abrir`, raiz | 13,66 | 13,70 |
| Liderança | `rede_abrir`, pessoa no fundo da rede | 5,04 | 5,38 |
| Liderança | `pessoa_abrir`, pessoa no fundo da rede | 10,00 | 10,46 |
| Preso à região | `inicio` | 100,75 | 96,50 |
| Preso à região | `pessoas_listar` | 19,26 | 20,55 |
| Preso à região | `liderancas_listar` | 80,63 | 81,77 |
| Preso à região | `rede_abrir`, raiz | 32,26 | 32,58 |
| Preso à região | `rede_abrir`, pessoa no fundo da rede | 5,69 | 6,16 |
| Preso à região | `pessoa_abrir`, pessoa no fundo da rede | 9,86 | 10,29 |
| Preso à região | `planilha_pagina` | 124,47 | 105,83 |
| Preso à região | `equipe_listar` | 2,85 | 3,19 |

A medida foi feita 2 vezes, e a tabela traz a 2ª. Subiram nas 2 vezes, no perfil preso à região: `pessoa_abrir` (1,02 e 0,43 ms), `pessoas_listar` (0,14 e 1,29 ms), `rede_abrir` no fundo da rede (0,42 e 0,47 ms) e `equipe_listar` (0,18 e 0,34 ms). É o custo de conferir a área. No Acesso total, `equipe_listar` subiu 0,07 e 0,18 ms. A planilha do perfil preso à região ficou 23 e 19 ms mais rápida. Nas outras leituras, o tempo caiu nas 2 vezes ou subiu em 1 e caiu na outra.

### 11.7 Tempo da versão 13 (Postgres 17 local)

31.500 pessoas fictícias e 6.000 ações de cada perfil, 2 bancos com os mesmos dados, um com 64 e outro com 65 migrações. Mediana de 24 chamadas de cada lado, em sessões alternadas.

| Perfil | Função | 64 migrações, ms | 65 migrações, ms |
|---|---|---:|---:|
| Acesso total | `historico_listar` | 15,19 | 12,64 |
| Acesso total | `planilha` do Histórico, 6.000 linhas ou mais | 513,56 | 390,08 |
| Acesso total | `planilhas_contar` | 48,23 | 49,41 |
| Acesso total | `gestao_resumo` | 8,56 | 9,10 |
| Preso à região | `historico_listar` | 13,12 | 13,67 |
| Preso à região | `planilha` do Histórico, 6.000 linhas | 190,93 | 293,23 |
| Preso à região | `planilhas_contar` | 60,73 | 59,81 |
| Preso à região | `gestao_resumo` | 7,14 | 8,09 |
| Só a própria rede | `historico_listar` | 13,88 | 13,75 |
| Só a própria rede | `planilha` do Histórico, 6.000 linhas | 194,55 | 306,89 |
| Só a própria rede | `planilhas_contar` | 56,92 | 60,52 |
| Só a própria rede | `gestao_resumo` | 6,33 | 6,07 |

A planilha do Histórico do perfil restrito leva de 102 a 112 ms a mais em 6.000 linhas, cerca de 0,02 ms por linha. É o custo de procurar pessoa de fora em cada linha. Ela segue mais rápida que a do Acesso total, que tem mais linhas. A prova 48 dá a esse perfil um limite próprio: até 10 ms a mais na página, e a planilha até o tempo da mesma planilha no Acesso total. A migração não toca `planilhas_contar` nem `gestao_resumo`: a diferença nelas é oscilação da medida.

### 11.8 Tempo da versão 14 (Postgres 17 local)

31.500 pessoas fictícias, 2 bancos com os mesmos dados, um com 65 e outro com 66 migrações. Mediana de 36 chamadas de cada lado, em sessões alternadas.

| Perfil | Função | 65 migrações, ms | 66 migrações, ms |
|---|---|---:|---:|
| Acesso total | `rede_abrir`, raiz | 111,25 | 108,46 |
| Acesso total | `rede_abrir`, 1 ramo | 95,45 | 93,55 |
| Acesso total | `rede_de_fora`, raiz | não existe | 61,82 |
| Preso à região | `rede_abrir`, raiz | 31,51 | 31,31 |
| Preso à região | `rede_abrir`, 1 ramo | 12,64 | 12,65 |
| Preso à região | `rede_de_fora`, raiz | não existe | 54,90 |
| Preso à região | `rede_de_fora`, 1 ramo | não existe | 21,66 |
| Só a própria rede | `rede_abrir`, raiz | 12,04 | 12,68 |
| Só a própria rede | `rede_de_fora`, raiz | não existe | 6,62 |

A migração não toca `rede_abrir`: a diferença é oscilação da medida. A tela chama `rede_de_fora` só no ramo com `fora` maior que 0. Aí ela espera 1 chamada a mais.

### 11.9 Tempo da versão 15 (Postgres 17 local)

31.500 pessoas fictícias, 2 bancos com os mesmos dados, um com 66 e outro com 73 migrações. Mediana de 36 chamadas de cada lado, em sessões alternadas.

| Perfil | Função | 66 migrações, ms | 73 migrações, ms |
|---|---|---:|---:|
| Acesso total | `inicio` | 117,22 | 114,12 |
| Acesso total | `pessoas_listar` | 10,74 | 10,72 |
| Acesso total | `link_listar` | 41,83 | 43,22 |
| Acesso total | `link_dias`, 30 dias | 28,19 | 29,71 |
| Acesso total | `planilha` de pessoas, inteira | 1.033,26 | 1.050,79 |
| Acesso total | `planilha_pagina`, 1ª página | 421,29 | 440,34 |
| Acesso total | `gestao_resumo` | 4,26 | 4,14 |
| Acesso total | `historico_listar` | 2,69 | 3,28 |
| Acesso total | `pessoa_acao`, contato | 1,69 | 1,84 |
| Acesso total | `convite_abrir` | 1,99 | 2,17 |
| Acesso total | `convite_cadastrar` | 5,91 | 5,91 |
| Preso à região | `inicio` | 99,91 | 97,54 |
| Preso à região | `gestao_resumo` | 3,88 | 4,10 |
| Preso à região | `historico_listar` | 2,41 | 2,65 |
| Só a própria rede | `inicio` | 88,24 | 87,55 |
| Só a própria rede | `gestao_resumo` | 2,49 | 2,68 |

Nas leituras de até 5 ms, a maior diferença é de 0,59 ms, em `historico_listar`. A planilha de pessoas leva 1,7% a mais inteira e 4,5% a mais por página, com a coluna nova.

## 12. Códigos de erro

### 12.0n Novo na versão 22

| Código | Onde | Quando |
|---|---|---|
| `filtro_invalido` | `plataforma_emails` | filtro fora de `tipo`, `situacao` e `email` |
| `cenario_invalido` | `cenario_calcular`, `cenario_gravar` | votos de candidato que não são número inteiro, são mais de 200 ou somam mais que os votos da lista |

### 12.0m Novo na versão 21

| Código | Onde | Quando |
|---|---|---|
| `ano_invalido` | `organizacao_candidatura_criar` | o mesmo erro e a mesma mensagem da mudança. Antes, a criação aceitava de 2024 a 2100 |

### 12.0l Novo na versão 20

| Código | Onde | Quando |
|---|---|---|
| `ano_invalido` | `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` | ano fora da faixa, vazio ou com letra: "O ano da eleição vai de 2026 a 2034." Os 2 anos saem do dia da chamada |

### 12.0k Novo na versão 19

| Código | Onde | Quando |
|---|---|---|
| `slug_ja_usado` | `link_final_mudar` | o final é ou já foi de outro convite: "Este final do link já é ou já foi de outro convite. Escolha outro." |

### 12.0j Mudado na versão 17

| Código | Onde | Quando |
|---|---|---|
| `perfil_repetido` (amplia) | `perfil_criar`, `perfil_mudar` | nome igual a outro sem contar maiúscula, acento e espaço a mais |

### 12.0i Novos na versão 16

| Código | Onde | Quando |
|---|---|---|
| `codigo_invalido` | `senha_codigo_usar` | código errado, vencido, já usado, sem tentativas ou de e-mail sem conta: a mesma resposta |
| `email_nao_configurado` | `senha_codigo_pedir` | falta a chave no Vault ou o `pg_net` |
| `email_so_inclusao` | `email_envio` | tentativa de mudar ou apagar o registro |

`slug_em_uso` e `slug_reservado` mudam de texto: "Este final do link já está em uso. Escolha outro." e "Este final do link é reservado. Escolha outro."

### 12.0h Novos na versão 15

| Código | Onde | Quando |
|---|---|---|
| `idade_nao_declarada` | `convite_cadastrar` | campo `nascimento` ligado e `tem_16_anos` diferente de `true` |
| `perfil_financeiro_restrito` | `perfil_criar`, `perfil_mudar` | permissão financeira com "só a própria rede" ou com região. Só o Acesso total recebe este texto |
| `perfil_acima_do_seu` (amplia) | as mesmas | quem não é Acesso total pede a permissão financeira. O texto não diz qual permissão faltou |
| `perfil_telas_invalidas` (amplia) | as mesmas | quem não é Acesso total pede o destino `gastos`: a mesma resposta de tela que não existe |
| `planilha_invalida` (amplia) | `planilha` | planilha `gastos` sem a permissão financeira |
| `uf_invalida` | `populacao_listar` | estado fora da lista |
| `filtro_invalido` (amplia) | toda função com filtro de pessoas | valor desconhecido em `segmento` |
| `campos_invalidos` (amplia) | `campanha_ajustar` e a criação da candidatura | campo `titulo` |

### 12.0g Novos na versão 11

| Código | Onde | Quando |
|---|---|---|
| `mensagem_sem_autorizacao` | `pessoa_acao` (`registrar_contato`) | contato do tipo mensagem com quem não autorizou. O texto diz quantas pessoas |
| `filtro_invalido` (amplia) | toda função com filtro de pessoas | valor desconhecido em `consentimento` |
| `gasto_ja_aprovado` (muda) | `gasto_mudar` | gasto aprovado e mudança em valor ou tipo. A marca da prestação de contas muda |
| `dados_invalidos` (amplia) | `gasto_mudar` | `lancado_spce` que não é verdadeiro nem falso |
| `cenario_invalido` (amplia) | `cenario_gravar` | `parametros.fonte` fora de 1 a 160 caracteres |

### 12.0f Novos na versão 10

| Código | Onde | Quando |
|---|---|---|
| `perfil_nome_invalido` | `perfil_criar`, `perfil_mudar` | nome fora de 3 a 40 caracteres |
| `perfil_telas_invalidas` | as mesmas | tela que não está na lista |
| `perfil_so_da_candidatura` | as mesmas | perfil da organização preso à própria rede ou a uma região |
| `regiao_nome_invalido` | `regiao_criar`, `regiao_mudar` | nome fora de 2 a 60 caracteres |
| `regiao_cor_invalida` | as mesmas | cor fora do formato `#rrggbb` |
| `regiao_nivel_invalido` | `regiao_criar` | nível fora de 1 a 3, ou sem combinar com a região de cima |
| `valor_invalido` (amplia) | `gasto_incluir`, `pagamento_incluir` | valor combinado vazio ou negativo; pagamento vazio, 0 ou negativo |
| `arquivo_invalido` | as mesmas e `organizacao_ajustar` | endereço de arquivo com mais de 300 caracteres |
| `rotulo_invalido` | `link_criar` | nome do convite fora de 2 a 60 caracteres |
| `tipo_de_link_invalido` | `link_criar` | tipo vazio |
| `perfil_obrigatorio` | `link_criar` | link de equipe sem perfil |
| `slug_em_uso` (amplia) | `link_criar` | 2 pedidos do mesmo endereço ao mesmo tempo |
| `marca_nome_invalido`, `responsavel_vazio` | `organizacao_ajustar` | nome da marca fora de 2 a 80 caracteres; responsável à mostra sem nome |
| `dados_invalidos` | as 8 funções da seção 8.17 | campo fora do formato, sem regra própria na lista |

### 12.0e Novo na versão 9

| Código | Onde | Quando |
|---|---|---|
| `perfil_repetido` | `perfil_criar`, `perfil_mudar` | já existe um perfil com esse nome na candidatura ou na organização. Mostre a mensagem no campo do nome |

### 12.0d Novos na versão 8

| Código | Onde | Quando |
|---|---|---|
| `gravacao_repetida` | toda função com login; `convite_cadastrar`, `titular_pedir` | a mesma chave já gravou em 24 horas |
| `chave_invalida` | as mesmas | o cabeçalho `x-multiplica-chave` não é um UUID |
| `sem_permissao` (amplia) | funções da seção 8.13 | o perfil não tem o destino |
| `tente_de_novo` | `convite_cadastrar` | 2 cadastros com o mesmo dado ao mesmo tempo; nada foi gravado |
| `pagina_invalida` | `planilha_pagina` | `p_depois` não veio de `proxima` |
| `pedido_nao_existe`, `pedido_ja_decidido` | `equipe_pedido_aprovar`, `equipe_pedido_recusar` | o pedido não existe na candidatura ou já foi decidido |
| `pessoa_fora_da_rede`, `email_obrigatorio`, `perfil_acima_do_seu`, `ja_na_equipe` | `equipe_pedido_aprovar` | a pessoa saiu da rede; falta e-mail; perfil acima do teto; a conta já está na equipe |

### 12.0c Novos na versão 7

| Código | Onde | Quando |
|---|---|---|
| `perfil_acima_do_seu` | `equipe_incluir`, `equipe_mudar`, `equipe_senha_nova`, `perfil_criar`, `perfil_mudar`, `link_criar` | quem não é Acesso total dá ou mexe em perfil que abre mais do que o seu |
| `sem_permissao` (amplia) | `pessoas_listar`, `liderancas_listar`, `mapa_dados`, `rede_abrir`, `planilha` | `texto` ou `link` de alguém no filtro, sem "ver dados pessoais" |
| `filtro_invalido` (amplia) | as mesmas; `historico_listar` | `chaves` fora do formato; data inválida no Histórico |
| `rotulo_invalido`, `validade_invalida`, `campo_nao_editavel`, `dados_invalidos`, `tipo_de_link_invalido` | `link_mudar` | nome fora de 2 a 60 caracteres; prazo no passado; campo fora da lista; nada a mudar ou valor inválido; link pessoal ou de candidatura |
| `periodo_invalido` | `link_dias` | início depois do fim ou mais de 366 dias |
| `link_vencido`, `link_inativo` | `organizacao_campanha_incluir` | convite vencido; organização desativada |
| `planilha_invalida`, `alvo_nao_existe` | `plataforma_planilha` | tipo fora da lista; `acessos` sem alvo |

### 12.0b Novos na versão 5

| Código | Onde | Quando |
|---|---|---|
| `nome_exibicao_invalido` | `conta_nome_mudar`, `convite_cadastrar`, `pessoa_acao` (`nome_exibicao`), gatilhos de `conta` e `pessoa` | nome de exibição fora da regra da seção 8.7; em `pessoa_acao`, falta a chave `nome_exibicao` |
| `partido_exibe_marca` (mudou) | `organizacao_ajustar` | Partido com exibição diferente de `marca` e `nada` |
| `campo_nao_editavel` (amplia) | `organizacao_candidatura_ajustar` | chave fora de `partido_sigla`, `cargo`, `ufs`, `municipio`, `numero` e `eleicao_ano` (versão 20); na Frente, `partido_sigla` e `numero` |
| `partido_diferente` | `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` | candidatura de Partido com outro partido |
| `partido_invalido`, `dados_invalidos`, `campanha_sem_municipio` e as outras da criação | `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` | as mesmas validações da criação da candidatura |
| `fora_do_escopo`, `sem_permissao` | `organizacao_candidatura_ajustar` | candidatura de outra organização; perfil sem Acesso total ou sem edição |
| `partido_com_nada` | volta da migração 27 (`202612061801`) | algum Partido está com `nada` |

### 12.0a Códigos de erro novos na versão 4

| Código | Onde | Quando |
|---|---|---|
| `filtro_invalido` (amplia) | `pessoas_listar`, `planilha` | `entrada_de` ou `entrada_ate` fora de AAAA-MM-DD; `sub_rede_de` que não é id |
| `link_vencido`, `link_de_pessoa_removida` | `link_reativar` | o link passou da validade; a dona do link saiu da rede |
| `alvo_invalido`, `meta_invalida`, `meta_nao_existe` | `meta_gravar`, `meta_tirar` | alvo fora da lista ou de outra campanha; pessoas ou data fora da regra; meta que não existe na campanha |
| `campo_nao_editavel` | `campanha_ajustar`, `gasto_mudar` | partido, cargo, UF, número, município ou outra chave fora da lista; no gasto, chave diferente de `valor_combinado` e `tipo_gasto` |
| `campos_invalidos`, `texto_invalido`, `texto_longo`, `situacao_invalida` | `campanha_ajustar` | campo opcional fora da lista; texto com `<`, `>` ou controle; mais de 140 caracteres; situação diferente de `ativa` e `suspensa` |
| `aliado_nao_existe`, `municipio_fora_da_campanha` | `aliado_gravar`, `aliado_tirar` | aliado que não existe na campanha; município fora das UFs da candidatura |
| `cenario_nao_existe`, `cenario_invalido` | `cenario_*` | cenário que não existe na campanha; entrada fora da regra da conta |
| `gasto_ja_aprovado`, `combinado_abaixo_do_pago`, `valor_invalido`, `tipo_gasto_invalido` | `gasto_mudar` | gasto aprovado; combinado menor que o pago; valor negativo ou inválido; tipo fora da lista |
| `planilha_invalida` | `planilha` | tipo de planilha fora da lista do contexto |

### 12.0 Códigos de erro novos na versão 3

| Código | Onde | Quando |
|---|---|---|
| `entrada_recusada` | `entrar` | e-mail inexistente, senha errada, conta inativa ou bloqueada: a mesma resposta |
| `muitas_tentativas` | `entrar` | mais de 30 entradas da mesma origem em 10 minutos |
| `sessao_invalida` | toda função com login | sem cabeçalho, token desconhecido, sessão vencida ou encerrada, conta inativa |
| `trocar_senha` | toda função com login, salvo `conta_minha` e `senha_trocar` | a conta está com a senha inicial |
| `senha_curta`, `senha_longa`, `senha_sem_letra`, `senha_sem_numero`, `senha_igual_email` | `senha_trocar` | a senha nova fora da regra (seção 8.2) |
| `senha_atual_errada`, `senha_repetida` | `senha_trocar` | a senha atual não confere; a nova é igual à atual |
| `email_obrigatorio` | criação de conta | e-mail vazio |
| `ja_na_equipe` | `equipe_incluir`, `plataforma_acesso_incluir` | a conta já tem acesso ali |
| `nao_pode_a_si`, `conta_em_outro_lugar`, `fora_do_escopo` | `equipe_senha_nova` | a própria conta; conta com acesso em outro lugar ou da plataforma; acesso de outra equipe |
| `slug_em_uso`, `dados_invalidos`, `partido_invalido`, `tipo_invalido` | criação de candidatura e de organização | endereço repetido; dado fora da regra; partido fora da lista; tipo fora de Partido e Frente |
| `plataforma_ja_iniciada` | `plataforma_iniciar` | já existe administrador |
| `ultimo_administrador`, `nao_e_administrador`, `ja_administrador` | `plataforma_admin_*` | sobraria 0 administrador; a conta não é ou já é administradora |
| `perfil_de_outro_lugar`, `alvo_nao_existe`, `acesso_nao_existe`, `conta_nao_existe`, `organizacao_nao_existe`, `campanha_nao_existe` | funções `plataforma_*` | o alvo não existe ou o perfil não é do alvo |
| `filtro_invalido` | `plataforma_historico` | id ou data inválida no filtro |
| `palavras_ausentes` | `senha_inicial` | `palavra_senha` com menos de 1.024 palavras |
| `tipo_indisponivel` | `titular_pedir` | o tipo `revogar_organizacao` |
| `membro_nao_vazio` | migração 14 e volta dela | `membro` tem linha |
| `perfil_de_organizacao` | volta da migração 14 | há perfil personalizado de organização |

### 12.1 Correção da migração 19

`no_escopo` devolvia nulo quando o acesso não tinha pessoa ligada (`pessoa_id` nulo) e a pessoa pedida estava fora da área. `exigir_escopo` deixava passar, e o acesso abria a ficha de pessoa de outra campanha pelo id. A falha veio da migração 11 e está em produção. A migração 19 (`202612061605_escopo_sem_pessoa.sql`) corrige; a prova 13 mostra o antes e o depois.

### 12.2 Códigos de erro novos na versão 2

| Código | Onde | Quando |
|---|---|---|
| `celular_ja_na_rede` (mudou) | `convite_cadastrar` | o celular já está na campanha. O `link` só volta quando o primeiro nome também bate |
| `celular_tamanho_pais` (mudou) | celular de outro país | número nacional com menos de 4 dígitos, ou DDI mais número com mais de 15 |
| `celular_ddi_diferente` | celular de outro país | o número começa com + ou 00 e o código não é o do país escolhido |
| `celular_so_digitos` | celular de outro país | o número tem letra ou sinal fora de espaço, parêntese, ponto, hífen, barra e + |
| `tipo_invalido` | `titular_pedir` | tipo fora de `excluir`, `parar_mensagens` e `revogar_organizacao` |
| `pedido_nao_existe` | `titular_atender` | o pedido não existe na campanha do acesso |
| `pedido_ja_atendido` | `titular_atender` | o pedido já tem `atendido_em` |
| `pedido_so_inclusao` | tabela `pedido_titular` | alteração fora do registro do atendimento, exclusão ou truncate |
| `chave_de_outra_lista` | `pessoas_listar`, `mapa_dados`, `planilha` | a chave do número abre outra lista (`pedidos_abertos`) |

## 13. O que a web muda

### 13.0n Versão 23

Ordem: aplique as migrações 89 e 90 e depois publique a web desta versão. A web anterior atende o banco novo. Para voltar: primeiro a web, depois o banco.

| Tela | Com 88 migrações | Com 90 |
|---|---|---|
| Gastos | não aparece para ninguém | aparece para quem tem a permissão |
| Esqueci a senha | nada muda na tela | nada muda na tela |

### 13.0m Versão 22

Ordem: aplique as migrações 86 a 88 e depois publique a web desta versão. A web anterior atende o banco novo.

| Tela | Com 85 migrações | Com 88 |
|---|---|---|
| Cenários | as cadeiras por lista, sem a fase | as cadeiras pela resolução do TSE, com a fase e a média de cada uma |
| Esqueci a senha | nada muda na tela | nada muda na tela |
| Gestão da plataforma | sem o cartão "E-mails enviados" | o cartão abre a janela |

### 13.0l Versão 21

Ordem: aplique a migração 85 e depois publique a web desta versão. A web anterior atende o banco novo.

| Tela | Com 84 migrações | Com 85 |
|---|---|---|
| Nova candidatura | aceita o ano de 2024 a 2100 | aceita do ano de hoje a 8 anos à frente |
| Mudar dados | o banco confere a faixa depois do envio | a tela confere a faixa antes do envio, e o banco confere de novo |

### 13.0k Versão 20

Ordem: aplique a migração 84 e depois publique a web desta versão. A web anterior atende o banco novo.

| Tela | Com 83 migrações | Com 84 |
|---|---|---|
| Mudar dados, na organização e na plataforma | o campo do ano aparece com a sugestão do cargo, e o banco recusa a troca com `campo_nao_editavel` | muda o ano, do ano de hoje a 8 anos à frente |

### 13.0j Versão 19

Ordem: aplique as migrações 80 a 83 e depois publique a web desta versão. A web anterior atende o banco novo.

| Tela | Com 79 migrações | Com 83 |
|---|---|---|
| Nova candidatura | o campo do ano não aparece | mostra o ano da próxima eleição do cargo e deixa trocar |
| Ajustes e Convites da organização | "Mudar o final do link" diz que a parte ainda não está ligada | muda o final. O antigo continua a abrir |
| Incluir acesso para quem já tem login | a janela não fala de e-mail | a janela diz se o aviso saiu |

### 13.0i Versão 18

A ordem entre a web e a migração 79 é livre. Sem ela, "Incluir acesso" da plataforma mostra só os perfis em uso e diz isso na janela.

### 13.0h Versão 17

A ordem entre a web e a migração 78 é livre. A web mostra o erro no campo do nome com o mesmo código de antes.

### 13.0g Versão 16

Ordem: publique a web desta versão e, logo depois, aplique as migrações 74 a 77, juntas. Se o banco for antes, o e-mail de aviso manda usar "Esqueci a senha", e a web anterior ainda não tem o código.

| Tela | Com 73 migrações | Com 77 |
|---|---|---|
| Entrar, "Esqueci a senha" | pede o e-mail e diz "Peça uma senha nova a quem administra a sua equipe." | pede o e-mail, manda o código e grava a senha |
| Janela da senha inicial | como antes | 1 linha a mais: o aviso por e-mail saiu ou não |
| Criar com final do link repetido | "Este endereço já está em uso" | "Este final do link já está em uso" |

### 13.0f Versão 15

Ordem: publique a web desta versão e depois aplique as migrações 67 a 73, juntas. Se o banco for antes, a web anterior não manda `tem_16_anos`, e o convite com o campo `nascimento` ligado para em `idade_nao_declarada`.

| Tela | Com 66 migrações | Com 73 |
|---|---|---|
| Convite | pede só o CEP e a declaração de 16 anos. O nome completo e o ano da eleição não aparecem | mostra o nome completo em "quem guarda o seu cadastro" e o ano da eleição |
| Ficha, "Pediu para sair" | o banco grava o contato e não retira a autorização | retira na mesma gravação. A ficha relê e tira os botões de mensagem |
| Gastos | quem não tem a permissão não vê a seção, mas a resposta do banco ainda traz `financeiro` = falso | a resposta não traz nada |
| Equipe e perfis | a tela não oferece Gastos com área restrita | o banco também recusa |
| Mapa, por 1.000 habitantes | a medida não aparece: o banco não entrega a população | usa a estimativa de 2026, com a fonte e o ano na legenda |
| Rede, filtro Área de atuação | não aparece (`filtra_segmento` ausente) | aparece nas 3 visões |
| Planilhas de pessoas e lideranças | coluna Área de atuação vazia | coluna com a área |
| Convites | só o total de entradas | "pelo link" e "pelo QR", com a mesma soma |

### 13.0e Versão 14

Ordem: publique a web desta versão e depois aplique as migrações 51 a 66, juntas. Se o banco for antes, nada muda na tela: a web anterior não chama `rede_de_fora`.

| Tela | Com 50 a 65 migrações | Com 66 |
|---|---|---|
| Rede, Quem trouxe quem | a árvore diz quantas pessoas não aparecem e aponta a Lista | o grupo "Trazidas por pessoas de fora da sua área" abre como um ramo |
| Lista, ficha e planilhas | com 64 ou 65, "Pessoa de fora da sua área" em Quem trouxe. Antes da 64, o banco ainda manda o nome | "Pessoa de fora da sua área" |

### 13.0d Versão 13

Ordem: publique a web desta versão e depois aplique as migrações 51 a 65, juntas. Se o banco for antes, a web anterior mostra a linha sem dizer que há pessoa fora da área.

| Tela | Com 50 a 64 migrações | Com 65 |
|---|---|---|
| Histórico, perfil restrito | a linha não diz que cita pessoa de fora, e a resposta traz o identificador dela | a frase termina com "pessoa fora da sua área", e a resposta não traz o identificador |
| Outras telas | igual | igual |

### 13.0c Versão 12

Ordem: publique a web desta versão e depois aplique as migrações 51 a 64, juntas. A tela não muda com a 64: ela já não mostrava o que vinha de fora para a Liderança. Para o perfil preso à região, a coluna "Quem trouxe" fica vazia quando quem trouxe está fora da região.

### 13.0b Versão 11

Ordem: publique a web desta versão e depois aplique as migrações 51 a 63, juntas. Se o banco for antes, a web anterior mostra em "Fazer agora" o número de quem autorizou, e a lista abre com todos: os 2 não batem.

| Tela | Com 50 ou 59 migrações | Com 63 |
|---|---|---|
| Hoje, Fazer agora | a tela conta de novo, com o filtro `consentimento`, e escreve o texto | usa o texto, o número e o `filtro` do banco |
| Hoje e Metas | a meta fica sem o ritmo até o prazo | mostra quantas pessoas por dia precisam entrar e quantas entram |
| Ficha | confere pelas autorizações da ficha | igual, pelo campo `mensagens` |
| Rede, Lista | sem o aviso na linha. Mais filtros traz só "Autorizou" | aviso "Não autorizou mensagens" na linha e as 2 opções no filtro |
| Contato em volume | a tela não sabe quem autorizou, e o banco aceita | a tela tira "Mensagem", e o banco recusa |
| Planilha de pessoas | coluna com "Não informado" | "Sim" ou "Não" |
| Gastos | a janela mostra a marca, sem o botão | mostra a marca e muda (`muda_spce` em `gasto_listar`) |
| Cenários | a fonte já é gravada, sem conferir o tamanho no banco | o banco confere o tamanho |

### 13.0a Versão 10

Ordem: publique a web desta versão e depois aplique as migrações 51 a 59, juntas. A web nova atende o banco com 50, com 55 e com 59. A web anterior também funciona com o banco novo: ela mostra a mensagem do banco, sem pôr o erro no campo.

| Tela | Com 55 migrações | Com 59 |
|---|---|---|
| Perfis | a tela já recusa nome fora de 3 a 40; o banco devolveria o erro cru | o banco devolve `perfil_nome_invalido`, mostrado no campo do nome |
| Regiões | a tela já recusa nome fora de 2 a 60 | `regiao_nome_invalido` e `regiao_pai_invalida` no campo certo |
| Mapa | a malha já traz a população de 2025 nos 3 municípios de MT, com a base escrita | igual; a ordem da busca de município usa os mesmos valores |

### 13.0 Versão 9

Ordem: publique a web desta versão e depois aplique as migrações. A web nova atende o banco com 50 e com 55. A web anterior, com o banco novo, mostra a tarefa dos pedidos com um botão de lista de pessoas que não serve a ela.

| Tela | Com 50 migrações | Com 55 |
|---|---|---|
| Hoje | "Fazer agora" sem os pedidos de acesso | tarefa `pedidos_acesso`, com botão que abre a janela de aprovar, em Equipe |
| Todas | `permissoes.js` deduz `financeiro` do destino Gastos; não sabe se o perfil é preso | `financeiro`, `so_propria_rede` e `preso_a_regiao` vêm de `meus_acessos` |
| Equipe, perfil novo | mensagem geral de erro | `perfil_repetido` no campo do nome |
| Convites e Ajustes | a web recusa 8 palavras que o banco aceita | a mesma lista nos dois |
| Mapa | Boa Esperança do Norte sem forma e sem população | forma na malha e população de 2025, com a base escrita |

### 13.1 Versão 8

A web que está no ar funciona antes e depois da aplicação.

| Tela | Hoje | Nova |
|---|---|---|
| Toda gravação | sem proteção contra envio duplo | cabeçalho `x-multiplica-chave: <UUID>`, 1 por ação. Repetição automática usa a mesma chave; novo clique, com erro mostrado, também. Nova ação, chave nova |
| Toda gravação | | `gravacao_repetida` não é erro: a gravação já entrou. Feche o formulário e leia a lista de novo |
| Criar conta ou senha nova | | com `gravacao_repetida`, a senha da 1ª resposta se perdeu: ofereça "Gerar senha nova" |
| Convite | `email_ja_na_rede`, `cpf_ja_na_rede`, `rede_ja_na_rede` | não saem mais: tire os textos. Trate `tente_de_novo` e `gravacao_repetida` |
| Entrar | conta bloqueada por 15 minutos | com `espere_segundos`, mostre a espera. O texto da recusa segue igual |
| Todas | a permissão é deduzida do perfil | `dado_pessoal` e `editar` em `meus_acessos` |
| Liderança | recebe as metas | `meta_listar` dá `sem_permissao`: não chame |
| Gestão | várias chamadas | `gestao_resumo(acesso)`, 1 chamada |
| Planilhas | 1 planilha inteira por contagem | `planilhas_contar(acesso)`, 1 chamada |
| Planilha de pessoas e de lideranças | `planilha`, tudo de uma vez | `planilha_pagina` até `proxima` vir nulo. Some as linhas e compare com `total` |
| Números | rótulos copiados na tela | use `rotulo` de `metricas`: 4 mudaram (seção 9) |
| Link de equipe | cadastra só na rede | com `espera_aprovacao`, peça o e-mail e diga que a equipe confirma o acesso |
| Equipe | não havia | lista de pedidos: `equipe_pedido_listar`, `equipe_pedido_aprovar`, `equipe_pedido_recusar`. O número fica em `gestao_resumo.equipe.pedidos`. Botões só com `pode_decidir` |

Exemplos:

```
planilha_pagina('<acesso>', 'pessoas', '{"regiao": "<id>"}')
  {"qual": "pessoas", "linhas": [...], "por_pagina": 10000, "total": 23410, "proxima": "2026-11-02T13:05:10.120000Z|<id>"}
planilha_pagina('<acesso>', 'pessoas', '{"regiao": "<id>"}', '2026-11-02T13:05:10.120000Z|<id>')
  {"qual": "pessoas", "linhas": [...], "por_pagina": 10000, "proxima": "2026-10-11T09:41:00.000000Z|<id>"}

equipe_pedido_listar('<acesso>')
  {"total": 1, "linhas": [{"pedido": "<id>", "pessoa_id": "<id>", "nome": "Ana Prado", "perfil": "Liderança", "tem_email": true, "ja_estava": false, "pode_decidir": true, ...}]}
equipe_pedido_aprovar('<acesso>', '<pedido>', '{"email": "ana@example.com"}')
  {"pedido": "<id>", "situacao": "aprovado", "acesso": "<id>", "conta": "<id>", "conta_nova": true, "senha_inicial": "<1 vez>"}
```

### 13.2 Versão 7

A web que está no ar funciona antes e depois da aplicação. As chamadas novas só valem depois que o cérebro aplicar as migrações.

| Tela | Hoje | Nova |
|---|---|---|
| Rede, Mapa com filtro | `mapa_dados(acesso, indicador)`, 1 grupo só | `mapa_dados(acesso, indicador, null, filtro)`, o filtro inteiro |
| Rede, Mapa de 1 pessoa | não havia | `mapa_dados(acesso, 'rede_total', null, {"sub_rede_de": id})` |
| Rede, árvore com filtro | `rede_abrir` e até 2 `pessoas_listar` por ramo | `rede_abrir(acesso, id, filtro)`, 1 chamada por ramo aberto |
| Rede, fontes iniciais | `rede_abrir(acesso)` e outra com `trilha[0].id` | `rede_abrir(acesso, null, filtro, true)`; use `fora` no aviso |
| Rede, 2 grupos ao mesmo tempo | um troca o outro | `{"chaves": ["liderancas", "novos_7d"]}` |
| Lideranças | `pessoas_listar` e 1 `rede_abrir` por liderança | `liderancas_listar(acesso, filtro, pagina)`; `rede` e `novos_14d` já vêm |
| Lista por convite | `{"link": slug}`, já aceito | igual; falta só o botão |
| Convites, mudar | não havia | `link_mudar(acesso, slug, {rotulo, dono, validade})`; mostre o botão quando `pode_mudar` |
| Convites, por dia | `dias` de `link_listar`, 30 dias | `link_dias(acesso, slug, de, ate)` |
| Convite de candidatura | só um aviso | entrar com o acesso da candidatura e chamar `organizacao_campanha_incluir(acesso, slug)` |
| Gestão | `total: true` em `rotas-app.js` fecha Equipe, Perfis, Ajustes, Histórico, Acessos e Marca para o perfil criado | tirar a trava dessas telas; manter em Frente. Pedidos: perfil criado com `pessoas`. Trate `perfil_acima_do_seu` |
| Busca por nome ou celular | responde a todos | tratar `sem_permissao`: o perfil sem "ver dados pessoais" não busca |
| Gastos, Equipe e Histórico | sempre com nome | sem a permissão, o campo não vem. "Sem pessoa" em Gastos só quando `pessoa_id` é nulo |
| Planilha do histórico | corta em 20.000, sem saber | ler `cortada` e `total`; oferecer período com `desde` e `ate` |
| Planilhas de perfis, metas, cenários, aliados e acessos | montadas na tela, sem registro | `planilha(acesso, 'perfis' ou 'metas' ou 'cenarios' ou 'aliados' ou 'acessos')` |
| Plataforma, acessos e administradores | montadas na tela, sem registro | `plataforma_planilha('acessos', alvo)` ou `plataforma_planilha('administradores')` |
| Plataforma, somas | soma as candidaturas na tela | `plataforma_resumo().totais` |
| Ajustes, Frente | não sabia da ligação | `campanha_abrir(acesso).organizacoes` |

Exemplos:

```
liderancas_listar('<acesso>', '{"regiao": "<id>"}', 1)
  {"total": 63, "pagina": 1, "por_pagina": 50, "filtro": {"regiao": "<id>", "chaves": ["liderancas"]},
   "linhas": [{"id": "<id>", "nome": "Ana Prado", "diretas": 7, "rede": 41, "novos_14d": 12, ...}]}

rede_abrir('<acesso>', null, '{"chaves": ["liderancas", "novos_7d"]}', true)
  {"pessoa": null, "filtro": {...}, "total": 18, "fora": 2,
   "diretas": [{"id": "<id>", "papel": "candidato", "combina": false, "rede": 16, "novos_14d": 16, ...}]}

mapa_dados('<acesso>', 'novos_7d', null, '{"sub_rede_de": "<id>"}')
  {"indicador": "novos_7d", "total": 9, "filtro": {"sub_rede_de": "<id>"}, "municipios": [{"cod": "3550308", "nome": "São Paulo", "uf": "SP", "valor": 9}]}

link_mudar('<acesso>', 'feira-de-domingo', '{"rotulo": "Feira de sábado", "validade": "2027-01-31"}')
  {"slug": "feira-de-domingo", "tipo": "nomeado", "rotulo": "Feira de sábado", "dono": null, "validade": "2027-02-01T02:59:59+00:00", "ativo": true}

link_dias('<acesso>', 'feira-de-domingo', '2026-10-01', '2026-12-24')
  {"slug": "feira-de-domingo", "de": "2026-10-01", "ate": "2026-12-24", "visitas": 310, "cadastros": 84, "dias": [{"dia": "2026-10-01", "visitas": 0, "cadastros": 0, "filtro": {...}}, ...]}

planilha('<acesso>', 'historico', '{"desde": "2026-12-01", "ate": "2026-12-15"}')
  {"qual": "historico", "total": 8120, "limite": 20000, "cortada": false, "linhas": [...]}

plataforma_planilha('acessos', '<organizacao ou candidatura>')
  {"qual": "acessos", "linhas": [{"acesso": "<id>", "nome": "Ana Prado", "perfil": "Acesso total", "ativo": true, ...}]}
```

Desde a versão 8, o link de equipe cria pedido de acesso (seção 8.14).

## 14. Histórico de versões

| Versão | Data | Autor | Mudança |
|---|---|---|---|
| 1 | 06/12/2026 | Bruno-LSO | Criação: 13 migrações, cargas, exemplo, 8 provas |
| 2 | 06/12/2026 | Bruno-LSO | Celular repetido só devolve o link com o primeiro nome; pedido do titular (`pedido_titular`, `titular_pedir`, `titular_listar`, `titular_atender`, número `pedidos_abertos`); celular de outro país pela regra E.164, sem `digitos_min` e `digitos_max`; carga de 30 partidos do arquivo de candidaturas de 2026 do TSE; provas 9 e 10. Migrações mudadas no lugar, antes da 1ª aplicação |
| 3 | 06/12/2026 | Bruno-LSO | Login próprio (`conta`, `sessao`, `entrar`, `sair`, cabeçalho `x-multiplica-sessao`), sem `auth.uid()`; senha inicial de 4 palavras (carga `0400`); organização vê e edita tudo das candidaturas dela (seção 8.3); plataforma (D16); correção de `no_escopo`; migrações 14 a 19 só de acréscimo, com volta; provas 11, 12 e 13 |
| 4 | 06/12/2026 | Bruno-LSO | Funções das telas da onda D, migrações 20 a 25 só de acréscimo, com volta: filtros por dia, link e sub-rede; `fonte` sem a própria fonte; `novos_14d` em `rede_abrir`; `link_listar` pela conta única e `link_reativar`; metas; ajustes da candidatura e texto do convite; Simular votos (aliados, cenários, `cenario_calcular`); `gasto_listar` com saldo e totais e `gasto_mudar`; planilhas de lideranças, equipe e histórico; `plataforma_historico` sem detalhe onde a plataforma não é membro. Correção do texto da sessão guardada (seção 5). Provas 14, 15 e 16; provas 5 e 8 ampliadas |
| 5 | 07/12/2026 | Bruno-LSO | Nome que aparece (D22): `nome_exibicao` em `conta` e `pessoa`, `norm_nome_exibicao`, `nome_mostrar`, `conta_nome_mudar`, `nome_completo` nas saídas da seção 8.7, busca pelos 2 nomes. Organização escolhe aparecer ou não (D21 e D23): Partido com `marca` ou `nada`, Frente nasce com `nada`, com `nada` nenhuma saída de candidatura ou pública traz a organização. Dados da candidatura mudados pela organização (`organizacao_candidatura_ajustar`) e pela plataforma (`plataforma_candidatura_mudar` ampliada). Migrações 26 a 29 só de acréscimo, com volta. Provas 17 a 20; prova 5 ampliada |
| 6 | 23/12/2026 | Bruno-LSO | Correção: leitura com login falhava em produção depois de 1 minuto de sessão. `conta_atual` não grava em transação só de leitura; 22 funções de tela e `acesso_contexto` passam a `VOLATILE` (seção 8.8). Migração 30 só de acréscimo, com volta. Prova 21; `base.mjs` confere o `digest` ao criar cada banco de teste e troca a instância do PGlite que nasce quebrada |
| 7 | 24/12/2026 | Bruno-LSO | Onda B1: a candidatura não conta; dias do calendário; 1 filtro para Lista, Mapa, árvore e planilha, com vários grupos; `liderancas_listar`; dado pessoal só com a permissão; perfil criado abre Equipe, Histórico, Ajustes e Pedidos, com teto; planilha do histórico com total e corte avisado; planilhas novas; soma da plataforma sem repetição; `link_mudar` e `link_dias`; convite de candidatura confere o prazo; 5 índices; `resumo_dia` parada. Migrações 31 a 41 só de acréscimo, com volta. Provas 22 a 26; provas 4, 6, 7, 12 e 14 com a regra nova |
| 8 | 24/12/2026 | Bruno-LSO | Onda B2: chave única por gravação; Frente sem partido na própria candidatura; origem que o cliente não escolhe; espera por origem e e-mail; leitura por destino; convite sem aviso de dado repetido; exclusão do titular na trilha e no segmento; `dado_pessoal` e `editar` em `meus_acessos`; `planilhas_contar`, `gestao_resumo` e `planilha_pagina`; pedido de acesso pelo link de equipe. Migrações 42 a 50 só de acréscimo, com volta. Provas 27 a 32; provas 3, 4, 5, 11, 15, 23 e 26 com a regra nova |
| 9 | 26/12/2026 | Bruno-LSO | Onda B3: `perfil_repetido`; pedidos de acesso em `inicio.acoes`; `financeiro`, `so_propria_rede` e `preso_a_regiao` em `meus_acessos`; lista única de 50 palavras reservadas; população de Boa Esperança do Norte (MT). Migrações 51 a 55 só de acréscimo, com volta. Provas 33 a 36. Migrações 31 a 50 marcadas como em produção |
| 10 | 26/12/2026 | Bruno-LSO | Onda B4: 1 regra só para o erro de restrição (`erro_de_gravacao`), em 8 funções: perfil, região, gasto, pagamento, link e organização; população de Sorriso e de Nova Ubiratã (MT) pela estimativa de 2025. Migrações 56 a 59 só de acréscimo, com volta. Provas 37 a 39; prova 34 com os códigos novos |
| 11 | 26/12/2026 | Bruno-LSO | Onda B5: autorização de mensagens como regra única (`autorizam_mensagens`), no filtro, nas linhas, nas planilhas, em Hoje e no registro de contato; dados do ritmo da meta; marca da prestação de contas depois da aprovação; fonte do cenário. Migrações 60 a 63 só de acréscimo, com volta. Provas 40 a 42 |
| 12 | 27/12/2026 | Bruno-LSO | Onda B6: a resposta para na área de quem pede (`na_area`), em 9 funções; caminho "Quem trouxe" a partir do topo da área. Migração 64 só de acréscimo, com volta. Provas 43 a 45 |
| 13 | 27/12/2026 | Bruno-LSO | Onda B7: o Histórico e a planilha dele param na área de quem pede (`historico_fora`). Migração 65 só de acréscimo, com volta. Provas 46 a 48; prova 43 com o Histórico |
| 14 | 27/12/2026 | Bruno-LSO | Onda B8: toda pessoa da área aparece em Quem trouxe quem (`rede_de_fora`). Migração 66 só de acréscimo, com volta. Provas 49 e 50; provas 23, 37 e 43 com a função nova |
| 15 | 28/12/2026 | Bruno-LSO | Onda B9: "Pediu para sair" retira a autorização de mensagens; gastos só para quem tem a permissão, sem sinal para os outros; população de 2026 no país inteiro, com o ano num lugar só e troca anual em 1 comando; campo sem uso fora do convite, dos gastos, da marca e das regiões; filtro da área de atuação; entradas por link e por QR. Migrações 67 a 73 só de acréscimo, com volta. Provas 51 a 56; provas de tempo 20, 26 e 45 com a mediana. Migrações 51 a 66 marcadas como em produção |
| 16 | 28/12/2026 | Bruno-LSO | Onda B12: envio de e-mail num lugar só, com limite e registro só de inclusão; aviso de conta criada e de senha nova, sem a senha; "Esqueci a senha" por código; "final do link" nas mensagens. Migrações 74 a 77 só de acréscimo, com volta. Provas 57 a 59; provas 11, 12, 23, 37 e 52 com as funções novas. Migrações 67 a 73 marcadas como em produção |
| 17 | 29/12/2026 | Bruno-LSO | Onda B13: nome de perfil sem repetição, sem contar maiúscula, acento e espaço a mais; rede social com 1 sinal. Migração 78 só de acréscimo, com volta. Prova 60. Migrações 74 a 77 marcadas como em produção |
| 18 | 29/12/2026 | Bruno-LSO | Onda B14: a plataforma vê todos os perfis do lugar ao incluir um acesso (`plataforma_perfis`). Migração 79 só de acréscimo, com volta. Prova 61; provas 23, 37 e 52 com a função nova. Migração 78 marcada como em produção |
| 19 | 30/12/2026 | Bruno-LSO | Onda B17: ano da eleição pelo cargo; total de e-mails por dia com pedidos simultâneos e limite por origem em "Esqueci a senha"; aviso do acesso novo; final do link que muda, com o antigo a abrir. Migrações 80 a 83 só de acréscimo, com volta. Provas 62 a 65 e `integracao/simultaneos.mjs`; provas de tempo 42 e 48 com pares alternados e piora plantada; prova 58 com o aviso novo. Migração 79 marcada como em produção |
| 20 | 30/12/2026 | Bruno-LSO | Onda B19: "Mudar dados" aceita o ano da eleição, do ano de hoje a 8 anos à frente, para quem já mudava o cargo. Migração 84 só de acréscimo, com volta. Provas 66 e 67; prova 18 com o campo novo em `editaveis`. Migrações 80 a 83 marcadas como em produção |
| 21 | 30/12/2026 | Bruno-LSO | Onda B20: a criação e "Mudar dados" usam a mesma faixa do ano, de `eleicao_faixa`. `listas_cadastro` entrega a faixa. Migração 85 só de acréscimo, com volta. Provas 68 e 69; provas 37 e 62 com o ano relativo ao dia. Migração 84 marcada como em produção |
| 22 | 31/12/2026 | Bruno-LSO | Onda B22: sobras pela Resolução TSE nº 23.677/2021, com a fase de cada cadeira; limite de "Esqueci a senha" por origem nova; `plataforma_emails` com filtro, páginas e endereço mascarado. Migrações 86 a 88, com volta. Provas 70 a 72; provas 23, 37, 52 e 58 com as assinaturas novas. Migração 85 marcada como em produção |
| 23 | 31/12/2026 | Bruno-LSO | Onda B23: `acesso_abrir` e `acesso_conferir`, com bilhete de 60 segundos; `mais` em `meus_acessos`; tentativas do código de senha por origem. Migrações 89 e 90, com volta. Provas 73 e 74; provas 12, 23, 27, 28, 37 e 52 com as 2 funções novas. Migrações 86 a 88 marcadas como em produção |
| 23.1 | 31/12/2026 | Bruno-LSO | Só texto: migrações 89 e 90 marcadas como em produção |
