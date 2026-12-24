# Programação de Funcionalidades

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| Multiplica | 07. Programação de Funcionalidades | 1.0 | 24/12/2026 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |

## Como ler este documento

| Situação | O que quer dizer |
|---|---|
| No ar | O código está na versão publicada, e o banco de produção atende |
| No ar, com melhoria pronta | A função existe no ar. O PR 20 e as migrações 31 a 50 trazem uma versão melhor |
| Pronto, aguarda publicação | Só existe no PR 20 e nas migrações 31 a 50 |
| Não iniciado | Não há código |

"No ar" fala do código publicado. A conferência de cada perfil foi feita na prova real local, e não com dados de produção.

Os comandos da coluna "Como verificar" usam `web/testes/navegador.py` e `publicacao/testes/aplicativo.py`. Exemplo:

```
py -3.12 web/testes/paralelo.py navegador teste_convite teste_entrada
py -3.12 publicacao/testes/aplicativo.py instalar sem_rede
```

## Resumo em 24/12/2026

| Situação | Requisitos funcionais |
|---|---:|
| No ar | 41 |
| No ar, com melhoria pronta | 10 |
| Pronto, aguarda publicação | 3 |
| Não iniciado | 3 |
| Total | 57 |

## Requisitos funcionais

### Convite público

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-001 | Abrir o convite por um endereço curto, no formato `endereço/<slug>`, com quem chamou e a candidatura. | No ar | `web/js/convite.js`, `web/js/apresentacao.js` | `navegador teste_convite teste_slug_inexistente teste_convite_cabe` |
| RF-002 | Cadastrar o apoiador com nome completo, celular e cidade, e com os campos opcionais que a campanha ligou. | No ar | `web/js/convite.js`, `web/js/campos/`, `web/js/regras.js` | `navegador teste_convite teste_viacep_fora teste_acoes_convite` |
| RF-003 | Dar ao apoiador o link próprio no fim do cadastro, com WhatsApp, copiar e QR. | No ar | `web/js/convite.js`, `web/js/componentes/acoes-link.js`, `web/js/componentes/qr.js` | `navegador teste_convite teste_acoes_convite` |
| RF-004 | Registrar 1 autorização por finalidade, com a versão do texto, a data e o link de origem. | No ar | `web/js/convite.js` | `navegador teste_convite` |
| RF-005 | Não dizer a quem preenche se um celular, e-mail, CPF ou rede social de outra pessoa já está na rede. | No ar, com melhoria pronta | `web/js/convite.js` | `navegador teste_celular_repetido teste_convite_repetido` |
| RF-006 | Receber do titular o pedido de parar as mensagens ou de apagar o cadastro. | No ar | `web/js/convite.js` | `navegador teste_meus_dados` |
| RF-007 | Mostrar no convite só o que a organização escolheu: a marca, o nome do responsável ou nada. | No ar | `web/js/apresentacao.js` | `navegador teste_frente_e_nomeado teste_nada` |
| RF-008 | Mostrar página própria para endereço que não existe e para erro do servidor. | No ar | `publicacao/paginas/`, `publicacao/rotas.mjs` | `navegador teste_paginas_de_erro` |

### Entrada e conta

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-009 | Entrar com e-mail e senha próprios da Multiplica. | No ar | `web/js/entrar.js`, `web/js/dados.js` | `navegador teste_entrada` |
| RF-010 | Obrigar a troca da senha inicial na primeira entrada. | No ar | `web/js/entrar.js`, `web/js/componentes/senha.js` | `navegador teste_entrada teste_casca_primeiro_acesso` |
| RF-011 | Fazer esperar quem erra a senha 5 vezes seguidas, com a contagem na tela. | No ar, com melhoria pronta | `web/js/componentes/espera.js` | `navegador teste_espera_entrada` |
| RF-012 | Escolher e trocar o acesso quando a conta tem mais de um. | No ar | `web/js/componentes/escolha-acesso.js`, `web/js/app.js` | `navegador teste_entrada teste_casca_equipe` |
| RF-013 | Mudar o nome que aparece e a senha em Minha conta. | No ar | `web/js/telas/conta.js` | `navegador teste_nome_exibicao` |

