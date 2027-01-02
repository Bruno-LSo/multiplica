# Programação de Funcionalidades

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 07. Programação de Funcionalidades | 3.5 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Versão 8 no ar, defeitos 4 a 8 e limite 13 da versão 1.0 resolvidos, e lista nova de pendências |
| 1.2 | 26/12/2026 | Bruno-LSO | Ramo `fecho-b4`: defeitos 12 e 13 e limite 17 resolvidos; pendências em dia |
| 1.3 | 26/12/2026 | Bruno-LSO | Ramo `fecho-b5`: contato só com quem autorizou mensagens, prazo da meta, marca do gasto e fontes em Cenários |
| 1.4 | 27/12/2026 | Bruno-LSO | Ramo `fecho-b6`: só a própria área, seleção da Lista, frase da meta e redes sociais da ficha |
| 1.5 | 27/12/2026 | Bruno-LSO | Ramo `fecho-b7`: Histórico só da área, planilha de cenários, modo exemplo por região, pagamentos e filtros no celular |
| 1.6 | 27/12/2026 | Bruno-LSO | Ramo `fecho-b8`: árvore que fecha com a Lista, Quem trouxe com valor e filtros iguais em toda tela |
| 1.7 | 28/12/2026 | Bruno-LSO | Ramo `fecho-b9`: decisões de 27/12/2026. Pendências 1, 2, 12 e 17 da versão 1.6 resolvidas |
| 1.8 | 28/12/2026 | Bruno-LSO | Ramo `fecho-b10`: link de convite pronto ao criar Frente, Partido e candidatura, e um termo só |
| 1.9 | 28/12/2026 | Bruno-LSO | Ramo `fecho-b11`: nome MultipliqueAi, logo e domínio próprio (RF-056). Pendências 1, 2 e 6 da versão 1.8 em dia |
| 2.0 | 28/12/2026 | Bruno-LSO | Ramo `fecho-b12`: RF-058 a RF-060. RF-056 no ar. "Melhoria pronta" sai: os ramos `fecho-b3` a `fecho-b9` estão no ar |
| 2.1 | 29/12/2026 | Bruno-LSO | Ramo `fecho-b13`: 15 defeitos de tela corrigidos. RF-058 a RF-060 no ar |
| 2.2 | 29/12/2026 | Bruno-LSO | Ramo `fecho-b14`: vidro com profundidade, tudo à vista e perfis do lugar |
| 2.3 | 29/12/2026 | Bruno-LSO | Ramo `fecho-b15`: filtros do celular em janela, tela larga sem vazio e abertura da Hoje |
| 2.4 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b16`: achados de tela da homologação 1.6 |
| 2.5 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b17`: ano da eleição, aviso do acesso novo, limites de e-mail e final do link que muda |
| 2.6 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b18`: achados de tela da homologação 1.7. Ramo `fecho-b17` no ar |
| 2.7 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b19`: ano da eleição em "Mudar dados", etiquetas em 1 linha e Hoje pela organização. Ramo `fecho-b18` no ar |
| 2.8 | 30/12/2026 | Bruno-LSO | RF-061 a RF-063 na tabela de requisitos. Ramo `fecho-b20`: 6 achados da homologação 1.7. Ramo `fecho-b19` no ar |
| 2.9 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b21`: 3 achados da homologação 1.8. Ramo `fecho-b20` no ar |
| 3.0 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b22`: sobras pelo texto oficial, Hoje e Cenários em janela pequena, limite por origem nova e e-mails enviados. Pendência 12 resolvida. Ramo `fecho-b21` no ar |
| 3.1 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b23`: código de Gastos só com a permissão conferida, tentativas por origem e e-mails enviados na busca. Ramo `fecho-b22` no ar |
| 3.2 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b24`: 3 achados de tela da homologação 2.0. Ramo `fecho-b23` no ar |
| 3.3 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b25`: busca aberta 1 vez só, nome do botão de filtros e seta em 3 títulos. Ramo `fecho-b24` no ar. Resumo com 65 requisitos. Limites 14b e 17 depois do ramo `fecho-b23` |
| 3.4 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b26`: "Ver os dias" aberto não estica os cartões vizinhos. Ramo `fecho-b25` no ar |
| 3.5 | 02/01/2027 | Bruno-LSO | Ramo `fecho-b27`: entrada no centro, sem rolar, e convite em passos quando não cabe. Ramo `fecho-b26` no ar |

## Como ler este documento

| Situação | O que quer dizer |
|---|---|
| No ar | O código está na versão publicada, e o banco de produção atende |
| Pronto no ramo | O código está no ramo citado e espera a publicação e as migrações dele |
| Não iniciado | Não há código |

"No ar" fala do código publicado. A conferência de cada perfil foi feita na prova real local, e não com dados de produção.

Os comandos da coluna "Como verificar" usam `web/testes/navegador.py` e `publicacao/testes/aplicativo.py`. Exemplo:

```
py -3.12 web/testes/paralelo.py navegador teste_convite teste_entrada
py -3.12 publicacao/testes/aplicativo.py instalar sem_rede
```

## Resumo em 31/12/2026

| Situação | Requisitos funcionais |
|---|---:|
| No ar | 63 |
| Não iniciado | 2 |
| Total | 65 |

## Requisitos funcionais

### Convite público

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-001 | Abrir o convite por um endereço curto, no formato `endereço/<slug>`, com quem chamou e a candidatura. | No ar | `web/js/convite.js`, `web/js/apresentacao.js` | `navegador teste_convite teste_slug_inexistente teste_convite_cabe` |
| RF-002 | Cadastrar o apoiador com nome completo, celular e cidade, e com os campos opcionais que a campanha ligou. | No ar | `web/js/convite.js`, `web/js/campos/`, `web/js/regras.js` | `navegador teste_convite teste_viacep_fora teste_acoes_convite` |
| RF-003 | Dar ao apoiador o link próprio no fim do cadastro, com WhatsApp, copiar e QR. | No ar | `web/js/convite.js`, `web/js/componentes/acoes-link.js`, `web/js/componentes/qr.js` | `navegador teste_convite teste_acoes_convite` |
| RF-004 | Registrar 1 autorização por finalidade, com a versão do texto, a data e o link de origem. | No ar | `web/js/convite.js` | `navegador teste_convite` |
| RF-005 | Não dizer a quem preenche se um celular, e-mail, CPF ou rede social de outra pessoa já está na rede. | No ar | `web/js/convite.js` | `navegador teste_celular_repetido teste_convite_repetido` |
| RF-006 | Receber do titular o pedido de parar as mensagens ou de apagar o cadastro. | No ar | `web/js/convite.js` | `navegador teste_meus_dados` |
| RF-007 | Mostrar no convite só o que a organização escolheu: a marca, o nome do responsável ou nada. | No ar | `web/js/apresentacao.js` | `navegador teste_frente_e_nomeado teste_nada` |
| RF-008 | Mostrar página própria para endereço que não existe e para erro do servidor. | No ar | `publicacao/paginas/`, `publicacao/rotas.mjs` | `navegador teste_paginas_de_erro` |

