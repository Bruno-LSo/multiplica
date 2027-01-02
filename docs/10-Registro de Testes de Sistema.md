# Registro de Testes de Sistema

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 10. Registro de Testes de Sistema | 3.5 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Execução de 26/12/2026 nas telas que mudaram |
| 1.2 | 26/12/2026 | Bruno-LSO | Ramo `fecho-b4`: os 4 estados em cada tela, axe-core e larguras com texto de exemplo e valor em reais |
| 1.3 | 26/12/2026 | Bruno-LSO | Ramo `fecho-b5`: contato por perfil, banco sem as migrações novas, ritmo, gastos e fontes |
| 1.4 | 27/12/2026 | Bruno-LSO | Ramo `fecho-b6`: seleção da Lista, frase da meta em 280 px e redes sociais da ficha |
| 1.5 | 27/12/2026 | Bruno-LSO | Ramo `fecho-b7`: filtros à vista, pagamentos em lista, planilha de cenários e largura de 360 px |
| 1.6 | 27/12/2026 | Bruno-LSO | Ramo `fecho-b8`: árvore inteira, Quem trouxe, rótulo com valor e filtros iguais |
| 1.7 | 28/12/2026 | Bruno-LSO | Ramo `fecho-b9`: gastos só com a permissão, campos do convite, área de atuação, entradas por link e por QR e Ajustes em 280 px |
| 1.8 | 28/12/2026 | Bruno-LSO | Ramo `fecho-b10`: link pronto ao criar Frente, Partido e candidatura, e em Ajustes |
| 1.9 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Ramo `fecho-b11`: nome e logo nas telas, domínio próprio, `www` e endereço antigo |
| 2.0 | 28/12/2026 | Bruno-LSO | Ramo `fecho-b12`: "Esqueci a senha" por código, `noindex` e `robots.txt` |
| 2.1 | 29/12/2026 | Bruno-LSO | Ramo `fecho-b13`: varredura de todas as telas em 10 larguras, com 4 medidas novas |
| 2.2 | 29/12/2026 | Bruno-LSO | Ramo `fecho-b14`: varredura em 15 larguras, com sobreposição em 3 pontos da rolagem e contraste no pixel |
| 2.3 | 29/12/2026 | Bruno-LSO | Ramo `fecho-b15`: janela de filtros no celular, medida de vazio na tela larga e abertura da Hoje |
| 2.4 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b16`: 5 grupos novos e varredura em 17 tamanhos |
| 2.5 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b17`: ano da eleição, final do link que muda e aviso do acesso novo |
| 2.6 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b18`: 12 grupos novos, medida de sobreposição na entrada e Hoje inteira a partir de 1366 × 768 px |
| 2.7 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b19`: etiquetas em 1 linha, ano da eleição em "Mudar dados" e Hoje pela organização |
| 2.8 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b20`: totais de Gastos, Cenários no celular, faixa com nome comprido e Hoje em janela baixa. Larguras com 1370 × 650 px |
| 2.9 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b21`: Hoje em tela larga e baixa, e Cenários em 360 e 320 px |
| 3.0 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b22`: fase de cada cadeira, e-mails enviados, Hoje de 490 px de altura em diante e Cenários em 280 px |
| 3.1 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b23`: e-mails enviados na busca, rotas do código das telas restritas e tempo de abertura de Gastos |
| 3.2 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b24`: filtros de e-mails enviados e títulos que abrem em Cenários |
| 3.3 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b25`: busca aberta 1 vez só, filtros das listas em janela e títulos que abrem |
| 3.4 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b26`: Hoje com "Ver os dias" aberto |
| 3.5 | 02/01/2027 | Bruno-LSO | Ramo `fecho-b27`: entrada e convite no centro, teclado do celular e tema de partida |

## Escopo

Os testes de sistema usam a tela como a pessoa usa: tocam, digitam, voltam e conferem o que aparece. Eles cobrem as telas, as larguras, os números, o aplicativo instalável, a publicação, o contraste e o tempo.

## Ferramentas

| Ferramenta | Uso |
|---|---|
| Python 3.12 com Playwright | Controla o Google Chrome |
| `web/testes/paralelo.py` | Divide a bateria em partes, num Chrome só |
| `wrangler dev` | Servidor local com as rotas e a política de conteúdo |
| PWABuilder | Relatório do aplicativo |

## Como rodar

Na raiz do repositório:

```
py -3.12 web/testes/paralelo.py navegador
py -3.12 web/testes/paralelo.py larguras
py -3.12 web/testes/paralelo.py numeros
py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css
py -3.12 web/testes/peso.py
py -3.12 web/testes/tempo.py
py -3.12 web/testes/fluidez.py
```

Publicação e aplicativo, com o pacote montado:

```
node publicacao/montar.mjs
py -3.12 publicacao/testes/aplicativo.py
node publicacao/testes/conferir_rotas.mjs http://127.0.0.1:8787
py -3.12 web/testes/paralelo.py navegador --servidor 127.0.0.1:8787 --partes 4
```

As baterias de tela usam o modo exemplo. Nenhuma chama a internet: o CEP e o WhatsApp são simulados.

## Critérios de aceitação

1. Nenhum caso com falha e nenhum erro no console da página.
2. Nenhuma rolagem lateral, sobreposição, palavra quebrada ou texto cortado.
3. Alvo de toque com 44 px.
4. Texto com contraste mínimo de 4,5:1.
5. Número da tela igual à conta feita por outro caminho.
6. Nenhuma violação da política de conteúdo.

## Casos de teste

| ID | Bateria | O que prova | Requisitos |
|---|---|---|---|
| CT-80 | `navegador.py`, grupos do convite | Cadastro, erros, celular repetido, Meus dados, convite de equipe | RF-001 a RF-008, RF-030 |
| CT-81 | `navegador.py`, grupos da entrada | Login, "Esqueci a senha" por código, troca da senha inicial, espera e escolha do acesso | RF-009 a RF-013, RF-058 |
| CT-82 | `navegador.py`, grupos de Hoje e da Rede | Meta, ações, filtros, árvore, mapa, regiões e ficha | RF-014 a RF-024 |
| CT-83 | `navegador.py`, grupos de Convites e Gestão | Cada ação de cada assunto, com gravação e recusa | RF-025 a RF-039 |
| CT-84 | `navegador.py`, grupos de organização e plataforma | Candidaturas, Marca, acessos e histórico | RF-040 a RF-049 |
| CT-85 | `navegador.py`, `teste_acessibilidade` | Teclado, foco, rótulo e alvo de toque | RNF-013 |
| CT-95 | `navegador.py`, `teste_axe_*` | axe-core em 61 telas e janelas, em 390 e 1366 px, nos 2 temas | RNF-013 |
| CT-96 | `navegador.py`, `teste_quatro_estados` | Carregando, vazio, erro e sem permissão com o mesmo quadro, em cada tela que os tem | RNF-013 |
| CT-97 | `navegador.py`, `teste_erro_de_regiao` | Cada erro de região no campo certo | RF-022 |
| CT-98 | `navegador.py`, `teste_mensagens` | Quem não autorizou mensagens fora de todo ponto de contato, em 4 perfis | RF-015, RF-017, RF-023 |
| CT-99 | `navegador.py`, `teste_mensagens_filtros` | O filtro nas 3 visões, em Mais filtros, no endereço e na planilha | RF-017, RF-036 |
| CT-100 | `navegador.py`, `teste_mensagens_banco_antigo` | As telas com o banco sem as migrações 60 a 63 | RF-015, RF-023 |
| CT-101 | `navegador.py`, `teste_ritmo_e_fontes` | Ritmo da meta, marca do gasto com Histórico, ajudas e fonte de Cenários | RF-032, RF-033, RF-035 |
| CT-102 | `navegador.py`, `teste_selecao_a_vista` | Filtro, busca, visão, página e Voltar limpam a seleção; nenhuma ação alcança pessoa fora da lista | RF-017 |
| CT-103 | `navegador.py`, `teste_redes_da_ficha` | Rede social só com a conta ao lado | RF-023 |
| CT-104 | `navegador.py`, `teste_frase_da_meta` | A frase inteira em 280 px, em 2 temas, igual em Hoje e em Metas | RF-014, RF-032 |
| CT-105 | `navegador.py`, `teste_filtros_a_vista` | 1, 2 e 4 filtros ligados e "Limpar filtros" inteiros e à vista, nas 3 visões, de 280 a 1240 px | RF-018 |
| CT-106 | `navegador.py`, `teste_pagamentos_no_celular` | Pagamentos do gasto em lista na tela estreita e em tabela na larga, sem rolar de lado | RF-035 |
| CT-107 | `navegador.py`, `teste_planilha_cenarios` | A planilha de cenários aberta e conferida contra a tela, número a número | RF-033, RF-036 |
| CT-112 | `navegador.py`, `teste_arvore_inteira` | Alto, soma dos ramos, pessoas na árvore e Lista com o mesmo total, em 3 perfis, com e sem pessoa que saiu da rede | RF-018 |
| CT-113 | `navegador.py`, `teste_arvore_banco_antigo` | Árvore com banco de 50 a 65 migrações, falha de conexão e teclado no grupo | RF-018, RF-054 |
| CT-114 | `navegador.py`, `teste_quem_trouxe_de_fora` | "Pessoa de fora da sua área" na Lista, na ficha e nas planilhas | RF-018, RF-019, RF-036 |
| CT-115 | `navegador.py`, `teste_rotulo_com_valor` | Nenhum rótulo sem valor nas listas do celular, em 5 perfis | RNF-012 |
| CT-116 | `navegador.py`, `teste_filtros_iguais` | Filtros ligados e "Limpar filtros" à vista e com respiro em 15 telas, de 280 a 1240 px | RF-025 a RF-049 |
| CT-124 | `navegador.py`, `teste_gastos_so_com_permissao` e `teste_gastos_so_com_permissao_celular` | Cada perfil sem a permissão: nenhuma menção a gastos na tela, no endereço direto nem nos arquivos pedidos ao servidor. `conferir_rotas.mjs`: o endereço do código responde 404 | RF-035 |
| CT-125 | `navegador.py`, `teste_perfil_com_gastos` | Só o Acesso total dá a permissão, e ela sai com área restrita | RF-031, RF-035 |
| CT-126 | `navegador.py`, `teste_b9_telas` | Área de atuação e entradas por link e por QR | RF-018, RF-027 |
| CT-127 | `navegador.py`, `teste_faixa_larga` | Filtros da Rede de 1241 a 1366 px, sem rolar de lado nem cortar | RF-018 |
| CT-128 | `navegador.py`, `teste_ajustes_280` | Ajustes em 280 px dentro da margem do cartão | RF-038 |
| CT-130 | `navegador.py`, `teste_link_pronto` | Criar Frente, Criar Partido e Nova candidatura, em 390 e 1366 px: o link segue o nome e a edição, 40 caracteres cabem, e o erro abre o campo com o foco. Ajustes e Frente com o mesmo termo | RF-038, RF-039, RF-042, RF-046 |
| CT-132 | `navegador.py`, `teste_acoes_convites` | Copiar e WhatsApp levam o link do domínio próprio, e o final dele abre o convite | RF-025, RF-056 |
| CT-141 | `navegador.py`, `teste_janelas_a_vista` | O link pronto, "Concluir", "Aplicar os filtros" e os botões das janelas à vista sem rolar, em 390 × 660, 346 × 462 e 844 × 390 px | RF-018, RF-029, RF-042, RF-046, RNF-023 |
| CT-142 | `navegador.py`, `teste_onda_b13` | Rede social com 1 sinal, legenda, barra de seleção, "Ver por dia", nome de perfil repetido, perfil que o acesso não vê e código da senha em 280 px | RF-002, RF-017, RF-020, RF-027, RF-031, RF-058 |
| CT-143 | `navegador.py`, `teste_foco_visivel` | A tecla Tab mostra onde está em 24 telas, nos 2 temas | RNF-013 |
| CT-146 | `navegador.py`, `teste_perfis_do_lugar` | "Incluir acesso" na Frente mostra os 2 perfis. Com o banco antigo, mostra os em uso e avisa | RF-048 |
| CT-148 | `navegador.py`, `teste_janela_de_filtros` | Celular: 1 botão "Filtros", janela com todos os filtros, etiquetas com "x", foco de volta, e a lista, a árvore e o mapa com 55% ou mais do miolo. De 600 px em diante, a faixa de antes | RF-018, RNF-026 |
| CT-151 | `navegador.py`, `teste_gastos_equipe_celular` | Gastos e Equipe: a lista com 55% ou mais do miolo em 390 × 844 px e 2 linhas inteiras em 280 × 480 px. "Por pessoa" na janela "Filtros", com etiqueta. "Ver" abre os pedidos de acesso | RNF-026 |
| CT-152 | `navegador.py`, `teste_entrada_baixa` | 280 × 480 e 844 × 390 px: Entrar, senhas, convite e Meus dados sem rolar, com letra de 11 px ou mais e toque de 44 px. Girar o aparelho não apaga o que foi digitado | RNF-028 |
| CT-153 | `navegador.py`, `teste_tabela_de_datas` | 14 larguras, de 600 a 5120 px: data em 1 linha e caixa de marcar todas na linha dos nomes, com diferença de até 2 px | RNF-030 |
| CT-154 | `navegador.py`, `teste_hoje_inteira` | Hoje de 3 perfis, e aberta pelo Partido e pela Frente, em 7 tamanhos a partir de 1366 × 768 px: sem rolagem, letra de 12 px ou mais e nenhum cartão cortado | RNF-029 |
| CT-155 | `navegador.py`, `teste_exemplo_b16` | Modo exemplo: a candidatura criada abre a Hoje dela e aparece 1 vez na volta | RF-040 |
| CT-162 | `navegador.py`, `teste_ano_e_final_do_link` | Nova candidatura mostra o ano do cargo e guarda o digitado. "Mudar o final do link" em Ajustes e em Convites da organização, com cada recusa no campo e o final antigo a abrir. A janela diz se o aviso do acesso novo saiu. Em 390 e 1366 px | RF-061 a RF-063 |
| CT-163 | `navegador.py`, `teste_nada_cobre_*` (7 grupos) | Nenhum elemento cobre outro em Entrar, Esqueci a senha, criar e trocar a senha, convite, convite de equipe e Meus dados: 16 larguras de 280 a 430 px por 6 alturas de 400 a 844 px, mais 844 × 390 e 1066 × 450 px, nos 2 temas | RNF-024 |
| CT-164 | `navegador.py`, `teste_filtros_em_toda_tela` | 390 × 844 e 280 × 480 px: botão "Filtros" em 16 telas e visões de 3 lugares, com até 2 linhas de controles abaixo do nome. Gastos por pessoa com 2 pessoas inteiras | RNF-026 |
| CT-165 | `navegador.py`, `teste_equipe_aviso` | O aviso do pedido de acesso antes da lista, em 1 linha | RF-030, RNF-026 |
| CT-166 | `navegador.py`, `teste_mapa_lista` | A contagem da lista de municípios, o sinal de rolagem e o pé da lista no pé do mapa | RF-020 |
| CT-167 | `navegador.py`, `teste_frase_do_convite` | A mesma frase em Marca e em Ajustes. O erro do final do link some ao digitar | RF-038, RF-063 |
| CT-168 | `navegador.py`, `teste_convite_computador_baixo` | 1066 × 450 px: botões do passo na mesma linha, cartão no centro e link junto do botão Entrar | RNF-028 |
| CT-172 | `navegador.py`, `teste_etiquetas_em_linha` | No celular, com 2 filtros ou mais: etiquetas em 1 linha, "+N" que abre a janela, "Limpar filtros" na janela, cabeçalho com até 3 linhas e lista com 50% ou mais do miolo em 390 × 844 px | RNF-026 |
| CT-173 | `navegador.py`, `teste_mudar_ano` | A janela mostra o ano gravado, sugere o do cargo novo, guarda o digitado, recusa fora da faixa e manda só o que mudou, na Frente e na plataforma | RF-064 |
| CT-178 | `navegador.py`, `teste_totais_de_gastos` | Com filtro, busca e "Por pessoa", os 3 totais são a soma da lista à vista. Sem filtro, somam todos. A Gestão segue com o total de todos. Em 390 e 1366 px | RF-035 |
| CT-179 | `navegador.py`, `teste_cenarios_celular` | Cenários em 390 × 844, 360 × 640, 320 × 568 e 280 × 480 px, sem filtro, com 1 filtro e com a busca, pelo endereço e pelo botão Filtros, com efeitos ligados e com "reduzir movimento": até 3 linhas de cabeçalho | RNF-026 |
| CT-180 | `navegador.py`, `teste_faixa_com_nome_longo` | Faixa "Você está em" com nomes de 80 letras: 1 linha, nome inteiro no título e a Hoje sem rolar | RNF-029 |
| CT-181 | `navegador.py`, `teste_hoje_baixa` | Hoje em tamanhos de 1366 × 490 a 2560 × 1000 px, em 4 perfis: nenhum cartão cortado pela dobra nem sobre outro, letra de 12 px ou mais, botão "Mais abaixo" com o foco no 1º cartão de baixo | RNF-029 |
| CT-187 | `navegador.py`, `teste_sobras` | A fase de cada cadeira em 1366, 390 e 280 px, os 2 títulos que abrem pelo teclado, com seta, 44 px e `aria-expanded`, e que seguem abertos ao trocar o tema e o tamanho, os votos dos candidatos no formulário e a ajuda com a fonte | RF-033 |
| CT-188 | `navegador.py`, `teste_emails_enviados` | E-mails enviados em janela, em 1366, 390 e 280 px: filtros na mesma janela, com "Voltar", "Filtros (1)", etiqueta com "x" e "N de 64", 50 por página, endereço mascarado, 4 estados, "?" e foco de volta ao cartão. Fora da plataforma, o cartão não existe | RF-065 |
| CT-192 | `navegador.py`, `teste_busca_abre_emails` | Ctrl K acha "E-mails enviados" e abre a janela para o dono da plataforma, em 1366 e 390 px. Acesso total, Liderança e organização não acham | RF-065 |
| CT-195 | `navegador.py`, `teste_busca_uma_janela` | 1366 e 390 px, com a ordem das teclas forçada: 2 Ctrl K com o arquivo a caminho abrem 1 janela; Ctrl K e Enter, ou Esc, logo em seguida não deixam busca por cima. O arquivo que falha não trava a busca | RF-050 |
| CT-196 | `navegador.py`, `teste_filtros_da_lista_em_janela` | Lista de pessoas e de gastos em janela, em 390 e 280 px: o botão diz "Filtros", "Filtros (1)" e "Filtros (2)", igual ao número de etiquetas | RF-016, RF-035 |
| CT-197 | `navegador.py`, `teste_titulos_que_abrem` | "Ver os dias", "Ver as candidaturas" e "Votos dos candidatos (opcional)" em 1366, 390 e 280 px: seta, 44 px e `aria-expanded`, pelo teclado e pelo toque | RF-016, RF-033, RF-046 |
| CT-198 | `navegador.py`, `teste_ver_os_dias_vizinhos` | "Ver os dias" aberto em 6 tamanhos, de 1280 × 800 a 2560 × 1440 px: os cartões ficam no mesmo lugar e com a mesma altura; as 5 pessoas à vista, sem vazio novo; a lista mostra dias inteiros, não cobre o gráfico nem a soma, e leva o teclado ao último dia | RF-016, RNF-027 |
| CT-199 | `navegador.py`, `teste_entrada_no_centro_claro` e `teste_entrada_no_centro_escuro` | 21 estados da entrada e de Sem conexão em 9 tamanhos, de 280 × 480 a 3840 × 2160 px: centro a até 2 px, mesmo eixo, e-mail, senha e botão com a mesma largura, nada rola, nada sai da tela, letra de 11 px ou mais, toque de 44 px | RNF-031 |
| CT-200 | `navegador.py`, `teste_convite_no_centro_celular` e `teste_convite_no_centro_mesa` | O convite como abre, preenchido, em cada passo, com erro e pronto, mais Meus dados e convite que não existe, nos 9 tamanhos: no centro e sem rolar | RNF-031 |
| CT-201 | `navegador.py`, `teste_entrada_com_teclado` | Teclado do celular aberto, no Android e no iPhone, em 3 tamanhos: o campo em foco e o botão à vista | RNF-031 |
| CT-202 | `navegador.py`, `teste_tema_claro_de_partida` | Navegador limpo com o aparelho no modo escuro abre no claro; a escolha guardada vale; valor inválido é claro. Entrar, convite, Sem conexão e aplicativo | RF-051 |
| CT-149 | `navegador.py`, `teste_tela_larga` | De 1366 px em diante: o conteúdo curto cresce até 1,6 vez e ocupa a altura. A lista cheia fica no tamanho normal. Na tela menor, tudo volta | RNF-027 |
| CT-86 | `navegador.py`, `teste_texto_com_codigo` | Código em texto do banco não vira elemento da página | RNF-011 |
| CT-87 | `navegador.py` com a CSP ligada | As mesmas telas, com os cabeçalhos da publicação | RNF-011 |
| CT-88 | `larguras.py` | 18 tamanhos, 2 temas: rolagem lateral, sobreposição em 3 pontos da rolagem, texto cortado ou fora da janela, palavra partida, linha com mais de 80 letras, botão fora da vista na janela, alvo menor que 44 px, contraste no pior pixel e erro no console. De 1366 px em diante, faixa só com o fundo acima de 25% da altura do miolo | RNF-012, RNF-013, RNF-024, RNF-027 |
| CT-89 | `numeros.py` | Cada número por 2 caminhos | RNF-010, RF-016 |
| CT-90 | `aplicativo.py` | Instalar, sem rede, versão nova, desligamento e alcance | RF-052, RF-053 |
| CT-91 | `conferir_rotas.mjs` | Rotas, cabeçalhos, `noindex` e `robots.txt` no servidor, no principal, no `www` e no endereço antigo | RF-001, RF-008, RF-056, RF-060, RNF-020 |
| CT-92 | `contraste.py` | Texto e borda sobre o pior fundo | RNF-013 |
| CT-93 | `tempo.py` e `peso.py` | Tempo até a tela pronta, chamadas e tamanho | RNF-016 |
| CT-94 | PWABuilder, no endereço publicado | Manifesto, ícones e service worker | RNF-014 |

As larguras são 280, 320, 360, 390, 430, 768, 1024, 1366, 1600, 1864, 1920, 2560, 3840 e 5120 px. Somam-se o celular deitado (844 × 390 px), o notebook baixo (1365 × 600 px), a janela baixa (1370 × 650 px) e o zoom de 200% (683 × 384 px).

## Resultado da última execução

### 02/01/2027, ramo `fecho-b27`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 489 de 489 |
| Navegador, dados de exemplo | Todos os grupos, 150 partes | 4.710 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 18 tamanhos, 2 temas | 6.992 medições, 0 problema |

Com o código anterior, os testes novos da entrada, do convite em tela grande e do teclado acusam 420 falhas em 501 casos.

### 31/12/2026, ramo `fecho-b26`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 489 de 489 |
| Navegador, dados de exemplo | Todos os grupos, 144 partes | 4.029 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 18 tamanhos, 2 temas | 6.782 medições, 0 problema |

`teste_ver_os_dias_vizinhos` acusa 22 falhas em 29 casos com o CSS anterior e 0 com o novo.

### 31/12/2026, ramo `fecho-b25`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 489 de 489 |
| Navegador, dados de exemplo | Todos os grupos, 143 partes | 4.000 casos, 0 falha |
| `teste_busca`, 20 vezes, 8 ao mesmo tempo | Ramo `fecho-b25` | 20 de 20 |

Nenhum CSS mudou, e a varredura de larguras não foi repetida.

A falha do Ctrl K do ramo `fecho-b24` saiu. `teste_busca_uma_janela` acusa 4 falhas em 12 casos no código anterior e 0 no novo. Na carga de 20 repetições apareceu outra, só do teste: ele lia a contagem da Rede antes de ela receber a troca de cidade. Eram 5 em 20 na `main` e 2 em 20 no ramo. O teste passou a esperar o número certo.

### 31/12/2026, ramo `fecho-b24`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 487 de 487 |
| Navegador, dados de exemplo | Todos os grupos, 140 partes | 3.932 casos, 1 falha, em `teste_busca` |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 18 tamanhos, 2 temas | 6.782 medições, 0 problema |

A falha é anterior ao ramo. Com a busca aberta, o 2º Ctrl K espera os arquivos da busca. Se a pessoa aperta Enter antes disso, a tela pedida abre e uma busca vazia aparece por cima. Medida em 192 repetições de cada versão: 15 falhas na `main` em `8d4e2bc` e 6 no ramo. `web/js/app.js` não mudou.

As larguras rodaram em 3 partes, sem repetir medida: 2.976, 1.916 e 1.890. O servidor do navegador de teste parou por falta de memória na 1ª, e as 20 partes que faltavam rodaram depois.

### 31/12/2026, ramo `fecho-b23`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 484 de 484 |
| Navegador, dados de exemplo | Todos os grupos, 140 partes | 3.892 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 18 tamanhos, 2 temas | 6.782 medições, 0 problema |
| Rotas, `conferir_rotas.mjs` no Worker local | Endereço principal e `www` | 71 de 71 |

Tempo até Gastos ficar pronta, com o Worker e o banco locais, rede simulada e mediana de 9 e de 3 rodadas:

| Rede | Caminho | Antes | Depois |
|---|---|---:|---:|
| 60 ms de ida e volta, 10 Mbit/s | Abrir o aplicativo já em Gastos | 1.880 ms | 2.016 ms |
| 60 ms de ida e volta, 10 Mbit/s | Tocar em Gastos, na Gestão | 722 ms | 558 ms |
| 150 ms de ida e volta, 1,6 Mbit/s | Abrir o aplicativo já em Gastos | 3.544 ms | 3.743 ms |
| 150 ms de ida e volta, 1,6 Mbit/s | Tocar em Gastos, na Gestão | 1.308 ms | 817 ms |

### 31/12/2026, ramo `fecho-b22`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 460 de 460 |
| Navegador, dados de exemplo | Todos os grupos, 139 partes | 3.880 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 18 tamanhos, 2 temas | 6.782 medições, 0 problema |
| Números, por 2 caminhos | Todos os blocos | 548 números, 0 diferença |

O navegador rodou inteiro 3 vezes. A 1ª rodada acusou 6 falhas em 3.870 casos: 4 testes não conheciam o cartão novo, o link do TSE e os votos dos candidatos, e 2 não se repetiram. A 2ª acusou 1 em 3.875: o teste lia o filtro antes do quadro que arruma a lista. A 3ª é a da tabela. A 1ª varredura de larguras acusou 4 medições em 6.782: "Administradores" partia em 1600 px, e "e-mails", em 280 px. As telas foram corrigidas, e as larguras foram medidas de novo.

Não houve teste em aparelho físico, Safari nem leitor de tela.

### 30/12/2026, ramo `fecho-b21`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 445 de 445 |
| Navegador, dados de exemplo | Todos os grupos, 137 partes | 3.705 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 18 tamanhos, 2 temas | 6.746 medições, 0 problema |

A 1ª rodada do navegador acusou 2 falhas em 3.705 casos. A medida da Hoje atrasava a entrada do anel: o código foi corrigido e mede 1 vez ao abrir. Na Gestão, em 1920 px, o teste lia a tela antes do quadro que refaz o tamanho: ele agora espera esse quadro. A bateria rodou inteira de novo, com o resultado da tabela. Depois da correção, as larguras da Hoje foram medidas de novo de 1366 a 5120 px: 64 medições, 0 problema.

Não houve teste em aparelho físico, Safari nem leitor de tela.

### 30/12/2026, ramo `fecho-b20`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 443 de 443 |
| Navegador, dados de exemplo | Todos os grupos, 137 partes | 3.537 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 18 tamanhos, 2 temas | 6.746 medições, 0 problema |

A 1ª rodada do navegador acusou 2 falhas em 3.537 casos, em 2 grupos. Em Equipe, o espaço entre o nome do filtro e o valor ficou maior. A marcação foi corrigida. Na Gestão, em 1920 px, 1 medida de rolagem não se repetiu. A bateria rodou inteira de novo, com o resultado da tabela.

Não houve teste em aparelho físico, Safari nem leitor de tela.

### 30/12/2026, ramo `fecho-b19`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 438 de 438 |
| Navegador, dados de exemplo | Todos os grupos, 133 partes | 3.393 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 17 tamanhos, 2 temas | 6.376 medições, 0 problema |

A 1ª rodada do navegador acusou 2 falhas em 3.350 casos, em 1 grupo. Em 360 px, ligar um filtro na janela escondia o botão "Filtros", e o foco se perdia. O foco agora vai para "+N". A bateria rodou inteira de novo, com o resultado da tabela.

Não houve teste em aparelho físico, Safari nem leitor de tela.

### 30/12/2026, ramo `fecho-b18`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 434 de 434 |
| Navegador, dados de exemplo | Todos os grupos, 131 partes | 3.281 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 17 tamanhos, 2 temas | 6.274 medições, 0 problema |
| Contraste | Texto e borda sobre o pior fundo, 2 temas | 568 pares, 0 abaixo do mínimo |
| Números | 10 blocos, cada número por 2 caminhos | 545 conferidos, 0 diferença |
| Aplicativo instalável | 16 grupos | 67 casos, 0 falha |
| Movimento reduzido | 11 telas em 3 tamanhos | 0 animação |

A 1ª rodada do navegador acusou 7 falhas em 3.277 casos, em 4 grupos: a Hoje, os gastos, os filtros e a luz do cartão. A 1ª rodada das larguras acusou 24 medições em 728, todas na Hoje, em 1366 e 1600 px. O nome e a cidade se sobrepunham em "Quem entrou agora". As telas e as medidas foram corrigidas, e as 2 baterias rodaram inteiras de novo, com o resultado da tabela.

Não houve teste em aparelho físico, Safari nem leitor de tela.

### 30/12/2026, ramo `fecho-b17`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 431 de 431 |
| Navegador, dados de exemplo | Todos os grupos, 119 partes | 2.783 casos, 0 falha |
| Larguras, com a medida do vazio | As telas mudadas, 17 tamanhos, 2 temas | 612 medições, 18 telas e estados, 0 problema |

A primeira rodada do navegador acusou 5 casos em 2.783. 4 eram do botão novo de Ajustes, que ficava fora do lugar permitido numa lista de definições. O botão foi corrigido. O 5º era o gráfico da Hoje em 2560 px, que passou na repetição sem mudança.

Não houve teste em aparelho físico, Safari nem leitor de tela.

### 30/12/2026, ramo `fecho-b16`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 425 de 425 |
| Navegador, dados de exemplo | Todos os grupos, 118 partes | 2.729 casos, 0 falha |
| Larguras, com a medida do vazio | Todas as telas, janelas e estados, 17 tamanhos, 2 temas | 6.104 medições, 0 problema |
| Contraste | Texto e borda sobre o pior fundo, 2 temas | 568 pares, 0 abaixo do mínimo |
| Números | 10 blocos, cada número por 2 caminhos | 545 conferidos, 0 diferença |
| Aplicativo instalável | 16 grupos | 67 casos, 0 falha |
| Movimento reduzido | Hoje, Rede, Mapa, Convites, Gestão, Gastos, Equipe, Entrar e convite | 0 animação |

A rodada inteira das larguras acusou 4 medições com problema, todas na janela "Ver por dia", em 360 e 390 px. A janela foi corrigida e medida de novo nos 17 tamanhos e 2 temas: 34 medições, 0 problema.

Não houve teste em aparelho físico, Safari nem leitor de tela.

### 29/12/2026, ramo `fecho-b15`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 421 de 421 |
| Navegador, dados de exemplo | Todos os grupos, 113 partes | 2.620 casos, 0 falha |
| Larguras, com a medida do vazio | 178 telas, janelas e estados abaixo de 600 px e 177 de 600 px em diante, 15 tamanhos, 2 temas | 5.320 medições, 0 problema |
| Contraste | Texto e borda sobre o pior fundo, 2 temas | 568 pares, 0 abaixo do mínimo |
| Números | 10 blocos, cada número por 2 caminhos | 544 conferidos, 0 diferença |
| Aplicativo instalável | 16 grupos | 67 casos, 0 falha |
| Movimento reduzido | Hoje, Rede, Mapa, Convites, Gestão e Gastos, 1366 px | 0 animação |

Quadros por segundo em 390 px, com a CPU 4 vezes mais lenta. Mediana de 15 amostras por rodada. "Antes" é a versão `cebcdeb`, anterior à B14; "agora" é o ramo `fecho-b15`:

| Medida | Tema | Densidade | Rodada 1: antes | Rodada 1: agora | Diferença | Rodada 2: antes | Rodada 2: agora | Diferença |
|---|---|---|---|---|---|---|---|---|
| Hoje, 1º segundo | claro | 3 | 77,6 | 76,8 | -1,0% | 45,7 | 67,9 | +48,6% |
| Hoje, 1º segundo | claro | 1 | 79,6 | 74,9 | -5,9% | 94,4 | 83,6 | -11,4% |
| Hoje, 1º segundo | escuro | 3 | 73,0 | 75,7 | +3,7% | 52,7 | 82,9 | +57,3% |
| Hoje, 1º segundo | escuro | 1 | 96,0 | 75,9 | -20,9% | 48,0 | 87,9 | +83,1% |
| Hoje, 1ª rolagem | claro | 3 | 122,2 | 126,2 | +3,3% | 117,6 | 126,2 | +7,3% |
| Hoje, 1ª rolagem | claro | 1 | 113,6 | 119,6 | +5,3% | 116,3 | 126,9 | +9,1% |
| Hoje, 1ª rolagem | escuro | 3 | 128,9 | 126,9 | -1,6% | 115,6 | 128,9 | +11,5% |
| Hoje, 1ª rolagem | escuro | 1 | 134,8 | 125,5 | -6,9% | 121,6 | 128,9 | +6,0% |
| Hoje, 2ª rolagem | claro | 3 | 135,5 | 144,1 | +6,3% | 132,2 | 142,8 | +8,0% |
| Hoje, 2ª rolagem | claro | 1 | 118,9 | 142,2 | +19,6% | 126,2 | 144,1 | +14,2% |
| Hoje, 2ª rolagem | escuro | 3 | 134,8 | 143,5 | +6,5% | 144,1 | 144,1 | +0,0% |
| Hoje, 2ª rolagem | escuro | 1 | 137,5 | 141,5 | +2,9% | 136,8 | 144,1 | +5,3% |
| Rede com 500 linhas, rolagem | claro | 3 | 13,8 | 28,6 | +107,2% | 14,9 | 29,2 | +96,0% |
| Rede com 500 linhas, rolagem | claro | 1 | 15,1 | 20,6 | +36,4% | 17,7 | 22,9 | +29,4% |
| Rede com 500 linhas, rolagem | escuro | 3 | 15,3 | 25,2 | +64,7% | 19,4 | 28,6 | +47,4% |
| Rede com 500 linhas, rolagem | escuro | 1 | 17,2 | 24,6 | +43,0% | 21,1 | 25,2 | +19,4% |

A meta é perder no máximo 10% dos quadros contra a versão `cebcdeb`. Ela foi cumprida em 30 das 32 comparações. As 2 fora são da abertura da Hoje na densidade 1: 20,9% a menos no escuro (rodada 1) e 11,4% a menos no claro (rodada 2). Com as 30 amostras das 2 rodadas juntas, a pior das 4 combinações da abertura perde 6,6%. Outros programas ocupavam o computador durante as medidas. Não houve teste em iPhone nem em Android físico.

### 29/12/2026, ramo `fecho-b14`

| Bateria | Alcance | Resultado |
|---|---|---|
| Regra, `node --test` | Web, publicação e integração | 418 de 418 |
| Navegador, dados de exemplo | Todos os grupos, 111 partes | 2.591 casos, 0 falha |
| Larguras | 174 telas, janelas e estados, 15 tamanhos, 2 temas | 5.220 medições, 0 problema |
| Contraste | Texto e borda sobre o pior fundo, 2 temas | 568 pares, 0 abaixo do mínimo |
| Números | 10 blocos, cada número por 2 caminhos | 544 conferidos, 0 diferença |
| Aplicativo instalável | 16 grupos | 67 casos, 0 falha |
| Movimento reduzido | Hoje e janela, 390 e 1366 px | 0 animação |

Quadros por segundo em 390 px, densidade 3, com a CPU 4 vezes mais lenta. Mediana, `main` antes e `fecho-b14` depois:

| Medida | Claro, antes | Claro, depois | Escuro, antes | Escuro, depois |
|---|---|---|---|---|
| Hoje, primeiro segundo | 115,3 | 93,5 | 103,2 | 103,2 |
| Hoje, 1ª rolagem | 138,8 | 130,9 | 139,2 | 131,2 |
| Hoje, 2ª rolagem | 144,1 | 144,1 | 144,1 | 144,1 |
| Rede com 500 linhas, rolagem | 21,7 | 31,1 | 18,1 | 33,0 |

No claro, o primeiro segundo da Hoje tem 18,9% menos quadros que antes. É o preço dos efeitos na CPU limitada: a versão anterior os desligava antes. O CSS publicado, com gzip, caiu 15,6% no aplicativo, 12,1% em Entrar e 10,2% no convite. Não houve teste em iPhone nem em Android físico.

### 29/12/2026, ramo `fecho-b13`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos, 111 partes | 2.590 casos, 0 falha |
| Larguras | 173 telas, janelas e estados, 10 larguras, 2 temas | 3.460 medições, 0 problema |
| Capturas olhadas | As 173, em 390 e 1366 px, 2 temas | 692, sem defeito aberto |
| Números | 10 blocos, cada número por 2 caminhos | 544 conferidos, 0 diferença |
| Aplicativo instalável | Instalar, sem rede, versão nova, desligamento, iPhone e Voltar, 16 grupos | 67 casos, 0 falha |

A bateria achou 1 defeito que só aparece com rede lenta: ao tocar em "Sair" com um pedido em andamento, a entrada dizia "A sua sessão terminou". Corrigido em `web/js/dados.js`. Não houve teste em iPhone nem em Android físico.

### 28/12/2026, ramo `fecho-b12`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 2.449 casos, 0 falha |
| Entrar e janela da senha | 5 telas, 280, 390, 768, 1366 e 1920 px, 2 temas | 50 medidas, 4 com nota, todas em 280 px |
| Larguras | Todas as telas, 280, 390, 768, 1366 e 1920 px, 2 temas | 1.690 medições, 0 problema |
| E-mails | 3 e-mails, 360 e 600 px, 2 temas | 12 medidas, 0 problema, 0 pedido para fora |
| Rotas e cabeçalhos | `wrangler dev`, principal e `www` | 57 de 57 |

As 4 medidas com nota são em 280 px. O e-mail digitado é maior que o campo e rola dentro dele. Com o erro do código à vista, os 2 links do fim do cartão pedem rolagem. O envio pelo serviço de verdade, o `noindex` nos 3 endereços e a prévia no WhatsApp ainda não têm prova no ar. Aplicativo instalável, números e tempo da tela não foram repetidos neste ramo.

### 28/12/2026, ramo `fecho-b11`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 2.431 casos, 1 falha em `teste_acoes_convites` |
| Navegador, `teste_acoes_convites` de novo | Depois de corrigir o teste | 11 de 11 |
| Larguras | 169 telas e estados, 280, 390, 768, 1366 e 1920 px, 2 temas | 1.690 medições, 0 problema |
| Barra do topo | 17 larguras, 4 perfis | 68 medidas, 0 problema |
| Nome, link e endereços | 6 telas, 5 larguras, 2 temas, no principal e no endereço antigo | 87 casos, 0 falha |
| Rotas e cabeçalhos | `wrangler dev`, principal e `www` | 55 de 55 |
| Aplicativo instalável | Todos os grupos | 67 casos, 0 falha |
| Contraste | Texto e borda, 2 temas | 504 pares, 0 abaixo do mínimo |

A falha era do teste: ele abria o link copiado, que agora aponta para o domínio próprio. Ele passou a conferir o domínio e a abrir o final do link no servidor local. Na primeira rodada das larguras, 2 partes em 280 px pararam porque o Chrome fechou. Repetidas, passaram.

Os endereços foram simulados no próprio computador. Zona, DNS, certificado e o 301 na Cloudflare ainda não têm prova: dependem da publicação. O PWABuilder no domínio novo também. Navegador com a CSP, números e tempo da tela não foram repetidos neste ramo.

### 28/12/2026, ramo `fecho-b10`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 2.426 casos, 1 falha de tempo, em `teste_entrada` |
| Navegador, `teste_entrada` de novo | 3 rodadas | 22 de 22 casos em cada rodada |
| Telas que mudaram | 9 telas e estados, 390, 768, 1366 e 1920 px, 2 temas | 72 medições, 0 problema |

As 72 capturas foram abertas e olhadas. Elas mostraram 1 defeito, já corrigido: "Mudar o final do link" fora do alinhamento. Navegador com a CSP, larguras de todas as telas, números, aplicativo instalável, contraste e tempo da tela não foram repetidos neste ramo.

### 28/12/2026, ramo `fecho-b9`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 2.398 casos, 0 falha |
| Navegador com a CSP ligada, depois do último ajuste | Todos os grupos | 2.398 casos, 0 falha, 0 violação |
| axe-core 4.14.1 | 67 telas e janelas, 390 e 1366 px, 2 temas | 0 problema grave ou sério |
| Larguras | Todas as telas, janelas e estados, 8 larguras, 2 temas | 2.704 medições, 0 problema |
| Larguras com a CSP ligada | As mesmas | 2.704 medições, 0 problema, 0 violação |
| Números por 2 caminhos | Todos | 544 conferências, 0 diferença |

As 300 capturas, em 280, 360, 390, 768, 1366 e 1920 px, nos 2 temas, foram abertas e olhadas. Elas mostraram 5 defeitos, já corrigidos: texto das entradas grande demais em Convites, Ajustes 18 px além da margem em 280 px, autorizações do convite coladas de 280 a 390 px, a data "Até" sob o ícone em 360 px e a prévia de Ajustes, que punha a declaração de 16 anos em "Mais sobre você". Aplicativo instalável, contraste e tempo da tela não foram repetidos neste ramo.

### 27/12/2026, ramo `fecho-b8`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 2.338 casos, 0 falha |
| Navegador com a CSP ligada, depois do último ajuste | Todos os grupos | 2.338 casos, 0 falha, 0 violação |
| axe-core 4.14.1 | 67 telas e janelas, 390 e 1366 px, 2 temas | 0 problema grave ou sério |
| Larguras | Todas as telas, janelas e estados, 8 larguras, 2 temas | 2.704 medições, 0 problema |
| Larguras com a CSP ligada, depois do último ajuste | As mesmas | 2.704 medições, 0 problema, 0 violação |
| Números por 2 caminhos | Todos | 538 conferências, 0 diferença |

As 192 capturas, em 280, 360, 390, 768, 1366 e 1920 px, nos 2 temas, foram abertas e olhadas. Elas mostraram o texto encostado na borda da etiqueta de filtro com 2 linhas ou mais: corrigido no componente, com medida nova em toda tela com filtro. As baterias sem a CSP rodaram antes desse ajuste de estilo; as com a CSP, depois. Aplicativo instalável, contraste e tempo da tela não foram repetidos neste ramo.

### 27/12/2026, ramo `fecho-b7`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 1.994 casos, 0 falha |
| Navegador com a CSP ligada | Todos os grupos | 1.955 casos, 0 falha, 0 violação |
| Navegador com a CSP ligada, depois do ajuste dos filtros no tablet | 21 grupos da Rede, dos estados e do axe-core | 702 casos, 0 falha, 0 violação |
| axe-core 4.14.1 | 67 telas e janelas, 390 e 1366 px, 2 temas | 0 problema grave ou sério |
| Larguras | Todas as telas, janelas e estados, 8 larguras, 2 temas | 2.704 medições, 0 problema |
| Larguras com a CSP ligada, antes do ajuste dos filtros no tablet | As mesmas | 2.704 medições, 0 problema, 0 violação |
| Números por 2 caminhos | Todos | 538 conferências, 0 diferença |

As 168 capturas, em 280, 360, 390, 768, 1366 e 1920 px, nos 2 temas, foram abertas e olhadas. Elas mostraram, em 768 px, a 4ª etiqueta de filtro cortada e "Limpar filtros" fora da tela: corrigido, com caso novo em 768, 1024 e 1240 px. Aplicativo instalável, contraste e tempo da tela não foram repetidos neste ramo.

### 27/12/2026, ramo `fecho-b6`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 1.859 casos, 0 falha |
| Navegador com a CSP ligada | Todos os grupos | 1.859 casos, 0 falha, 0 violação |
| axe-core 4.14.1 | 67 telas e janelas, 390 e 1366 px, 2 temas | 0 problema grave ou sério |
| Larguras | 30 telas, janelas e estados tocados, 7 larguras, 2 temas | 420 medições, 0 problema |
| Números por 2 caminhos | Todos | 523 conferências, 0 diferença |

As 30 folhas de captura, em 280, 390, 768, 1366 e 1920 px, nos 2 temas, foram abertas e olhadas. A 1ª rodada mostrou a ficha 24 px além da margem da janela em 280 px: corrigida, com caso novo. Os números caíram de 539 para 523 conferências porque a frase do ritmo virou 1 conferência inteira no lugar de 3 pedaços, em 8 metas. Aplicativo instalável, contraste e tempo da tela não foram repetidos neste ramo.

### 26/12/2026, ramo `fecho-b5`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 1.790 casos, 0 falha |
| Navegador com a CSP ligada | Todos os grupos | 1.790 casos, 0 falha, 0 violação |
| axe-core 4.14.1 | 67 telas e janelas, 390 e 1366 px, 2 temas | 0 problema grave ou sério |
| Larguras | 22 telas e janelas tocadas, 7 larguras, 2 temas | 308 medições, 2 com problema, corrigidas. Depois, 42 medições nas 3 telas mudadas: 0 problema |
| Números por 2 caminhos | Todos | 539 conferências, 0 diferença |

As 22 folhas de captura, em 280, 390, 768, 1366 e 1920 px, foram abertas e olhadas. Aplicativo instalável, contraste, tempo da tela e tamanho não foram repetidos neste ramo.

### 26/12/2026, ramo `fecho-b4`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 1.654 casos, 0 falha |
| Navegador com a CSP ligada | Todos os grupos | 1.654 casos, 0 falha, 0 violação |
| axe-core 4.14.1 | 61 telas e janelas, 390 e 1366 px, 2 temas | 0 problema grave ou sério |
| 4 estados | Cada tela que os tem | Erro em 22, sem permissão em 22, carregando em 22 e vazio em 8 telas |
| Larguras | Todas as telas, 7 larguras, 2 temas | 2.198 medições. 14 com problema, corrigidas. Depois, 350 medições nas telas tocadas e 130 nas de estado: 0 problema |
| Números por 2 caminhos | Todos | 509 conferências, 0 diferença |
| Dependências (`npm audit`) | `publicacao` e `banco/testes` | 0 vulnerabilidade |

O axe-core deixou 1 aviso moderado: a tela "convite que não existe" não tem título de nível 1. Ele também não conclui o contraste onde o fundo tem luz e desfoque, em 55 telas a 390 px e em 16 a 1366 px. O `contraste.py` mede esses pares pelo pior fundo.

Aplicativo instalável, contraste, tempo e tamanho não foram repetidos neste ramo.

### 26/12/2026, ramo `fecho-b3`

| Bateria | Alcance | Resultado |
|---|---|---|
| Navegador, dados de exemplo | Todos os grupos | 1.283 casos. 2 falhas, as 2 no próprio teste. Corrigidos, os 2 grupos passaram em 27 de 27 casos |
| Navegador com a CSP ligada | Todos os grupos | 1.301 casos, 0 falha, 0 violação |
| Larguras | 18 telas que mudaram, 7 larguras, 2 temas | 252 medições, 0 problema |
| Números por 2 caminhos | Todos | 509 conferências, 0 diferença |
| Dependências (`npm audit`) | `publicacao` e `banco/testes` | 0 vulnerabilidade |

Aplicativo instalável, rotas, contraste e tempo das telas não foram repetidos nesta data.

### 24/12/2026, versão 8

| Bateria | Data | Código | Resultado |
|---|---|---|---|
| Navegador, dados de exemplo | 24/12/2026 | `web-contrato-8` | 1.264 casos, 0 falha |
| Navegador com a CSP ligada | 24/12/2026 | `web-contrato-8` | 1.262 casos, 0 falha, 0 violação |
| Larguras | 24/12/2026 | `web-contrato-8` | 2.016 telas, 0 problema |
| Números por 2 caminhos | 24/12/2026 | `web-contrato-8` | 510 conferências, 0 diferença |
| Aplicativo instalável | 24/12/2026 | `web-contrato-8` | 67 casos, 0 falha |
| Rotas e cabeçalhos | 24/12/2026 | `web-contrato-8` | 44 de 44 |
| Contraste | 24/12/2026 | `eab747c`, medido para este documento | 504 pares, 0 abaixo do mínimo |
| Dependências da publicação (`npm audit`) | 24/12/2026 | `web-contrato-8` | 0 vulnerabilidade |
| PWABuilder | 24/12/2026 | versão no ar naquele dia | 0 erro, 0 aviso, 3 itens opcionais |

Fonte das linhas sem outra indicação: relatório da frente da web. As baterias de navegador não foram repetidas para este documento. O último commit do ramo só acrescenta testes, e as baterias inteiras não rodaram de novo depois dele.

### Tempo até a tela ficar pronta

Modo exemplo, com rede e CPU reduzidas, mediana de 3 rodadas, em 24/12/2026. "Antes" é a `main` em `da728b0`.

| Tela | Antes (ms) | Chamadas antes | Depois (ms) | Chamadas depois |
|---|---:|---:|---:|---:|
| Convite público | não medido | não medido | 2.241 | 2 |
| Entrar | 1.639 | 0 | 1.595 | 0 |
| Hoje, ao abrir o app | 2.444 | 3 | 2.326 | 3 |
| Rede: Lista | 1.698 | 2 | 1.714 | 3 |
| Rede: Quem trouxe quem | 944 | 3 | 695 | 2 |
| Rede: Mapa | 1.134 | 1 | 984 | 1 |
| Convites | 787 | 1 | 755 | 1 |
| Gestão | 1.316 | 8 | 995 | 1 |
| Equipe | 758 | 3 | 796 | 4 |
| Planilhas | 346 | 5 | 289 | 1 |
| Frente | 148 | 0 | 269 | 1 |

Lista, Equipe e Frente ganharam 1 chamada cada. Elas trazem os rótulos do banco, os pedidos de acesso e a ligação com a organização.

### Tamanho da primeira carga, compactada

| Página | HTML | CSS | JavaScript | Fonte | Outro | Total em bytes |
|---|---:|---:|---:|---:|---:|---:|
| Convite | 519 | 8.399 | 47.658 | 69.488 | 0 | 126.064 |
| Entrar | 676 | 9.065 | 37.026 | 69.488 | 341 | 116.596 |
| App, até Hoje | 769 | 19.301 | 61.317 | 69.488 | 341 | 151.216 |

## Fora da cobertura atual

| Item | Situação |
|---|---|
| Android e iPhone reais | Não iniciado |
| Safari e Firefox | Não iniciado |
| Leitor de tela | Não iniciado |
| Tempo da produção, com pessoas usando ao mesmo tempo | Não iniciado |
| Pacotes das lojas | Não iniciado |