### Hoje

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-014 | Mostrar a rede, a meta e a previsão na primeira tela. | No ar | `web/js/telas/inicio.js`, `web/js/componentes/numero.js` | `navegador teste_inicio_total teste_hoje_meta teste_hoje_celular` |
| RF-015 | Mostrar até 3 ações em "Fazer agora", com o botão que resolve cada uma. | No ar | `web/js/telas/inicio.js` | `navegador teste_inicio_total` |
| RF-016 | Abrir, em cada número, a lista que o compõe. | No ar | `web/js/telas/abrir-lista.js`, `web/js/componentes/numero.js` | `navegador teste_inicio_total teste_numeros_e_rotulos` |

### Rede

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-017 | Listar as pessoas da rede, com busca, filtros e páginas. | No ar | `web/js/telas/pessoas.js`, `web/js/telas/lista-pessoas.js` | `navegador teste_pessoas teste_rede_grande` |
| RF-018 | Aplicar os mesmos filtros na Lista, em Quem trouxe quem e no Mapa. | No ar, com melhoria pronta | `web/js/telas/rede.js`, `web/js/telas/rede-estado.js`, `web/js/telas/filtros.js`, `web/js/telas/mais-filtros.js` | `navegador teste_rede_filtros teste_rede_contas_toques teste_rede_contas_lugar teste_rede_contas_mais` |
| RF-019 | Mostrar quem trouxe quem, em árvore, da fonte inicial até cada pessoa. | No ar | `web/js/telas/arvore.js` | `navegador teste_pessoas teste_rede_filtros` |
| RF-020 | Mostrar as pessoas por município no mapa, em 4 medidas. | No ar | `web/js/telas/mapa.js`, `web/js/telas/geo.js` | `navegador teste_mapa teste_mapa_de_uma_pessoa` |
| RF-021 | Listar as lideranças em ordem de atividade. | No ar, com melhoria pronta | `web/js/telas/liderancas.js` | `navegador teste_rede_lideres` |
| RF-022 | Criar regiões e escolher os municípios de cada uma. | No ar | `web/js/telas/regioes.js` | `navegador teste_mapa teste_rede_janelas` |
| RF-023 | Abrir a ficha da pessoa, com quem a trouxe, as autorizações e os contatos, e agir nela. | No ar | `web/js/telas/ficha.js`, `web/js/telas/escolher-pessoa.js` | `navegador teste_pessoas teste_trocar_celular teste_rede_janelas` |
| RF-024 | Atender os pedidos de exclusão, com o prazo de 48 horas à vista. | No ar | `web/js/telas/pessoas.js` | `navegador teste_pessoas teste_rede_perfis` |

### Convites

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-025 | Criar convite com nome, endereço, dono e validade. | No ar | `web/js/telas/convites.js`, `web/js/componentes/slug-do-nome.js` | `navegador teste_convites teste_acoes_convites` |
| RF-026 | Mudar, pausar e religar um convite. | No ar, com melhoria pronta | `web/js/telas/convites.js` | `navegador teste_acoes_convites` |
| RF-027 | Mostrar as visitas e os cadastros de cada convite, por dia. | Pronto, aguarda publicação | `web/js/telas/convites.js` | `navegador teste_acoes_convites` |