### Entrada e conta

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-009 | Entrar com e-mail e senha próprios da MultipliqueAi. | No ar | `web/js/entrar.js`, `web/js/dados.js` | `navegador teste_entrada` |
| RF-010 | Obrigar a troca da senha inicial na primeira entrada. | No ar | `web/js/entrar.js`, `web/js/componentes/senha.js` | `navegador teste_entrada teste_casca_primeiro_acesso` |
| RF-011 | Fazer esperar quem erra a senha 5 vezes seguidas, com a contagem na tela. | No ar | `web/js/componentes/espera.js` | `navegador teste_espera_entrada` |
| RF-012 | Escolher e trocar o acesso quando a conta tem mais de um. | No ar | `web/js/componentes/escolha-acesso.js`, `web/js/app.js` | `navegador teste_entrada teste_casca_equipe` |
| RF-013 | Mudar o nome que aparece e a senha em Minha conta. | No ar | `web/js/telas/conta.js` | `navegador teste_nome_exibicao` |
| RF-058 | Criar senha nova em "Esqueci a senha", com um código de 6 números enviado ao e-mail da conta. | No ar | `web/js/componentes/senha-codigo.js`, `web/js/entrar.js` | `navegador teste_entrada` |
| RF-059 | Avisar por e-mail quem ganhou conta ou senha nova, sem a senha. | No ar | `banco/migracoes/2027010209*`, `web/js/componentes/senha-inicial.js` | provas t57 e t58; `onda-b12.test.mjs` |
| RF-062 | Avisar por e-mail quem já tem conta e ganha outro acesso. | No ar | `banco/migracoes/202701050920_aviso_de_acesso_novo.sql`, `web/js/componentes/senha-inicial.js` | provas t58 e t63; `navegador teste_ano_e_final_do_link` |

### Hoje

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-014 | Mostrar a rede, a meta e a previsão na primeira tela. | No ar | `web/js/telas/inicio.js`, `web/js/componentes/numero.js` | `navegador teste_inicio_total teste_hoje_meta teste_hoje_celular` |
| RF-015 | Mostrar até 3 ações em "Fazer agora", com o botão que resolve cada uma. | No ar | `web/js/telas/inicio.js`, `web/js/telas/equipe.js` | `navegador teste_inicio_total teste_pedidos_em_hoje` |
| RF-016 | Abrir, em cada número, a lista que o compõe. | No ar | `web/js/telas/abrir-lista.js`, `web/js/componentes/numero.js` | `navegador teste_inicio_total teste_numeros_e_rotulos teste_janela_atrasada` |

### Rede

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-017 | Listar as pessoas da rede, com busca, filtros e páginas. | No ar | `web/js/telas/pessoas.js`, `web/js/telas/lista-pessoas.js` | `navegador teste_pessoas teste_rede_grande` |
| RF-018 | Aplicar os mesmos filtros na Lista, em Quem trouxe quem e no Mapa. | No ar | `web/js/telas/rede.js`, `web/js/telas/rede-estado.js`, `web/js/telas/filtros.js`, `web/js/telas/mais-filtros.js` | `navegador teste_rede_filtros teste_rede_contas_toques teste_rede_contas_lugar teste_rede_contas_mais` |
| RF-019 | Mostrar quem trouxe quem, em árvore, da fonte inicial até cada pessoa. | No ar | `web/js/telas/arvore.js` | `navegador teste_pessoas teste_rede_filtros` |
| RF-020 | Mostrar as pessoas por município no mapa, em 4 medidas. | No ar | `web/js/telas/mapa.js`, `web/js/telas/geo.js` | `navegador teste_mapa teste_mapa_de_uma_pessoa teste_mapa_municipio_novo` |
| RF-021 | Listar as lideranças em ordem de atividade. | No ar | `web/js/telas/liderancas.js` | `navegador teste_rede_lideres` |
| RF-022 | Criar regiões e escolher os municípios de cada uma. | No ar | `web/js/telas/regioes.js` | `navegador teste_mapa teste_rede_janelas` |
| RF-023 | Abrir a ficha da pessoa, com quem a trouxe, as autorizações e os contatos, e agir nela. | No ar | `web/js/telas/ficha.js`, `web/js/telas/escolher-pessoa.js` | `navegador teste_pessoas teste_trocar_celular teste_rede_janelas` |
| RF-024 | Atender os pedidos de exclusão, com o prazo de 48 horas à vista. | No ar | `web/js/telas/pessoas.js` | `navegador teste_pessoas teste_rede_perfis` |

### Convites

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-025 | Criar convite com nome, final do link, dono e validade. | No ar | `web/js/telas/convites.js`, `web/js/componentes/slug-do-nome.js` | `navegador teste_convites teste_acoes_convites` |
| RF-026 | Mudar, pausar e religar um convite. | No ar | `web/js/telas/convites.js` | `navegador teste_acoes_convites` |
| RF-027 | Mostrar as visitas e os cadastros de cada convite, por dia. | No ar | `web/js/telas/convites.js` | `navegador teste_acoes_convites` |

### Gestão da candidatura

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-028 | Mostrar 1 cartão por assunto, com 1 número ou 1 situação. | No ar | `web/js/telas/gestao.js` | `navegador teste_gestao_cartoes` |
| RF-029 | Incluir pessoa na equipe, mudar o acesso e gerar senha nova. | No ar | `web/js/telas/equipe.js`, `web/js/componentes/senha-inicial.js` | `navegador teste_equipe teste_acoes_equipe teste_senha_perdida` |
| RF-030 | Receber pelo link de equipe o pedido de acesso e aprovar ou recusar. | No ar | `web/js/telas/equipe.js`, `web/js/convite.js` | `navegador teste_pedidos_acesso teste_convite_equipe` |
| RF-031 | Criar e mudar perfis, sem passar do próprio alcance. | No ar | `web/js/telas/equipe.js`, `web/js/permissoes.js` | `navegador teste_equipe teste_perfil_repetido teste_perfil_recusado teste_perfil_sem_nomes teste_permissao_do_banco` |
| RF-032 | Definir metas de pessoas para a candidatura, a região, a cidade ou a liderança. | No ar | `web/js/telas/metas.js` | `navegador teste_ajustes` |
| RF-033 | Calcular cenários de votos e comparar 2 de cada vez, com a fase de cada cadeira. | No ar | `web/js/telas/simular.js`, `banco/migracoes/202701080900*` | prova t70; `onda-b22.test.mjs`; `navegador teste_simular teste_simular_celular teste_sobras teste_acoes_cenarios` |
| RF-034 | Registrar aliados, com a força do apoio. | No ar | `web/js/telas/aliados.js` | `navegador teste_simular teste_acoes_cenarios` |
| RF-035 | Registrar gastos e pagamentos. Quem registra não aprova. Só para quem tem a permissão. | No ar | `web/js/total/` | `navegador teste_gastos teste_totais_de_gastos teste_acoes_gastos teste_gastos_so_com_permissao teste_perfil_com_gastos` |
| RF-036 | Baixar planilhas do que o perfil vê, com registro no Histórico. | No ar | `web/js/telas/planilhas.js`, `web/js/telas/baixar-lista.js`, `web/js/csv.js` | `navegador teste_planilhas teste_rede_planilha teste_planilha_paginas` |
| RF-037 | Mostrar quem fez o quê e quando. | No ar | `web/js/telas/historico.js` | `navegador teste_historico teste_historico_cortado teste_historico_periodo` |
| RF-038 | Mudar o nome de exibição, o texto do convite, os campos opcionais e a situação da candidatura. | No ar | `web/js/telas/ajustes.js`, `web/js/componentes/previa.js` | `navegador teste_ajustes teste_acoes_ajustes` |
| RF-039 | Ligar a candidatura a uma Frente ou a um Partido pelo convite da organização. | No ar | `web/js/telas/ajustes.js` | `navegador teste_ajustes teste_acoes_ajustes` |
| RF-063 | Mudar o final do link da candidatura, da Frente e do Partido. O link antigo continua a abrir o convite. | No ar | `web/js/telas/mudar-link.js`, `web/js/telas/ajustes.js`, `web/js/telas/organizacao.js` | prova t64; `navegador teste_ano_e_final_do_link` |