### Gestão da candidatura

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-028 | Mostrar 1 cartão por assunto, com 1 número ou 1 situação. | No ar, com melhoria pronta | `web/js/telas/gestao.js` | `navegador teste_gestao_cartoes` |
| RF-029 | Incluir pessoa na equipe, mudar o acesso e gerar senha nova. | No ar | `web/js/telas/equipe.js`, `web/js/componentes/senha-inicial.js` | `navegador teste_equipe teste_acoes_equipe teste_senha_perdida` |
| RF-030 | Receber pelo link de equipe o pedido de acesso e aprovar ou recusar. | Pronto, aguarda publicação | `web/js/telas/equipe.js`, `web/js/convite.js` | `navegador teste_pedidos_acesso teste_convite_equipe` |
| RF-031 | Criar e mudar perfis, sem passar do próprio alcance. | No ar, com melhoria pronta | `web/js/telas/equipe.js`, `web/js/permissoes.js` | `navegador teste_equipe teste_perfil_recusado teste_perfil_sem_nomes teste_permissao_do_banco` |
| RF-032 | Definir metas de pessoas para a candidatura, a região, a cidade ou a liderança. | No ar | `web/js/telas/metas.js` | `navegador teste_ajustes` |
| RF-033 | Calcular cenários de votos e comparar 2 de cada vez. | No ar | `web/js/telas/simular.js` | `navegador teste_simular teste_simular_celular teste_acoes_cenarios` |
| RF-034 | Registrar aliados, com a força do apoio. | No ar | `web/js/telas/aliados.js` | `navegador teste_simular teste_acoes_cenarios` |
| RF-035 | Registrar gastos e pagamentos. Quem registra não aprova. | No ar | `web/js/telas/gastos.js`, `web/js/campos/dinheiro.js` | `navegador teste_gastos teste_acoes_gastos` |
| RF-036 | Baixar planilhas do que o perfil vê, com registro no Histórico. | No ar, com melhoria pronta | `web/js/telas/planilhas.js`, `web/js/telas/baixar-lista.js`, `web/js/csv.js` | `navegador teste_planilhas teste_rede_planilha teste_planilha_paginas` |
| RF-037 | Mostrar quem fez o quê e quando. | No ar | `web/js/telas/historico.js` | `navegador teste_historico teste_historico_cortado teste_historico_periodo` |
| RF-038 | Mudar o nome de exibição, o texto do convite, os campos opcionais e a situação da candidatura. | No ar | `web/js/telas/ajustes.js`, `web/js/componentes/previa.js` | `navegador teste_ajustes teste_acoes_ajustes` |
| RF-039 | Ligar a candidatura a uma Frente ou a um Partido pelo convite da organização. | No ar, com melhoria pronta | `web/js/telas/ajustes.js` | `navegador teste_ajustes teste_acoes_ajustes` |

### Organização: Partido e Frente

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-040 | Mostrar as candidaturas da organização, com os mesmos números de cada uma. | No ar | `web/js/telas/organizacao.js` | `navegador teste_organizacoes teste_organizacao_d` |
| RF-041 | Abrir a candidatura da organização e trabalhar nela. | No ar | `web/js/telas/organizacao.js`, `web/js/app.js` | `navegador teste_organizacoes teste_casca_organizacao` |
| RF-042 | Criar candidatura e o primeiro acesso dela. | No ar | `web/js/telas/organizacao.js`, `web/js/campos/candidatura.js` | `navegador teste_organizacao_d teste_acoes_organizacao` |
| RF-043 | Mudar partido, cargo, estado, município e número da candidatura, conforme o tipo da organização. | No ar | `web/js/telas/mudar-dados.js`, `web/js/campos/candidatura.js` | `navegador teste_mudar_dados` |
| RF-044 | Escolher o que aparece da organização para os candidatos e no convite. | No ar | `web/js/telas/organizacao.js`, `web/js/exibicao.js` | `navegador teste_nada teste_organizacao_d` |
| RF-045 | Não mostrar partido nem número no contexto da Frente, fora de Ajustes. | No ar, com melhoria pronta | `web/js/apresentacao.js` | `navegador teste_frente_e_nomeado teste_nada` |

### Plataforma

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-046 | Criar Partido ou Frente, com o primeiro acesso, e mudar a situação. | No ar | `web/js/telas/plataforma.js` | `navegador teste_plataforma teste_acoes_plataforma` |
| RF-047 | Incluir e tirar administradores da plataforma. O último não sai. | No ar | `web/js/telas/plataforma.js` | `navegador teste_plataforma teste_acoes_plataforma` |
| RF-048 | Ver e mudar quem entra em cada organização e em cada candidatura. | No ar | `web/js/telas/plataforma.js` | `navegador teste_plataforma teste_acoes_plataforma` |
| RF-049 | Mostrar o histórico da plataforma, sem o detalhe de onde o administrador não é membro. | No ar | `web/js/telas/plataforma.js`, `web/js/telas/historico.js` | `navegador teste_plataforma` |