### Organização: Partido e Frente

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-040 | Mostrar as candidaturas da organização, com os mesmos números de cada uma. | No ar | `web/js/telas/organizacao.js` | `navegador teste_organizacoes teste_organizacao_d` |
| RF-041 | Abrir a candidatura da organização e trabalhar nela. | No ar | `web/js/telas/organizacao.js`, `web/js/app.js` | `navegador teste_organizacoes teste_casca_organizacao` |
| RF-042 | Criar candidatura e o primeiro acesso dela. | No ar | `web/js/telas/organizacao.js`, `web/js/campos/candidatura.js`, `web/js/campos/final-do-link.js` | `navegador teste_organizacao_d teste_acoes_organizacao teste_link_pronto` |
| RF-061 | Preencher o ano da eleição pelo cargo e deixar trocar. | No ar | `web/js/campos/candidatura.js` | provas t62 e t68; `navegador teste_ano_e_final_do_link` |
| RF-043 | Mudar partido, cargo, estado, município e número da candidatura, conforme o tipo da organização. | No ar | `web/js/telas/mudar-dados.js`, `web/js/campos/candidatura.js` | `navegador teste_mudar_dados` |
| RF-064 | Mudar o ano da eleição de uma candidatura que já existe. | No ar | `web/js/telas/mudar-dados.js`, `web/js/campos/candidatura.js` | `navegador teste_mudar_ano` |
| RF-044 | Escolher o que aparece da organização para os candidatos e no convite. | No ar | `web/js/telas/organizacao.js`, `web/js/exibicao.js` | `navegador teste_nada teste_organizacao_d` |
| RF-045 | Não mostrar partido nem número no contexto da Frente, fora de Ajustes. | No ar | `web/js/apresentacao.js` | `navegador teste_frente_e_nomeado teste_nada` |

### Plataforma

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-046 | Criar Partido ou Frente, com o primeiro acesso, e mudar a situação. | No ar | `web/js/telas/plataforma.js`, `web/js/campos/final-do-link.js` | `navegador teste_plataforma teste_acoes_plataforma teste_link_pronto` |
| RF-047 | Incluir e tirar administradores da plataforma. O último não sai. | No ar | `web/js/telas/plataforma.js` | `navegador teste_plataforma teste_acoes_plataforma` |
| RF-048 | Ver e mudar quem entra em cada organização e em cada candidatura. | No ar | `web/js/telas/plataforma.js` | `navegador teste_plataforma teste_acoes_plataforma` |
| RF-049 | Mostrar o histórico da plataforma, sem o detalhe de onde o administrador não é membro. | No ar | `web/js/telas/plataforma.js`, `web/js/telas/historico.js` | `navegador teste_plataforma` |
| RF-065 | Mostrar ao dono da plataforma os e-mails enviados, só leitura. | No ar | `web/js/telas/emails-enviados.js`, `banco/migracoes/202701080920*` | provas t23 e t71; `onda-b22.test.mjs`; `onda-b24.test.mjs`; `navegador teste_emails_enviados` |

### Comum a todas as telas

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-050 | Achar tela, ação, pessoa e cidade numa busca só (Ctrl K). | No ar | `web/js/componentes/busca.js`, `web/js/rotas-app.js` | `navegador teste_busca teste_busca_uma_janela` |
| RF-051 | Escolher tema claro ou escuro. O claro é o padrão. | No ar | `web/js/componentes/tema.js`, `web/css/tokens.css` | `navegador teste_entrada teste_acessibilidade` |
| RF-052 | Instalar como aplicativo no celular e no computador. | No ar | `web/manifest.webmanifest`, `web/sw.js`, `web/js/servico.js`, `web/js/componentes/instalar.js` | `aplicativo.py` |
| RF-053 | Mostrar tela própria sem internet, sem número guardado. | No ar | `web/app/sem-conexao.html`, `web/js/sem-conexao.js`, `web/sw.js` | `aplicativo.py` |
| RF-054 | Gravar 1 vez só, mesmo quando a rede cai e o navegador repete o envio. | No ar | `web/js/rpc.js`, `web/js/gravacao.js`, `web/js/componentes/gravar.js` | `navegador teste_gravacao_atrasada teste_gravacao_sem_resposta teste_senha_perdida` |
| RF-056 | Usar domínio próprio. | No ar | `publicacao/wrangler.jsonc`, `publicacao/rotas.mjs`, `web/js/config.js` | `rotas.test.mjs`, `onda-b11.test.mjs`, `conferir_rotas.mjs` |
| RF-060 | Mostrar a mesma prévia, com a figura da marca, em todo link compartilhado. | No ar | `web/convite.html`, `web/app/entrar.html`, `publicacao/worker.mjs` | `buscadores.test.mjs`, `conferir_rotas.mjs` |

### Fora desta entrega

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-055 | Confirmar o celular por SMS. | Não iniciado | nenhum | não se aplica |
| RF-057 | Distribuir nas lojas Google Play, Microsoft Store e App Store. | Não iniciado | nenhum | não se aplica |

## O que muda com o ramo `fecho-b27`

Só a web muda. Não há migração.

| Tela | Antes | Com o ramo `fecho-b27` |
|---|---|---|
| Entrar, todas as etapas | No ar, em 1366 × 768 px, os campos tinham 193 px livres à esquerda e 693 px à direita | 1 cartão no centro exato. Marca, título, campos, botão e links no mesmo eixo. E-mail, senha e botão com a mesma largura |
| Entrar, "Mostrar" | Botão ao lado do campo da senha | Dentro da caixa da senha |
| Entrar, troca de tema e Instalar o aplicativo | Botões | Links no pé do cartão |
| Entrar, modo exemplo | O quadro "Perfis para testar" ficava ao lado ou embaixo, e a tela rolava até 714 px | O link "Perfis para testar" abre a lista no mesmo cartão. O perfil escolhido volta com o formulário preenchido |
| Entrar, com o teclado do celular aberto | O teclado podia cobrir o botão | O campo em foco e o botão ficam à vista |
| Convite | Encostado no alto em tela de até 899 px. Rolava até 494 px | No centro. Quando o cadastro não cabe inteiro, vem em passos |
| Sem conexão | A marca ficava fora do cartão | A marca fica dentro do cartão, com o texto no centro |
| Página que não existe | Encostada no alto no celular | No centro da tela |

O tema de partida já era o claro. Agora há teste com o aparelho no modo escuro, com escolha guardada e com valor inválido.

## O que mudou com o ramo `fecho-b26`

Só a web muda. Não há migração.

| Tela | Antes | Com o ramo `fecho-b26` |
|---|---|---|
| Hoje, "Ver os dias" aberto, de 1240 px de largura em diante | Os 3 cartões de baixo cresciam até 2.139 px em 1366 × 768 px. A tela rolava, e só 1 das 5 pessoas de "Quem entrou agora" ficava à vista em 1920 px | Os cartões ficam do mesmo tamanho, com as 5 pessoas à vista. Só a lista de dias rola, dentro do cartão |

## O que mudou com o ramo `fecho-b25`

Só a web muda. Não há migração.

| Tela | Antes | Com o ramo `fecho-b25` |
|---|---|---|
| Busca | Com ela aberta, Ctrl K de novo e Enter ou Esc logo em seguida deixavam uma busca vazia por cima | 1 busca por vez. O 2º Ctrl K só devolve o foco ao campo |
| Listas de pessoas e de gastos que abrem em janela | O botão dizia "Mais filtros" ou "Mais filtros: 1 ativo" | "Filtros" ou "Filtros (1)", como no resto da aplicação. Conta todo filtro ligado. Os campos continuam a abrir no lugar |
| Hoje, "Ver os dias"; Organizações, "Ver as candidaturas"; Novo cenário, "Votos dos candidatos (opcional)" | Abriam ao toque, sem sinal | A mesma seta de Cenários, que vira ao abrir |

## O que mudou com o ramo `fecho-b24`

Só a web muda. Não há migração.

| Tela | Antes | Com o ramo `fecho-b24` |
|---|---|---|
| Gestão da plataforma, janela "E-mails enviados" | Filtros próprios. No celular, o botão se chamava "Mais filtros" | Os filtros das outras listas: "Filtros (N)" no celular, etiqueta com "x", "Limpar filtros" e "3 de 64 e-mails". O filtro troca o conteúdo da mesma janela, com "Voltar" |
| Cenários, tabelas da conta | "Fase de cada cadeira" e "Cadeiras por lista" abriam ao toque, sem sinal | Seta que vira ao abrir, igual à de Quem trouxe quem. Vale também nas tabelas dos outros 3 tipos de cenário |
| Modo exemplo, "E-mails enviados" | As datas seguiam o dia de hoje | As datas partem de 06/12/2026, o relógio do exemplo |

## O que mudou com o ramo `fecho-b23`

| Tela | Antes | Com o ramo `fecho-b23` |
|---|---|---|
| Gastos | O código da seção podia ser baixado por quem soubesse o endereço, sem dado | O servidor só entrega o código a quem tem a permissão. Para os outros, o endereço não existe |
| Modo exemplo publicado | Mostrava Gastos no Acesso total e tinha o perfil Financeiro | Não mostra a seção. O exemplo local e o da homologação seguem completos |
| Esqueci a senha | 5 erros de qualquer origem anulavam o código | Os erros de outra origem contam à parte. A tela responde igual |
| Busca | Não achava "E-mails enviados" | Acha e abre a janela, só para o dono da plataforma |

## O que mudou com o ramo `fecho-b22`

Migrações 86 a 88. O banco vai antes da web.

| Tela | Antes | Com o ramo `fecho-b22` |
|---|---|---|
| Cenários, quociente eleitoral | A fase final das sobras não seguia o artigo inteiro da resolução, e a tela dava só a soma das cadeiras | A conta segue a Resolução TSE nº 23.677/2021, arts. 8º, 11 e 12-A. A tabela "Fase de cada cadeira" diz a fase e a média |
| Cenários, formulário | Só os votos de cada lista | Campo opcional com os votos dos candidatos, sem nome. Sem ele, a conta supõe candidatos com o mínimo exigido |
| Hoje, de 1366 px de largura em diante, com 490 a 599 px de altura | Rolava, com cartão cortado e sem botão | Cartões inteiros, letra de 12 px ou mais e o botão "Mais abaixo" |
| Cenários, em 280 × 480 px, com 1 filtro | 4 linhas de cabeçalho com 3 dos 4 tipos | 3 linhas nos 4 tipos |
| Esqueci a senha | 2 origens estranhas juntas gastavam os 3 códigos por hora da pessoa | O pedido de origem que nunca entrou na conta não gasta o limite da pessoa. As origens novas juntas têm teto de 6 por dia por conta. A resposta é a mesma |
| Gestão da plataforma | Os e-mails enviados não tinham tela | "E-mails enviados" abre em janela: tipo, situação, data e hora, com filtros e 50 por página |

## O que mudou com o ramo `fecho-b21`

Só a web mudou. Não houve migração.

| Tela | Antes | Com o ramo `fecho-b21` |
|---|---|---|
| Hoje, em 1920 px de largura | Rolava 297 px em 768 px de altura, 165 px em 900 e 65 px em 1000, com cartões cortados | Cabe inteira, 0 px de rolagem, também pela organização |
| Cenários, em 390 × 844 px, aberta pelo endereço com "Quociente eleitoral" e efeitos ligados | Cabeçalho com 4 linhas | 3 linhas |
| Cenários, em 360 × 640 e 320 × 568 px, com 1 filtro | Até 4 linhas de cabeçalho | 3 linhas. "Quociente eleitoral" fica em 2 linhas dentro da etiqueta |

Em 280 px de largura, Cenários tem 3 linhas com "Alianças" e 4 com os outros 3 tipos.

## O que mudou com o ramo `fecho-b20`

Migração 85. O banco foi antes da web.

| Tela | Antes | Com o ramo `fecho-b20` |
|---|---|---|
| Gastos, com filtro ou busca | Combinado, Pago e A pagar somavam todos os gastos | Somam só os gastos à vista. O cartão de Gastos na Gestão segue com o total de todos |
| Mudar dados | A ajuda dizia "próxima eleição do cargo", também com outro ano gravado | A ajuda diz que o campo abre com o ano gravado e que ele pode ser trocado |
| Nova candidatura | Aceitava o ano de 2024 a 2100 | Aceita do ano de hoje a 8 anos à frente, como "Mudar dados" |
| Cenários, em 390 × 844 px, com 1 filtro | Cabeçalho com 4 linhas, 210 px | 3 linhas, 162 px |
| Faixa "Você está em", com nomes de 80 letras | A Hoje rolava 24 px em 1366 × 768 px e 12 px em 1920 × 1080 px | 1 linha com reticências, 0 px de rolagem |
| Hoje, em 1366 × 650 px | Rolava 103 px, com cartão cortado | Cartões inteiros e o botão "Mais abaixo" |

## O que mudou com o ramo `fecho-b19`

Migração 84. O banco foi antes da web.