### Comum a todas as telas

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-050 | Achar tela, ação, pessoa e cidade numa busca só (Ctrl K). | No ar | `web/js/componentes/busca.js`, `web/js/rotas-app.js` | `navegador teste_busca` |
| RF-051 | Escolher tema claro ou escuro. O claro é o padrão. | No ar | `web/js/componentes/tema.js`, `web/css/tokens.css` | `navegador teste_entrada teste_acessibilidade` |
| RF-052 | Instalar como aplicativo no celular e no computador. | No ar | `web/manifest.webmanifest`, `web/sw.js`, `web/js/servico.js`, `web/js/componentes/instalar.js` | `aplicativo.py` |
| RF-053 | Mostrar tela própria sem internet, sem número guardado. | No ar | `web/app/sem-conexao.html`, `web/js/sem-conexao.js`, `web/sw.js` | `aplicativo.py` |
| RF-054 | Gravar 1 vez só, mesmo quando a rede cai e o navegador repete o envio. | Pronto, aguarda publicação | `web/js/rpc.js`, `web/js/gravacao.js`, `web/js/componentes/gravar.js` | `navegador teste_gravacao_atrasada teste_gravacao_sem_resposta teste_senha_perdida` |

### Fora desta entrega

| Requisito | O que faz | Situação | Arquivos | Como verificar |
|---|---|---|---|---|
| RF-055 | Confirmar o celular por SMS. | Não iniciado | nenhum | não se aplica |
| RF-056 | Usar domínio próprio. | Não iniciado | nenhum | não se aplica |
| RF-057 | Distribuir nas lojas Google Play, Microsoft Store e App Store. | Não iniciado | nenhum | não se aplica |

## O que muda com a versão 8

| Requisito | No ar hoje | Com o PR 20 e as migrações 31 a 50 |
|---|---|---|
| RF-005 | O banco devolve códigos próprios para e-mail, CPF e rede social repetidos | O convite não confirma nenhum dado de outra pessoa |
| RF-011 | A espera é da conta | A espera é do par origem e e-mail, com contagem na tela |
| RF-018 | Parte dos filtros não vale no Mapa nem na árvore | O mesmo filtro vale nas 3 visões |
| RF-021 | A lista é montada com mais de 1 chamada | 1 chamada, em ordem de atividade |
| RF-026 | Pausar e religar | Também mudar nome, dono e validade |
| RF-028 | 8 chamadas ao banco para abrir a Gestão | 1 chamada |
| RF-031 | Parte das áreas só abre para o Acesso total | O perfil criado abre o que a permissão marca, com teto |
| RF-036 | A planilha vem inteira, em 1 resposta | Páginas de 10.000 linhas, com progresso e "Cancelar" |
| RF-039 | Convite vencido ainda liga a candidatura | O banco confere o prazo do convite e se a organização está ativa |
| RF-045 | Partido e número somem pelo contexto do link | Somem também quando a candidatura tem Frente ativa. Aparecem só em Ajustes |

## Requisitos não funcionais