| Tela | Antes | Com o ramo `fecho-b19` |
|---|---|---|
| Mudar dados, na organização e na plataforma | O ano da eleição não mudava depois da criação | O ano muda, do ano de hoje a 8 anos à frente. Trocar o cargo sugere o ano dele e mostra o gravado |
| Rede, em 390 × 844 px, com 3 filtros | Cabeçalho com 7 linhas | 3 linhas. 1 etiqueta e "+2", que abre a janela Filtros |
| Gastos e Equipe, em 390 × 844 px, com 2 filtros e a busca | Cabeçalho com 5 linhas | 3 linhas |
| Histórico, em 390 × 844 px, com 3 filtros | Cabeçalho com 4 linhas | 2 linhas |
| Janela Filtros, no celular | "Limpar estes" | "Limpar filtros", que limpa todos os filtros |
| Hoje aberta pela organização, em 1366 × 768 px | Rolava 55 px | Cabe inteira. A faixa "Você está em" fica no topo |

## O que mudou com o ramo `fecho-b18`

Só a web mudou. Não há migração.

| Tela | Antes | Com o ramo `fecho-b18` |
|---|---|---|
| Entrar, de 340 a 370 px de largura, com 462 px de altura | "Usar tema escuro" ficava sob o cartão | Nada cobre nada, em nenhuma etapa da entrada, das senhas e do convite |
| Convite em 1066 × 450 px | Os 2 botões do passo em linhas diferentes. O cartão deixava 53% da largura só com a logo | Os 2 botões na mesma linha e o cartão no centro, com 800 px |
| Entrar, Sair e Esqueci a senha, em computador baixo | Os links ficavam longe do formulário | Os links ficam na linha do formulário |
| Mudar o final do link | O erro ficava depois de digitar outro final | O erro some na 1ª letra |
| Perfis, Metas, Cenários, Histórico, Organizações, Acessos e Convites da organização, abaixo de 600 px | Filtros soltos, com até 4 linhas de controles | Botão "Filtros", com a janela e as etiquetas. Até 2 linhas de controles abaixo do nome, sem filtro ligado |
| Gastos, "Por pessoa", em 390 × 844 px | 3 linhas de controles e 1 pessoa inteira à vista | 2 linhas de controles e 2 pessoas inteiras à vista |
| Equipe, em 280 × 480 px | O aviso do pedido de acesso vinha depois da lista | O aviso vem antes da lista, em 1 linha, e 2 acessos inteiros ficam à vista |
| Mapa, lista de municípios | Nada dizia que havia mais itens | "5 de 19 à vista. Role a lista para ver mais." A lista acaba no pé do mapa |
| Marca | A prévia não dizia os campos que a candidatura pede a mais | A mesma frase de Ajustes, da mesma função |
| Hoje, de 1366 a 1919 px | Rolava 718 px com 1.370 px de largura, 331 com 1.570 e 178 com 1.864 | Cabe inteira em 1366 × 768, 1600 × 900 e 1864 × 1000 px, com letra de 12 px ou mais |

A troca do ano da eleição de uma candidatura que já existe entrou no ramo `fecho-b19`.

## O que mudou com o ramo `fecho-b17`

Migrações 80 a 83.

| Tela | Antes | Com o ramo `fecho-b17` |
|---|---|---|
| Nova candidatura | O banco gravava o ano atual, também para cargo municipal | O campo "Ano da eleição" vem com a próxima eleição do cargo e pode ser trocado |
| Ajustes | O final do link não mudava depois da criação | "Mudar o final do link", para quem administra. O link antigo continua a abrir |
| Convites da Frente e do Partido | O final do link não mudava depois da criação | O mesmo botão e a mesma janela |
| Incluir acesso para quem já tem conta | Nenhum aviso à pessoa | 1 e-mail curto, sem senha. A janela diz se ele saiu |
| Esqueci a senha | 1 origem gastava os 3 códigos por hora de outra pessoa | 1 origem gasta até 2 dos 3. Sobra 1 por hora para a pessoa |
| Envio de e-mail | Pedidos simultâneos podiam passar de 80 por dia | O total nunca passa de 80 por dia |

O cálculo da última fase das sobras, em Cenários, não mudou neste ramo. A dúvida foi resolvida no ramo `fecho-b22`.

## O que mudou com o ramo `fecho-b16`

Só a web muda. Não há migração.

| Tela | Antes | Com o ramo `fecho-b16` |
|---|---|---|
| Gastos e Equipe, abaixo de 600 px | 3 a 4 linhas de controles antes da lista | Contagem, busca, ação principal e 1 botão "Filtros". Em Gastos, a visão "Por pessoa" fica na mesma janela. Os totais ocupam 1 linha. Em Equipe, "Ver" abre os pedidos de acesso |
| Entrar, Esqueci a senha, criar e trocar a senha, em tela baixa | Botões fora da tela, com rolagem | Cada etapa cabe inteira |
| Convite e Meus dados, em tela baixa | 1 página com rolagem | O convite vem em passos, cada um inteiro na tela. Meus dados cabe em 1 tela |
| Rede em lista, no computador | A caixa de marcar todas ficava acima dos nomes das colunas | A caixa fica na linha dos nomes |
| Rede e Histórico, em tabela | A data e a hora quebravam em 2 linhas | 1 linha, em toda largura |
| Mapa, abaixo de 600 px | "Regiões" descia de linha | A medida e "Regiões" ficam em 1 linha. A medida por habitante aparece como "Por 1.000 habitantes" na escolha |
| Todas, de 1366 a 1919 px | Conteúdo curto no alto, com o resto vazio | O conteúdo cresce e ocupa a altura |
| Hoje, em 1920 × 1080 px | Rolava 155 px | Cabe inteira |
| Planilhas | A linha do link "Abrir a Rede" ficava afastada | Mesma distância das outras linhas |
| Só no modo exemplo | A candidatura criada não abria, e o link da campanha não tinha entradas em 30 dias | A candidatura abre a Hoje dela, e "Ver por dia" mostra entradas |

## O que mudou com o ramo `fecho-b15`

Só a web muda. Não há migração.

| Tela | Antes | Com o ramo `fecho-b15` |
|---|---|---|
| Rede, Convites, Aliados e Histórico da Plataforma, abaixo de 600 px | Os filtros tomavam a altura da lista | 1 botão "Filtros" abre a janela com todos. Os ligados ficam à vista, com o "x" |
| Mapa, abaixo de 600 px | 4 botões de medida | 1 campo de escolha com as 4 medidas |
| Rede em celular pequeno e baixo | Nenhuma pessoa inteira à vista em 280 × 480 px | 2 pessoas inteiras |
| Todas, de 1920 px em diante | Conteúdo curto no alto, com o resto vazio | O conteúdo cresce e ocupa a altura. Vazio, erro e formulário curto ficam no centro |
| Metas e Planilhas, de 1920 px em diante | 1 coluna | 2 colunas |
| Hoje, ao abrir | Cada número e o anel tinham relógio próprio | 1 relógio para todos |

## O que mudou com o ramo `fecho-b14`

A web nova atende o banco com 78 e com 79 migrações. A ordem entre as 2 é livre.