| ID | Situação | Prova |
|---|---|---|
| RNF-001 | Atendido | Catálogo do banco: 0 de 42 tabelas com leitura para o público |
| RNF-002 | Atendido no ambiente local | Sonda: 1.769 chamadas, 0 vazamento |
| RNF-003 | Atendido | Prova t11: 68 casos |
| RNF-004 | Atendido | Provas t11 e t21 |
| RNF-005 | Atendido. A prova da origem em produção está a confirmar | Provas t3 e t28 |
| RNF-006 | Atendido | Provas t9 e t28 |
| RNF-007 | Pronto, aguarda publicação | Prova t23: 387 casos |
| RNF-008 | Atendido | Provas t2 e t3 |
| RNF-009 | Atendido | Prova t4 e sonda |
| RNF-010 | Pronto, aguarda publicação | `numeros.py`: 510 conferências, 0 diferença |
| RNF-011 | Atendido | Navegador com a CSP: 1.262 casos, 0 violação |
| RNF-012 | Atendido | `larguras.py`: 2.016 telas, 0 problema |
| RNF-013 | Atendido | `contraste.py`: 504 pares, 0 abaixo do mínimo |
| RNF-014 | Atendido | PWABuilder: 0 erro e 0 aviso |
| RNF-015 | Atendido | Plano grátis da Cloudflare |
| RNF-016 | Atendido no computador de teste. Celular real a confirmar | `tempo.py` e `peso.py` |
| RNF-017 | Atendido | Provas t4 e t28 |
| RNF-018 | Atendido | `teste_efeitos` e `teste_fundo` |
| RNF-019 | Atendido | `formato.test.mjs`: 7 casos |

## Pendências conhecidas

Lista em 24/12/2026. Quem resolve a pendência tira a linha daqui no mesmo commit.

### Para publicar a versão 8

| Nº | Pendência | Quem libera |
|---|---|---|
| 1 | Aplicar as migrações 31 a 50 na produção. Elas foram ensaiadas em transação desfeita | Dono do produto |
| 2 | Integrar e publicar o PR 20, depois das migrações | Coordenação |
| 3 | Provar em produção que uma origem inventada em `cf-connecting-ip` não vale | Coordenação |

### Defeitos abertos

| Nº | Defeito | Efeito |
|---|---|---|
| 4 | `perfil_criar` com nome repetido devolve o erro cru 23505 | A tela não explica o que houve |
| 5 | `inicio` não traz os pedidos de acesso em "Fazer agora" | A equipe só vê o pedido em Gestão e em Equipe |
| 6 | `meus_acessos` não diz se o perfil é preso à rede ou à região, nem se tem financeiro | A tela mostra botão que o banco recusa |
| 7 | Com servidor lento, a ficha tocada em Hoje pode abrir sobre a tela seguinte | A janela aparece fora de lugar |
| 8 | 7 palavras estão reservadas só na web: 404, erro, exemplo, ferramentas, fontes, publicacao e testes | O banco aceita um convite que a web não abre |

### Limites aceitos

| Nº | Limite | Risco |
|---|---|---|
| 9 | "Esqueci a senha" não tem autoatendimento. A pessoa pede senha nova à equipe | Depende de alguém da equipe |
| 10 | Quem envia um CPF já cadastrado recebe um link ligado à pessoa existente. Ele mostra só o nome do envio | Baixo |
| 11 | A prova local não passa pela Cloudflare nem tem a extensão `safeupdate` do Supabase | Diferença de ambiente |
| 12 | A máquina de publicação usa Node 20, e o Wrangler fica em 4.86.0 | Subir os 2 juntos, com Node 22 |
| 13 | Boa Esperança do Norte (MT) está na lista de cidades, mas não tem malha nem população | O mapa não desenha esse município |

### Não iniciado ou a confirmar

| Nº | Item | Situação |
|---|---|---|
| 14 | Teste em Android e iPhone reais, Safari e Firefox | Não iniciado |
| 15 | Teste com leitor de tela | Não iniciado |
| 16 | Página de homologação | Não iniciada |
| 17 | Validação do texto de autorização por advogado eleitoral | A confirmar |
| 18 | Confirmação do celular por SMS (RF-055) | Não iniciada. Tem custo por mensagem |
| 19 | Domínio próprio (RF-056) | Não iniciado |
| 20 | Lojas (RF-057): Google Play, US$ 25 uma vez; Microsoft Store, sem taxa; App Store, US$ 99 por ano | Não iniciado. Preços lidos em 23/12/2026 |

## Estruturas de dados

As tabelas e as funções estão em [05. Arquitetura da Solução](05-Arquitetura%20da%20Solução.md). Os formatos de entrada e de saída de cada função estão em `banco/LEIA-ME.md`.