| Tela | Antes | Com o ramo `fecho-b14` |
|---|---|---|
| Todas | Vidro plano, com pouca sombra | Vidro com 3 alturas: aresta com luz, espessura, sombra de contato e sombra ambiente |
| Todas | A página inteira rolava, com barras por cima do conteúdo | Só o miolo rola. Topo, barra, avisos e barra de seleção têm lugar próprio |
| Todas, em tela grande | Conteúdo de até 1.360 px, com faixa vazia dos lados | O conteúdo usa a tela inteira. Letra, espaço e alvo crescem acima de 1920 × 1080 px |
| Hoje no celular | Os números deslizavam de lado | Todos à vista, em 2 colunas |
| Rede até 1240 px | Os filtros desligados rolavam de lado | Quebram linha, todos à vista |
| Celular deitado | Barra no rodapé | Destinos no topo. A altura fica com o miolo |
| Troca de tela e janela | A tela trocava e a janela só aparecia | A tela troca com profundidade. A janela nasce do botão tocado |
| Plataforma, "Incluir acesso" | Só os perfis que já tinham alguém | Todos os perfis do lugar, com a migração 79. A janela diz onde criar outro |

## O que mudou com o ramo `fecho-b13`

No ar desde 29/12/2026, com a migração 78.


| Tela | Antes | Com o ramo `fecho-b13` |
|---|---|---|
| Criar Frente, Partido e candidatura | O passo 3 abria rolado, com o link pronto fora da vista | O passo abre no alto, com o link à vista |
| As mesmas | "Frente Frente Amostra criada" | O tipo não se repete. O Partido sai "criado" |
| Senha inicial, filtros e as outras janelas | O botão pedia rolagem no celular | O erro e os botões ficam no pé, sempre à vista |
| Convite, rede social | O exemplo repetia o "@" | 1 sinal só, na tela e na gravação |
| Modo exemplo | "Vereador · 2026" | Vereador em 2028, ano de eleição municipal. A candidatura criada ganha o "Link da campanha". "Ver por dia" tem visitas e soma com o cartão |
| Mapa, por 1.000 habitantes | Cada faixa com um número de casas | As mesmas casas em todas as faixas |
| Hoje e Metas | A frase do ritmo misturava dia, semana e mês | 1 unidade na frase inteira |
| Lista no celular | "Registrar contato feito" cortado na barra de seleção | Ações em 2 colunas, inteiras |
| Gastos e Planilhas | Nomes diferentes para a mesma marca | "Lançado na prestação de contas (SPCE)" nos 3 lugares |
| Perfis | 2 perfis com o mesmo nome, em outra escrita | Recusado, com o erro no campo do nome. Sem contar maiúscula, acento e espaço a mais, só com a migração 78 |
| Esqueci a senha, 280 px | Os 2 links do código pediam rolagem | À vista, com e sem erro |
| Equipe, Convites, Acessos e planilhas | "Outro perfil" só no perfil escondido | "Perfil criado pela equipe" em todo perfil criado que o acesso não pode dar. O texto não separa o escondido dos outros |
| Sair | Um pedido ainda em andamento levava à frase "A sua sessão terminou" | A entrada abre limpa. A frase só aparece quando a sessão termina sozinha |
| Convite público, link da campanha | Mostrava o nome interno "Link da campanha" | O nome não aparece a quem se cadastra |
| Ver por dia e senha inicial, 280 px | A janela rolava de lado | Tudo cabe. O e-mail longo quebra depois do "@" |

## O que mudou com o ramo `fecho-b12`

No ar desde 28/12/2026, com a migração 77. A web nova atende o banco com 73 e com 77 migrações.

| Assunto | Antes | Com o ramo `fecho-b12` e a migração 77 |
|---|---|---|
| "Esqueci a senha" | A tela manda pedir uma senha nova à equipe | A pessoa recebe um código por e-mail e cria a senha. Com 73 migrações, a tela continua a mandar pedir à equipe |
| Conta criada e senha nova | Só quem criou a conta sabe | A pessoa recebe um aviso por e-mail, sem a senha. A janela da senha inicial diz se o aviso saiu |
| Buscador | As páginas podem aparecer no Google e no Bing | Toda resposta e toda página dizem `noindex, nofollow, noarchive` |
| Link no WhatsApp e em rede social | Sem figura | Figura da marca, título e texto, iguais em todo link. Nenhum nome de candidatura |
| Mensagem do final do link | "Este endereço já está em uso" | "Este final do link já está em uso" |
| Proposta e protótipo | Nome Multiplica | Nome MultipliqueAi no texto lido |

## O que mudou com o ramo `fecho-b11`

No ar desde 28/12/2026. Só a web e a publicação mudam. Não há migração.

| Assunto | Antes | Com o ramo `fecho-b11` |
|---|---|---|
| Nome | Multiplica | MultipliqueAi em toda tela, página, planilha e no aplicativo instalado. O nome mora em `web/js/config.js`, `NOME_PRODUTO` |
| Logo | Só o símbolo e o nome escrito na barra | O símbolo não muda. Entram a logo horizontal e a empilhada, em SVG, para os 2 temas |
| Link copiado, WhatsApp e QR | No endereço em que a pessoa está | Sempre em `https://multipliqueai.com.br`, também para quem está no endereço antigo |
| `www.multipliqueai.com.br` | Não existe | 301 para o principal, com o caminho e a consulta |
| Endereço antigo | Único endereço | Continua no ar, sem redirecionar. Link já enviado e aplicativo já instalado abrem como antes |
| Planilha baixada | `Multiplica-<nome>-<data>.csv` | `MultipliqueAi-<nome>-<data>.csv` |

A sessão, o tema e o aplicativo instalado pertencem ao endereço. No endereço novo, a pessoa entra e instala de novo.

Continuam com o nome antigo, porque a pessoa não os vê: o schema do banco, o Worker, o repositório, os cabeçalhos `X-Multiplica-*` e as chaves guardadas no navegador. Trocar as chaves tiraria a sessão e as preferências de quem já usa.

## O que mudou com o ramo `fecho-b10`

No ar desde 28/12/2026. Só a web muda. Não há migração. "Link" é o endereço inteiro. "Final do link" é o trecho que a pessoa pode mudar.

| Requisito | Antes | Com o ramo `fecho-b10` |
|---|---|---|
| RF-046 | Campo "Endereço do convite de candidatura", sem dizer para que serve | "Link para ligar candidaturas a esta Frente" (ou "a este Partido"), com o link pronto, calculado do nome. "Mudar o final do link" abre o campo |
| RF-042 | Campo "Endereço do convite" | "Link para as pessoas entrarem na rede desta candidatura", com o link pronto e o mesmo botão |
| RF-042 e RF-046 | O erro do endereço aparece no fim da janela | O erro também abre o campo "Final do link" e leva o foco a ele |
| RF-038 | "Endereço do convite" mostra só o trecho final | "Link de convite" mostra o link inteiro |
| RF-039 | "Endereço do convite da organização" | "Link de convite da organização". O campo aceita o link ou só o final dele |
| RF-025 e RF-036 | "Endereço", em Criar convite e na planilha de links | "Final do link" |

As mensagens "Este endereço já está em uso" e "Este endereço é reservado" mudam com a migração 74, do ramo `fecho-b12`.

## O que mudou com o ramo `fecho-b9`

No ar desde 28/12/2026, com a migração 73.

Publique a web antes de aplicar as migrações 67 a 73. A web nova atende o banco com 66 e com 73 migrações.

| Requisito | Antes | Com o ramo `fecho-b9` e a migração 73 |
|---|---|---|
| RF-002 | O convite pede endereço inteiro, data de nascimento e, se ligado, título de eleitor | Pede só o CEP e a declaração de 16 anos ou mais. Mostra o ano da eleição e o nome completo de quem concorre |
| RF-018 e RF-036 | A área de atuação é pedida e só aparece na ficha | Filtro nas 3 visões da Rede e coluna na planilha |
| RF-020 | População do Censo 2022 em 5.568 municípios e estimativa de 2025 em 3 | Estimativa do IBGE para 2026 nos 5.571 municípios, com o ano e a fonte na legenda. A troca anual é 1 comando |
| RF-023 | "Pediu para sair" fica no registro, e a pessoa continua a autorizar mensagens | A autorização sai na mesma gravação. Só a pessoa a devolve, pelo convite |
| RF-027 | Só o total de entradas de cada convite | Entradas divididas entre o link e o QR |
| RF-031 e RF-035 | Qualquer perfil com Equipe pode ver que a permissão financeira existe | Só o Acesso total dá a permissão. Ela não combina com área restrita. Quem não a tem não recebe sinal de que gastos existem |
| RF-037 | "pessoa fora da sua área" | "Pessoa de fora da sua área", como nas outras telas |

## O que mudou com o ramo `fecho-b8`

No ar desde 27/12/2026, com a migração 66.

| Requisito | Antes | Com o ramo `fecho-b8` e a migração 66 |
|---|---|---|
| RF-018 | No perfil preso à região, quem foi trazido por pessoa de fora conta no alto e não aparece na árvore | Aparece no grupo "Trazidas por pessoas de fora da sua área", com a contagem. Alto, soma dos ramos e Lista dão o mesmo total |
| RF-018 e RF-019 | "Quem trouxe:" sai sozinho quando quem trouxe está fora da área | "Pessoa de fora da sua área", na Lista, na ficha e nas planilhas de pessoas e de lideranças |
| RF-025 a RF-041 | Fora da Rede, os filtros ligados saem da tela estreita | Mesmo componente da Rede: ligados e "Limpar filtros" sempre à vista |

Com 50 a 65 migrações, a árvore não tem o grupo. Ela diz quantas pessoas não aparecem e aponta a Lista.

## O que muda com a migração 65

A web que a acompanha já está no ar.

| Requisito | Antes | Com a web da onda B7 e a migração 65 |
|---|---|---|
| RF-037 e RF-036 | O perfil restrito recebe, no Histórico e na planilha dele, o identificador de pessoa que saiu da área | A linha continua e diz "pessoa fora da sua área", sem nome e sem identificador |
| RF-033 e RF-036 | A planilha de cenários traz nome, tipo e datas, sem os números | 1 linha por número informado, com a medida, a cidade e a fonte |
| RF-035 | No celular, a tabela de pagamentos do gasto rola de lado | Em tela estreita, cada pagamento é um item de lista |
| RF-018 | No celular, os filtros ligados e "Limpar filtros" saem da tela | Ficam sempre à vista, inteiros, até a largura em que tudo cabe |
| Modo exemplo | O perfil preso à região vê a rede inteira | Vê só a região, com a regra do banco |

## O que muda com a migração 64

A web que a acompanha já está no ar.

| Requisito | Antes | Com a web da onda B6 e a migração 64 |
|---|---|---|
| RF-014 e RF-032 | "0,13 pessoas por dia" e "chega à meta no prazo", sem dizer quando | Dia, semana ou mês, em quantos dias a rede chega e, se passa do prazo, quantos dias depois e quantas pessoas faltam |
| RF-017 | A seleção continua depois de trocar o filtro, e a ação vale para quem não está à vista | A seleção acompanha a lista à vista |
| RF-019 e RF-023 | A Liderança recebe identificador de pessoa de fora da área. O perfil preso à região recebe identificador e nome | Nenhuma resposta traz pessoa de fora. O caminho começa no topo da área |
| RF-023 | Rede social sem conta mostra o rótulo sozinho | A linha não aparece |

## O que muda com as migrações 60 a 63

A web que as usa já está no ar. A tabela compara o banco de hoje com o banco depois delas.

| Requisito | Antes | Com as migrações 60 a 63 |
|---|---|---|
| RF-015 | "Chame N pessoas sem contato registrado" soma também quem não autorizou mensagens | Chamar e dar boas-vindas contam só quem autorizou, e a lista abre com as mesmas pessoas |
| RF-017 | A Lista não diz quem autorizou mensagens e não filtra | Aviso na linha, filtro "Autorização de mensagens" nas 3 visões e coluna na planilha |
| RF-023 | "Abrir no WhatsApp" aparece também para quem não autorizou | A ficha diz "Não autorizou mensagens" no lugar do botão, e o contato por mensagem é recusado |
| RF-032 | Nenhuma conta usa o prazo da meta | Hoje e Metas dizem quantas pessoas por dia precisam entrar, quantas entram e se o ritmo chega |
| RF-033 | Os valores já preenchidos não dizem que são só de partida | Cada um tem um "?" que diz isso. O corte das sobras cita a lei. O cenário de quociente guarda a fonte |
| RF-035 | A marca da prestação de contas só sai na planilha | A janela do gasto mostra e muda a marca, também depois da aprovação |

## O que muda com as migrações 56 a 59

A web que as usa já está no ar. A tabela compara o banco de hoje com o banco depois delas.

| Requisito | Antes | Com as migrações 56 a 59 |
|---|---|---|
| RF-020 | A taxa de Sorriso e de Nova Ubiratã (MT) usa a população do Censo, com a área que virou Boa Esperança do Norte | Usa a estimativa do IBGE para 2025. A tela diz a base |
| RF-022 | Nome ou cor de região fora da regra mostra um erro geral | O erro diz a regra e aparece no campo |
| RF-031 | A tela aceita nome de perfil de 2 a 60 caracteres, e o banco, de 3 a 40 | 1 regra só, de 3 a 40, escrita no campo |
| Todas as telas | O quadro sem permissão muda de uma tela para outra e às vezes oferece "Tentar de novo" | Carregando, vazio, erro e sem permissão usam o mesmo quadro. Sem permissão diz o que a pessoa não vê e a quem pedir |
| Todas as telas | O valor em reais pode quebrar entre "R$" e o número | O valor nunca quebra |

## O que muda com as migrações 51 a 55

A web que as usa já está no ar. A tabela compara o banco de hoje com o banco depois delas.

| Requisito | Antes | Com as migrações 51 a 55 |
|---|---|---|
| RF-015 | "Fazer agora" não traz os pedidos de acesso à equipe | Traz a quantidade de pedidos, e o botão abre a janela de aprovar |
| RF-016 | Com servidor lento, a janela tocada em Hoje pode abrir sobre a tela seguinte | A janela só abre se a pessoa continua na mesma tela |
| RF-020 | Boa Esperança do Norte (MT) não aparece no mapa | Aparece com forma e com a população estimada pelo IBGE para 2025. A tela diz a base |
| RF-025 | O banco aceita 7 palavras que a web não abre como convite | A web e o banco usam a mesma lista, de 50 palavras |
| RF-031 | Nome de perfil repetido mostra um erro geral. A tela não sabe se o perfil é preso à rede ou à região | O erro aparece no campo do nome. A tela esconde o botão que o banco recusaria |

## Requisitos não funcionais

| ID | Situação | Prova |
|---|---|---|
| RNF-001 | Atendido | Catálogo do banco: 0 de 42 tabelas com leitura para o público |
| RNF-002 | Atendido no ambiente local | Sonda: 1.769 chamadas, 0 vazamento |
| RNF-003 | Atendido | Prova t11: 68 casos |
| RNF-004 | Atendido | Provas t11 e t21 |
| RNF-005 | Atendido | Provas t3 e t28. Origem inventada recusada na produção em 26/12/2026 |
| RNF-006 | Atendido | Provas t9 e t28 |
| RNF-007 | Atendido | Prova t23: 399 casos |
| RNF-008 | Atendido | Provas t2 e t3 |
| RNF-009 | Atendido | Provas t4, t43, t46 e t49 e sonda |
| RNF-010 | Atendido | `numeros.py`: 538 conferências, 0 diferença |
| RNF-011 | Atendido | Navegador com a CSP: 2.338 casos, 0 violação |
| RNF-012 | Atendido | `larguras.py`: 6.104 medições em 17 tamanhos de tela, 0 problema |
| RNF-013 | Atendido | `contraste.py`: 568 pares, 0 abaixo do mínimo. `larguras.py`: 0 texto abaixo do mínimo no pior pixel. axe-core: 0 problema grave ou sério em 67 telas e janelas |
| RNF-014 | Atendido | PWABuilder: 0 erro e 0 aviso |
| RNF-015 | Atendido | Plano grátis da Cloudflare |
| RNF-016 | Atendido no computador de teste. Celular real a confirmar | `tempo.py` e `peso.py` |
| RNF-017 | Atendido | Provas t4 e t28 |
| RNF-018 | Atendido | `teste_efeitos` e `teste_fundo` |
| RNF-019 | Atendido | `formato.test.mjs`: 7 casos |
| RNF-023 | Atendido | `teste_janelas_a_vista` |
| RNF-024 | Atendido | `larguras.py` |
| RNF-025 | Atendido | `onda-b14.test.mjs`, `teste_efeitos` e `teste_fundo` |
| RNF-026 | Atendido. Cenários em 280 px, no ramo `fecho-b22` | `teste_janela_de_filtros`, `teste_gastos_equipe_celular`, `teste_filtros_em_toda_tela`, `teste_etiquetas_em_linha` e `teste_cenarios_celular` |
| RNF-027 | Atendido | `larguras.py` e `teste_tela_larga` |
| RNF-028 | Atendido | `teste_entrada_baixa` |
| RNF-029 | Atendido. De 490 a 599 px de altura, no ramo `fecho-b22` | `teste_hoje_inteira`, `teste_hoje_baixa` e `teste_faixa_com_nome_longo` |
| RNF-030 | Atendido | `teste_tabela_de_datas` |

## Pendências conhecidas

Lista em 31/12/2026. Quem resolve a pendência tira a linha daqui no mesmo commit.

### Espera a coordenação

| Nº | Pendência | Quem libera |
|---|---|---|
| 1 | Integrar o PR do ramo `fecho-b27` e publicar a web | Coordenação |
| 2 | Dizer a regra do ano para cargo de entidade, como conselho. Sem calendário definido, o banco usa o ano do dia | Coordenação |

### Espera o dono do produto

| Nº | Item | O que falta |
|---|---|---|
| 3 | Primeira Frente e a conta de 1 das pessoas que a administram | Confirmar os dados. Os nomes ficam no registro da operação, porque este repositório é público |
| 4 | E-mail do responsável pela primeira Frente | Informar o endereço para criar a conta |
| 5 | Texto de autorização do cadastro, na versão 2 | Validação por advogado eleitoral |
| 5a | Frase sobre o e-mail da conta no texto de privacidade: "O e-mail do seu login recebe só mensagens do sistema: o código para criar a senha e os avisos da sua conta." | Aprovar a frase e o lugar dela |
| 6 | Fim do endereço antigo | Dizer quando avisar as pessoas e quando passar a redirecionar |
| 7 | Confirmação do celular por SMS (RF-055) | Aprovar o custo por mensagem |
| 8 | Node 22 na máquina de publicação | Autorizar a instalação. Hoje ela usa Node 20, e o Wrangler fica em 4.86.0 |
| 9 | Lojas (RF-057): Google Play, US$ 25 uma vez; Microsoft Store, sem taxa; App Store, US$ 99 por ano | Aprovar o custo. Preços lidos em 23/12/2026 |
| 10 | Página de homologação | Decidir se entra |
| 11 | Origem de parte dos requisitos do documento 02 | Conferir os 15 requisitos revistos em 26/12/2026 |

### Defeitos abertos

| Nº | Defeito | Efeito |
|---|---|---|
| 13 | `equipe_mudar` e `gasto_incluir` devolvem o erro cru 22P02 quando o código de um registro não é um UUID | Nenhum pela tela, que só manda código vindo do banco |

### Limites aceitos

| Nº | Limite | Risco |
|---|---|---|
| 14 | Qualquer pessoa pode pedir código para o e-mail de outra. Desde a migração 87, esses pedidos não gastam o limite da pessoa. Quem pede de um aparelho novo divide o teto de 6 por dia com eles | Baixo: a pessoa pede do aparelho em que já entrou, e a equipe ainda gera senha nova |
| 14b | Desde a migração 90, tentativa de outra origem não gasta as 5 de quem pediu o código. Quem pede numa rede e digita o código em outra divide 5 tentativas com as outras origens | Baixo: a pessoa volta à rede de antes ou pede outro código |
| 14a | Devolução e marcação de spam não chegam ao banco. O serviço de envio as mostra no painel dele | Baixo: a situação "enviado" diz que o serviço aceitou, não que a pessoa leu |
| 15 | Quem envia um CPF já cadastrado recebe um link ligado à pessoa existente. Ele mostra só o nome do envio | Baixo |
| 16 | A prova local não passa pela Cloudflare nem tem a extensão `safeupdate` do Supabase | Diferença de ambiente |
| 17 | O código da seção Gastos pode ser lido neste repositório, que é público. No site, desde o ramo `fecho-b23`, o servidor só entrega esse código com uma autorização de 60 segundos, conferida no banco. Para os outros, o endereço não existe | Baixo: o código não traz dado, e o banco recusa a leitura a quem não tem a permissão |
| 17a | Com 500 linhas numa página só, a rolagem da lista cai para perto de 20 quadros por segundo na CPU 4 vezes mais lenta. Desenhar só as linhas à vista quebra o leitor de tela e a busca do navegador | Nenhum hoje: o banco manda páginas de 50 pessoas, que rolam acima de 100 quadros por segundo |

### Teste não iniciado

| Nº | Item |
|---|---|
| 18 | Android e iPhone reais, Safari e Firefox |
| 19 | Leitor de tela |

## Estruturas de dados

As tabelas e as funções estão em [05. Arquitetura da Solução](05-Arquitetura%20da%20Solução.md). Os formatos de entrada e de saída de cada função estão em `banco/LEIA-ME.md`.
