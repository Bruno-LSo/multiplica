# Especificação do Projeto

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 02. Especificação do Projeto | 3.4 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Origem dos 15 requisitos do protótipo conferida contra o protótipo, o plano de 06/12/2026 e a tela. Provas t33 a t36 na matriz |
| 1.2 | 26/12/2026 | Bruno-LSO | Prova t37 na matriz, em RF-022 e RF-031 |
| 1.3 | 26/12/2026 | Bruno-LSO | Contato só com quem autorizou mensagens, em RF-015 e RF-023; prazo da meta em RF-032; provas t40 a t42 |
| 1.4 | 27/12/2026 | Bruno-LSO | Provas t43 a t45 e grupos novos do navegador na matriz |
| 1.5 | 27/12/2026 | Bruno-LSO | Provas t46 a t48 e grupos novos do navegador na matriz |
| 1.6 | 27/12/2026 | Bruno-LSO | Provas t49 e t50 e grupos novos do navegador na matriz |
| 1.7 | 28/12/2026 | Bruno-LSO | Decisões de 27/12/2026: gastos só para quem tem a permissão (RF-035 e RNF-009), "Pediu para sair" (RF-023), base anual da população (RF-020), área de atuação (RF-018), entradas por link e por QR (RF-027) e campos do convite (RF-002). Provas t51 a t56 na matriz |
| 1.8 | 28/12/2026 | Bruno-LSO | "Final do link" no lugar de "endereço" em RF-025; grupo `link_pronto` na matriz |
| 1.9 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Domínio próprio (RF-056) entra no escopo; prova `onda-b11` na matriz |
| 2.0 | 28/12/2026 | Bruno-LSO | Requisitos RF-058 a RF-060 e RNF-020 a RNF-022: senha por código, aviso por e-mail, prévia do link e site fora dos buscadores |
| 2.1 | 29/12/2026 | Bruno-LSO | Requisito RNF-023: botão de gravar e erro sempre à vista na janela |
| 2.2 | 29/12/2026 | Bruno-LSO | RNF-012 de 280 a 5120 px. RNF-024 e RNF-025: tudo à vista e material de vidro num lugar só |
| 2.3 | 29/12/2026 | Bruno-LSO | RNF-026 e RNF-027: conteúdo à vista no celular e tela larga sem vazio |
| 2.4 | 30/12/2026 | Bruno-LSO | RNF-027 vale de 1366 px em diante. RNF-028 a RNF-030: entrada e convite sem rolar em tela baixa, Hoje inteira em 1920 × 1080 px e data em 1 linha |
| 2.5 | 30/12/2026 | Bruno-LSO | RF-061 a RF-063: ano da eleição pelo cargo, aviso do acesso novo e final do link que muda. RNF-022 com pedidos simultâneos e limite por origem |
| 2.6 | 30/12/2026 | Bruno-LSO | RNF-024, RNF-026 e RNF-029 com os limites da onda B18 |
| 2.7 | 30/12/2026 | Bruno-LSO | RF-064: mudar o ano da eleição. RNF-026 e RNF-029 com os limites da onda B19 |
| 2.8 | 30/12/2026 | Bruno-LSO | RF-035: os totais seguem o filtro. RF-061 e RF-064: a mesma faixa do ano. RNF-026 e RNF-029 com os limites da onda B20 |
| 2.9 | 30/12/2026 | Bruno-LSO | RNF-026 e RNF-029 com os limites da onda B21 |
| 3.0 | 31/12/2026 | Bruno-LSO | RF-033 com a fonte das sobras. RF-065: e-mails enviados. RNF-022, RNF-026 e RNF-029 com os limites da onda B22 |
| 3.1 | 31/12/2026 | Bruno-LSO | RF-035: o código da seção só sai do servidor com a permissão conferida. RF-058 com o limite de tentativas por origem. RF-065 na busca |
| 3.2 | 31/12/2026 | Bruno-LSO | RF-050 e RF-065 com todos os testes na matriz |
| 3.3 | 31/12/2026 | Bruno-LSO | Teste `ver_os_dias_vizinhos` na matriz, em RF-016 |
| 3.4 | 02/01/2027 | Bruno-LSO | RNF-031: entrada e convite no centro, sem rolar, em todo tamanho. Testes novos na matriz, em RF-051 |

Cada requisito tem origem com data. As decisões D1 a D26 são do plano da operação, de 06 e 07/12/2026. "Cérebro" é a coordenação técnica descrita em [03. Metodologia](03-Metodologia.md).

## Personas

As pessoas abaixo são fictícias. Elas representam os perfis reais do sistema.

| Persona | Perfil no sistema | O que faz | O que incomoda |
|---|---|---|---|
| Mari, 34 anos, comerciante | Apoiadora, pelo convite público. Não tem login | Abre o link no celular e se cadastra | Formulário longo e site pesado |
| Paula, 41 anos, líder de bairro | Liderança | Chama pessoas e acompanha a própria rede | Não saber quem ainda falta chamar |
| Lia, 38 anos, coordenadora | Acesso total da candidatura | Cuida da meta, da equipe e dos pedidos | Número diferente em cada tela |
| Tavinho, 45 anos, financeiro | Perfil criado pelo Acesso total, com a permissão financeira | Registra gastos e pagamentos | Ver o que não é do trabalho dele |
| Fernanda, 50 anos, direção partidária | Acesso total da organização, tipo Partido | Acompanha as candidaturas do partido | Juntar planilhas |
| Marta, 47 anos, articuladora | Acesso total da organização, tipo Frente | Apoia candidaturas de vários partidos | Aparecer sem querer |
| Ana, 36 anos, operação | Administradora da plataforma | Cria organizações e cuida dos acessos | Ver dado pessoal sem precisar |

### Perfis

| Perfil | Vê | Pode |
|---|---|---|
| Plataforma | Organizações, números e histórico. A ficha de apoiador, só onde também é membro | Criar organização, mudar situação, cuidar de acessos |
| Acesso total da organização | Tudo das candidaturas ligadas a ela | Criar e abrir candidatura, escolher o que aparece, criar perfis |
| Organização (só números) | Só os números de cada candidatura | Nada além de ver |
| Acesso total da candidatura | Tudo da candidatura | Tudo na candidatura |
| Liderança | A própria rede | Convidar, registrar contato e baixar a planilha da própria rede |
| Perfil criado | Os destinos marcados | O que a permissão marcada diz: ver dados pessoais, editar, financeiro |
| Apoiador | O convite e os próprios pedidos | Cadastrar, receber o link, parar as mensagens, apagar o cadastro |

O perfil criado pode ficar preso à própria rede ou a uma região. Ninguém dá a outro mais do que tem. Só o Acesso total dá a permissão financeira, e ela não combina com área restrita.

## Histórias de Usuários

| ID | Eu, como | Quero | Para | Requisitos |
|---|---|---|---|---|
| HU-01 | apoiador | me cadastrar em 1 minuto pelo link | entrar na rede de quem me chamou | RF-001, RF-002 |
| HU-02 | apoiador | receber o meu link no fim | chamar quem eu conheço | RF-003 |
| HU-03 | apoiador | escolher o que autorizo e poder sair | controlar os meus dados | RF-004, RF-006 |
| HU-04 | liderança | ver quem falta chamar | falar com cada um pelo WhatsApp | RF-015, RF-017, RF-023 |
| HU-05 | liderança | ver só a minha rede | acompanhar quem eu trouxe | RF-019 |
| HU-06 | coordenadora | ver a rede e a meta na primeira tela | saber o que fazer hoje | RF-014, RF-015, RF-032 |
| HU-07 | coordenadora | tocar em um número e abrir a lista | agir sobre as pessoas dele | RF-016, RF-018 |
| HU-08 | coordenadora | criar convites com nome para cada evento | saber qual trouxe mais gente | RF-025, RF-026, RF-027 |
| HU-09 | coordenadora | receber pedidos de acesso pelo link de equipe | montar a equipe sem digitar cada cadastro | RF-029, RF-030 |
| HU-10 | coordenadora | criar perfis sob medida | dar a cada um só o que precisa | RF-031 |
| HU-11 | coordenadora | atender pedidos de exclusão com prazo | cumprir a lei | RF-024 |
| HU-12 | financeiro | registrar gasto e pagamento | saber quanto falta pagar | RF-035 |
| HU-13 | coordenadora | comparar 2 cenários de votos | decidir onde trabalhar | RF-033, RF-034 |
| HU-14 | direção do Partido | ver os números de cada candidatura | acompanhar todas juntas | RF-040, RF-041 |
| HU-15 | responsável pela Frente | escolher se apareço ou não | apoiar sem me expor | RF-044, RF-045 |
| HU-16 | administradora da plataforma | criar a organização e o primeiro acesso | entregar o sistema pronto para uso | RF-046, RF-047, RF-048 |
| HU-17 | qualquer usuário | instalar no celular | abrir como aplicativo | RF-052, RF-053 |
| HU-18 | qualquer usuário | não gravar 2 vezes quando a rede cai | confiar no que está na tela | RF-054 |

## Requisitos

### Técnica de priorização

A prioridade segue 3 níveis:

- **Alta**: sem ele, a candidatura não usa o sistema, ou a lei não é cumprida.
- **Média**: melhora o trabalho, e há outro caminho enquanto falta.
- **Baixa**: pode esperar.

### Requisitos Funcionais

**Convite público**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-001 | Abrir o convite por um endereço curto, no formato `endereço/<slug>`, com quem chamou e a candidatura. | Alta | Bruno, 06/12/2026 (D2) e Cérebro, 06/12/2026 (D11) |
| RF-002 | Cadastrar o apoiador com nome completo, celular e cidade, e com os campos opcionais que a campanha ligou. Campo sem uso não é pedido nem guardado: do endereço, só o CEP; no lugar da data de nascimento, a declaração de 16 anos ou mais. | Alta | Bruno, 06/12/2026 (cadastro normalizado) e Cérebro, 27/12/2026 (campos sem uso) |
| RF-003 | Dar ao apoiador o link próprio no fim do cadastro, com WhatsApp, copiar e QR. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 4.1) |
| RF-004 | Registrar 1 autorização por finalidade, com a versão do texto, a data e o link de origem. | Alta | LGPD, art. 5º, e Resolução TSE nº 23.610/2019 |
| RF-005 | Não dizer a quem preenche se um celular, e-mail, CPF ou rede social de outra pessoa já está na rede. | Alta | Cérebro, 06/12/2026 (D13), e Cérebro, 24/12/2026 |
| RF-006 | Receber do titular o pedido de parar as mensagens ou de apagar o cadastro. | Alta | LGPD, art. 18, e Cérebro, 06/12/2026 (D14) |
| RF-007 | Mostrar no convite só o que a organização escolheu: a marca, o nome do responsável ou nada. | Alta | Bruno, 06/12/2026 (D21 e D23) |
| RF-008 | Mostrar página própria para endereço que não existe e para erro do servidor. | Média | Bruno, 23/12/2026 (visual novo) |

**Entrada e conta**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-009 | Entrar com e-mail e senha próprios da MultipliqueAi. | Alta | Bruno, 06/12/2026 (D17) |
| RF-010 | Obrigar a troca da senha inicial na primeira entrada. | Alta | Cérebro, 06/12/2026 (desenho do login) |
| RF-011 | Fazer esperar quem erra a senha 5 vezes seguidas, com a contagem na tela. | Alta | Cérebro, 06/12/2026 e Cérebro, 24/12/2026 |
| RF-012 | Escolher e trocar o acesso quando a conta tem mais de um. | Alta | Cérebro, 06/12/2026 (desenho do login) |
| RF-013 | Mudar o nome que aparece e a senha em Minha conta. | Média | Bruno, 06/12/2026 (D22) |
| RF-058 | Criar senha nova em "Esqueci a senha", com um código de 6 números enviado ao e-mail da conta. | Alta | Cérebro, 28/12/2026 (onda B12) |
| RF-059 | Avisar por e-mail quem ganhou conta ou senha nova. O e-mail não leva a senha, nem nome de candidatura, Frente ou partido. | Média | Cérebro, 28/12/2026 (onda B12) |
| RF-062 | Avisar por e-mail quem já tem conta e ganha outro acesso: o que ganhou, onde vale e o endereço de entrada. Sem senha e sem código. O lugar com exibição "Nada" não tem o nome citado. | Média | Cérebro, 30/12/2026 (onda B17) |

**Hoje**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-014 | Mostrar a rede, a meta, a previsão e o ritmo até o prazo na primeira tela. | Alta | Bruno, 23/12/2026 (4 destinos) |
| RF-015 | Mostrar até 3 ações em "Fazer agora", com o botão que resolve cada uma. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 4.3) |
| RF-016 | Abrir, em cada número, a lista que o compõe. | Alta | Bruno, 06/12/2026 (todo número abre os dados) |

**Rede**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-017 | Listar as pessoas da rede, com busca, filtros e páginas. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 3.7) |
| RF-018 | Aplicar os mesmos filtros na Lista, em Quem trouxe quem e no Mapa, inclusive o de área de atuação. | Alta | Bruno, 23/12/2026 (1 função por informação) e Cérebro, 27/12/2026 (área de atuação) |
| RF-019 | Mostrar quem trouxe quem, em árvore, da fonte inicial até cada pessoa. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 4.3) |
| RF-020 | Mostrar as pessoas por município no mapa, em 4 medidas. A taxa por 1.000 habitantes usa a estimativa anual mais recente do IBGE, a mesma em todos os municípios, até o próximo Censo. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026), com 5 medidas. As 4 de hoje: Cérebro, 06/12/2026 (tarefa das telas da candidatura). Base da população: Bruno, 27/12/2026 |
| RF-021 | Listar as lideranças em ordem de atividade. | Alta | Bruno, 23/12/2026 (revisão dos números) |
| RF-022 | Criar regiões e escolher os municípios de cada uma. | Média | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 3.7) |
| RF-023 | Abrir a ficha da pessoa, com quem a trouxe, as autorizações e os contatos, e agir nela. Só quem autorizou mensagens tem o botão do WhatsApp. "Pediu para sair" retira a autorização na mesma gravação. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026). Contatos feitos: Cérebro, 06/12/2026 (plano, seção 3.7) |
| RF-024 | Atender os pedidos de exclusão, com o prazo de 48 horas à vista. | Alta | LGPD, art. 18, e Cérebro, 06/12/2026 (D14) |

**Convites**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-025 | Criar convite com nome, final do link, dono e validade. | Alta | Cérebro, 06/12/2026 (D11) |
| RF-026 | Mudar, pausar e religar um convite. | Média | Bruno, 23/12/2026 (revisão das ações) |
| RF-027 | Mostrar as visitas e os cadastros de cada convite, por dia, com as entradas divididas entre o link e o QR. | Média | Cérebro, 24/12/2026 e 27/12/2026 (link e QR) |

**Gestão da candidatura**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-028 | Mostrar 1 cartão por assunto, com 1 número ou 1 situação. | Alta | Bruno, 23/12/2026 (4 destinos) |
| RF-029 | Incluir pessoa na equipe, mudar o acesso e gerar senha nova. | Alta | Bruno, 06/12/2026 (administrador cria os acessos) |
| RF-030 | Receber pelo link de equipe o pedido de acesso e aprovar ou recusar. | Alta | Cérebro, 24/12/2026 |
| RF-031 | Criar e mudar perfis, sem passar do próprio alcance. | Alta | Bruno, 06/12/2026 (administrador cria os perfis) e Cérebro, 24/12/2026 |
| RF-032 | Definir metas de pessoas para a candidatura, a região, a cidade ou a liderança, com prazo, e dizer se o ritmo chega à meta. | Média | Cérebro, 06/12/2026 (plano, seção 3.5). O protótipo só tinha 1 meta calculada |
| RF-033 | Calcular cenários de votos e comparar 2 de cada vez. As cadeiras seguem a Resolução TSE nº 23.677/2021, e a tela diz a fase de cada uma. | Média | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026). Comparar 2: Cérebro, 06/12/2026 (tarefa das telas de gestão). Sobras: Resolução TSE nº 23.677/2021, arts. 8º, 11 e 12-A (onda B22) |
| RF-034 | Registrar aliados, com a força do apoio. | Baixa | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 3.5) |
| RF-035 | Registrar gastos e pagamentos, e marcar o lançamento na prestação de contas. Quem registra não aprova. Só o Acesso total e o perfil que recebeu dele a permissão veem gastos. Os outros não recebem sinal de que a seção existe, nem o código dela. Com filtro ou busca, os 3 totais somam só os gastos à vista. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026). Quem registra não aprova: Cérebro, 06/12/2026 (plano, seção 3.5). O protótipo só avisava Só quem tem a permissão: Bruno, 27/12/2026. Totais: Cérebro, 30/12/2026 (onda B20). Código: Bruno, 31/12/2026 (onda B23) |
| RF-036 | Baixar planilhas do que o perfil vê, com registro no Histórico. | Média | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 3.7) |
| RF-037 | Mostrar quem fez o quê e quando. | Alta | Protótipo versão 9, 22/11/2026 (conferido em 26/12/2026) e Cérebro, 06/12/2026 (plano, seção 3.5) |
| RF-038 | Mudar o nome de exibição, o texto do convite, os campos opcionais e a situação da candidatura. | Alta | Cérebro, 06/12/2026 (plano, seção 3.2) e Cérebro, 06/12/2026 (texto do convite). No protótipo, Ajustes mudava só o cargo e os estados |
| RF-063 | Mudar o final do link da candidatura, da Frente e do Partido depois de criados. O link antigo continua a abrir o convite. | Alta | Cérebro, 30/12/2026 (onda B17) |
| RF-064 | Mudar o ano da eleição de uma candidatura que já existe, do ano de hoje a 8 anos à frente. Quem muda o cargo muda o ano. Trocar o cargo sugere o ano dele, e a pessoa decide. | Alta | Cérebro, 30/12/2026 (onda B19) |
| RF-039 | Ligar a candidatura a uma Frente ou a um Partido pelo convite da organização. | Média | Bruno, 06/12/2026 (D3) |

**Organização: Partido e Frente**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-040 | Mostrar as candidaturas da organização, com os mesmos números de cada uma. | Alta | Bruno, 06/12/2026 (D19) |
| RF-041 | Abrir a candidatura da organização e trabalhar nela. | Alta | Bruno, 06/12/2026 (D19) |
| RF-042 | Criar candidatura e o primeiro acesso dela. | Alta | Cérebro, 06/12/2026 (plano, seção 8.3). O protótipo só criava o primeiro acesso |
| RF-061 | Preencher o ano da eleição pelo cargo, com a próxima eleição dele. A tela mostra o ano e deixa trocar, do ano de hoje a 8 anos à frente. | Alta | Cérebro, 30/12/2026 (ondas B17 e B20) |
| RF-043 | Mudar partido, cargo, estado, município e número da candidatura, conforme o tipo da organização. | Média | Cérebro, 07/12/2026 (D25) |
| RF-044 | Escolher o que aparece da organização para os candidatos e no convite. | Alta | Bruno, 06/12/2026 (D21 e D23) |
| RF-045 | Não mostrar partido nem número no contexto da Frente, fora de Ajustes. | Alta | Bruno, 06/12/2026 (D3) e Cérebro, 24/12/2026 |

**Plataforma**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-046 | Criar Partido ou Frente, com o primeiro acesso, e mudar a situação. | Alta | Cérebro, 06/12/2026 (D16) |
| RF-047 | Incluir e tirar administradores da plataforma. O último não sai. | Alta | Cérebro, 06/12/2026 (D16) |
| RF-048 | Ver e mudar quem entra em cada organização e em cada candidatura. | Alta | Cérebro, 06/12/2026 (D16) |
| RF-049 | Mostrar o histórico da plataforma, sem o detalhe de onde o administrador não é membro. | Alta | Cérebro, 06/12/2026 (D16) |
| RF-065 | Mostrar ao dono da plataforma os e-mails enviados: tipo, situação, data e hora, com filtro por tipo e situação e 50 por página. Só leitura, com o endereço mascarado, sem o texto e sem o código. A busca abre a janela. | Média | Cérebro, 31/12/2026 (ondas B22 e B23) |

**Comum a todas as telas**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-050 | Achar tela, ação, pessoa e cidade numa busca só (Ctrl K). | Média | Bruno, 23/12/2026 (visual novo) |
| RF-051 | Escolher tema claro ou escuro. O claro é o padrão. | Média | Bruno, 23/12/2026 |
| RF-052 | Instalar como aplicativo no celular e no computador. | Alta | Bruno, 23/12/2026 |
| RF-053 | Mostrar tela própria sem internet, sem número guardado. | Média | Bruno, 23/12/2026 |
| RF-054 | Gravar 1 vez só, mesmo quando a rede cai e o navegador repete o envio. | Alta | Cérebro, 24/12/2026 |
| RF-056 | Usar domínio próprio: `multipliqueai.com.br` é o principal, o `www` leva a ele, e o endereço antigo continua. | Média | Bruno, 06/12/2026 (D2: domínio depois) e 28/12/2026 (domínio registrado) |
| RF-060 | Mostrar a mesma prévia, com a figura da marca, em todo link compartilhado, sem nome de candidatura. | Média | Cérebro, 28/12/2026 (onda B12) |

**Fora desta entrega**

| ID | Descrição | Prioridade | Origem |
|---|---|---|---|
| RF-055 | Confirmar o celular por SMS. | Baixa | Cérebro, 06/12/2026 (D9: fora por ter custo por mensagem) |
| RF-057 | Distribuir nas lojas Google Play, Microsoft Store e App Store. | Baixa | Bruno, 23/12/2026 (PWABuilder; loja depende de custo aprovado) |

A situação de cada um está em [07. Programação de Funcionalidades](07-Programação%20de%20Funcionalidades.md).

### Requisitos não Funcionais

| ID | Descrição | Prioridade | Origem | Como se mede |
|---|---|---|---|---|
| RNF-001 | A tela só fala com o banco por função. Nenhuma tabela abre para leitura direta | Alta | Cérebro, 06/12/2026 (D6) | 0 tabela com leitura liberada, no catálogo do banco |
| RNF-002 | A permissão é decidida no banco. A tela só esconde o que o banco recusa | Alta | Cérebro, 06/12/2026 (D6) | Sonda de cada função com cada perfil: 0 vazamento |
| RNF-003 | A senha tem de 10 a 72 caracteres, com letra e número, e fica em hash bcrypt | Alta | Cérebro, 06/12/2026 (desenho do login, D17) | Prova t11 |
| RNF-004 | A sessão vale 12 horas sem uso ou 7 dias, o que vier antes. O banco guarda só o hash do código | Alta | Cérebro, 06/12/2026 (desenho do login, D17) | Provas t11 e t21 |
| RNF-005 | As funções públicas têm limite de chamadas por origem em 10 minutos | Alta | Cérebro, 06/12/2026 | Provas t3 e t28 |
| RNF-006 | A exclusão pedida pelo titular tem prazo de 48 horas e apaga o dado que identifica | Alta | LGPD, art. 18, e Cérebro, 06/12/2026 (D14) | Provas t9 e t28 |
| RNF-007 | Quem não pode ver dado pessoal não recebe o dado em nenhuma resposta | Alta | LGPD e Cérebro, 24/12/2026 | Prova t23, permanente |
| RNF-008 | O CPF fica cifrado. A repetição é conferida pelo hash | Alta | LGPD e Cérebro, 06/12/2026 | Provas t2 e t3 |
| RNF-009 | Uma candidatura não vê a base de outra | Alta | Resolução TSE nº 23.610/2019, art. 31, e D5 | Prova t4 e sonda |
| RNF-010 | Cada número tem 1 conta só, e a lista dele tem o mesmo total | Alta | Bruno, 23/12/2026 | Provas t6, t14 e t22, e `numeros.py` |
| RNF-011 | A página recusa script de fora e script embutido sem hash | Alta | Bruno, 23/12/2026 (segurança) | Bateria com a CSP ligada: 0 violação |
| RNF-012 | As telas cabem de 280 a 5120 px, no celular deitado e no zoom de 200%, nos 2 temas | Alta | Bruno, 23/12/2026 e 28/12/2026 (onda B14) | `larguras.py`: 0 problema |
| RNF-013 | O texto tem contraste mínimo de 4,5:1, e o toque tem 44 px | Alta | Padrão de documentação do projeto e WCAG | `contraste.py` e `teste_acessibilidade` |
| RNF-014 | O aplicativo passa no PWABuilder sem erro | Alta | Bruno, 23/12/2026 | Relatório do PWABuilder |
| RNF-015 | A hospedagem não tem custo mensal | Alta | Bruno, 06/12/2026 (D2) | Plano grátis da Cloudflare |
| RNF-016 | A tela abre rápido em celular fraco | Alta | Bruno, 23/12/2026 (tempo) | `tempo.py`, `peso.py` e `fluidez.py` |
| RNF-017 | O Histórico só aceita inclusão. A única mudança é apagar o dado do titular que pediu exclusão | Alta | Cérebro, 06/12 e 24/12/2026 | Provas t4 e t28 |
| RNF-018 | Efeito visual só quando informa. Com "reduzir movimento", nada se mexe | Média | Bruno, 06/12/2026 (D4) e 23/12/2026 (visual) | `teste_efeitos` e `teste_fundo` |
| RNF-019 | Número, data e moeda saem no formato brasileiro, de 1 lugar só | Média | Bruno, 23/12/2026 | `formato.test.mjs` |
| RNF-020 | Nenhuma página entra em buscador | Alta | Cérebro, 28/12/2026 (onda B12) | `buscadores.test.mjs` e `conferir_rotas.mjs` |
| RNF-021 | A chave do envio de e-mail fica só no cofre do banco. Nenhuma função aberta a devolve | Alta | Cérebro, 28/12/2026 (onda B12) | Provas t57 e t58 |
| RNF-022 | O envio de e-mail tem limite: 3 por hora e 6 por dia para cada destinatário, e 80 por dia no total, também com pedidos simultâneos. Em "Esqueci a senha", cada origem pede até 2 códigos por hora e 3 por dia para o mesmo e-mail. O pedido de origem que nunca entrou na conta não gasta o limite da pessoa: as origens novas juntas têm teto de 6 por dia por conta | Alta | Cérebro, 28/12/2026 (onda B12), 30/12/2026 (onda B17) e 31/12/2026 (onda B22) | Provas t58, t63 e t71, `simultaneos.mjs` |
| RNF-023 | Em toda janela, o botão que grava e a mensagem de erro ficam à vista sem rolar, de 280 px de largura ao celular deitado | Alta | Bruno, 28/12/2026 (onda B13) | `navegador teste_janelas_a_vista` e `larguras.py` |
| RNF-024 | Nada se sobrepõe e nada some. Só o miolo da tela rola. O que não cabe desce de linha. Na entrada, nas senhas e no convite, nenhum elemento cobre outro, de 280 a 430 px de largura e de 400 a 844 px de altura | Alta | Bruno, 28/12/2026 (onda B14) | `larguras.py`, no início, no meio e no fim da rolagem, e `navegador teste_nada_cobre_*` |
| RNF-025 | O vidro tem 3 alturas, definidas num lugar só. O efeito não atrasa a leitura nem o toque | Alta | Bruno, 28/12/2026 (onda B14) | `onda-b14.test.mjs`, `teste_efeitos` e `fluidez.py` |
| RNF-026 | No celular, a lista, a árvore e o mapa ocupam 55% ou mais da altura do miolo em 390 × 844 px. Em 280 × 480 px, 2 pessoas inteiras ficam à vista. Vale também para a lista de Gastos e de Equipe, com 2 linhas inteiras. Abaixo de 600 px, todo cabeçalho tem o nome e até 2 linhas de controles, sem filtro ligado. Com 2 filtros ligados ou mais, as etiquetas ficam em 1 linha, e o cabeçalho tem até 3 linhas em 390 × 844 px. Em Cenários, o limite de 3 linhas vale também com 1 filtro, em 390, 360, 320 e 280 px de largura | Alta | Bruno, 28/12/2026 (ondas B15 e B19 a B22) | `teste_janela_de_filtros`, `teste_gastos_equipe_celular`, `teste_filtros_em_toda_tela`, `teste_etiquetas_em_linha` e `teste_cenarios_celular` |
| RNF-027 | Em tela de 1366 px ou mais, a maior faixa só com o fundo tem até 25% da altura do miolo. No bloco centrado, as 2 margens somam até 50% | Alta | Bruno, 28/12/2026 (ondas B15 e B16) | `larguras.py` e `teste_tela_larga` |
| RNF-028 | Em 280 × 480 e em 844 × 390 px, cada etapa de Entrar, das senhas e do convite mostra todos os campos e botões sem rolar | Alta | Bruno, 28/12/2026 (onda B16) | `teste_entrada_baixa` |
| RNF-029 | Em 1366 × 768 px e maiores, a Hoje cabe inteira, com letra de 12 px ou mais, também aberta pela organização, com nomes de 80 letras. A regra vale em toda largura a partir de 1366 px. Com 490 px de altura ou mais, se a tela não cabe, ela mostra cartões inteiros e um botão que diz o que há mais abaixo | Alta | Bruno, 28/12/2026 (ondas B16 e B18 a B22) | `teste_hoje_inteira`, `teste_hoje_baixa` e `teste_faixa_com_nome_longo` |
| RNF-030 | A data e a hora de uma tabela ficam em 1 linha, em toda largura | Média | Bruno, 28/12/2026 (onda B16) | `teste_tabela_de_datas` |
| RNF-031 | De 280 × 480 a 3840 × 2160 px, cada etapa de Entrar fica em 1 cartão no centro da tela, a até 2 px do centro, sem rolar e com letra de 11 px ou mais. O convite segue a mesma regra como abre, em cada passo e no fim | Alta | Bruno, 02/01/2027 (onda B27) | `teste_entrada_no_centro_claro`, `teste_entrada_no_centro_escuro`, `teste_convite_no_centro_celular`, `teste_convite_no_centro_mesa`, `teste_entrada_com_teclado` |

## Restrições

| ID | Restrição | Origem |
|---|---|---|
| R-01 | Site estático, em módulos do navegador, sem framework e sem etapa de build | Cérebro, 06/12/2026 |
| R-02 | Banco no schema `multiplica` de um projeto Supabase que tem outros schemas. Nada fora do schema muda | Bruno, 06/12/2026 (D1) |
| R-03 | Login próprio, sem usar o login do Supabase | Bruno, 06/12/2026 (D17) |
| R-04 | Escrita na produção só com o ok do dono do produto | Bruno, 06/12/2026 |
| R-05 | Custo novo só com aprovação expressa do dono do produto | Bruno, 06/12/2026 |
| R-06 | Produção só com login real, sem dado de demonstração | Bruno, 06/12/2026 (D18) |
| R-07 | Plano grátis da Cloudflare: 100.000 chamadas ao servidor de rotas por dia | Cloudflare, lido em 07/12/2026 |
| R-08 | Sem cópia de base entre candidaturas | Cérebro, 06/12/2026 (D12), e Resolução TSE nº 23.610/2019, art. 31 |
| R-09 | A web não atende banco com menos de 50 migrações | Cérebro, 24/12/2026 |

## Diagrama de Casos de Uso

```mermaid
flowchart LR
    AP((Apoiador))
    LI((Liderança))
    AT((Acesso total))
    PC((Perfil criado))
    OR((Partido ou Frente))
    PL((Plataforma))
    subgraph MultipliqueAi
        U1([UC-01 Entrar na rede pelo convite])
        U2([UC-02 Pedir para parar ou apagar])
        U3([UC-03 Entrar com login])
        U4([UC-04 Chamar quem falta])
        U5([UC-05 Criar e acompanhar convite])
        U6([UC-06 Ver a rede por filtro, árvore e mapa])
        U7([UC-07 Atender pedido de exclusão])
        U8([UC-08 Decidir pedido de acesso])
        U9([UC-09 Registrar gasto e pagamento])
        U10([UC-10 Comparar cenários])
        U11([UC-11 Abrir candidatura da organização])
        U12([UC-12 Criar organização e primeiro acesso])
    end
    AP --> U1 & U2
    LI --> U3 & U4 & U5 & U6
    AT --> U3 & U4 & U5 & U6 & U7 & U8 & U9 & U10
    PC --> U3
    PC -. conforme o perfil .-> U6 & U8 & U9
    OR --> U3 & U11
    PL --> U3 & U12
```

| ID | Caso de uso | Requisitos |
|---|---|---|
| UC-01 | Entrar na rede pelo convite | RF-001 a RF-005, RF-007 |
| UC-02 | Pedir para parar as mensagens ou apagar o cadastro | RF-006 |
| UC-03 | Entrar com login e escolher o acesso | RF-009 a RF-013, RF-058, RF-059 |
| UC-04 | Chamar quem falta | RF-015 a RF-017, RF-023 |
| UC-05 | Criar e acompanhar convite | RF-025 a RF-027 |
| UC-06 | Ver a rede por filtro, árvore e mapa | RF-017 a RF-022 |
| UC-07 | Atender pedido de exclusão | RF-024 |
| UC-08 | Decidir pedido de acesso | RF-029 a RF-031 |
| UC-09 | Registrar gasto e pagamento | RF-035 |
| UC-10 | Comparar cenários de votos | RF-033, RF-034 |
| UC-11 | Abrir candidatura da organização | RF-040 a RF-045 |
| UC-12 | Criar organização e primeiro acesso | RF-046 a RF-049, RF-065 |

### UC-01: entrar na rede pelo convite

| Item | Descrição |
|---|---|
| Ator | Apoiador, sem login |
| Antes | O link existe, está ativo e dentro da validade |
| Passos | 1. Abre o link. 2. Vê quem chamou e a candidatura. 3. Preenche nome, celular e cidade. 4. Marca as autorizações. 5. Toca em "Entrar na rede". 6. Recebe o próprio link |
| Alternativas | Link pausado, vencido ou inexistente: a tela avisa. Celular já cadastrado: o link só volta quando o primeiro nome também bate. Link de equipe: o cadastro vira também pedido de acesso |
| Depois | A pessoa está na rede, abaixo de quem a trouxe, com as autorizações registradas |

### UC-08: decidir pedido de acesso

| Item | Descrição |
|---|---|
| Ator | Acesso total, ou perfil criado com o destino Equipe e a permissão de editar |
| Antes | Alguém se cadastrou por um link de equipe |
| Passos | 1. Abre Gestão, Equipe. 2. Vê o pedido. 3. Confere o e-mail, o perfil e a região. 4. Aprova. 5. Copia a senha inicial, que aparece 1 vez |
| Alternativas | Recusa: o e-mail do pedido é apagado, e a pessoa pode pedir de novo. Perfil acima do próprio: o banco recusa |
| Depois | A pessoa entra com a senha inicial e troca a senha |

## Processos

### Processo 1: do convite à rede

```mermaid
sequenceDiagram
    actor A as Apoiador
    participant W as Servidor de rotas
    participant T as Página do convite
    participant B as Banco
    A->>W: abre endereço/slug
    W-->>A: página do convite
    T->>B: convite_abrir
    B-->>T: quem chamou, candidatura, textos
    A->>T: preenche e autoriza
    T->>B: convite_cadastrar, com 1 chave
    B->>B: normaliza, confere repetição, põe na rede
    B-->>T: link próprio
    T-->>A: WhatsApp, copiar e QR
```

### Processo 2: pedido do titular

```mermaid
flowchart LR
    A[Titular abre o próprio link] --> B[Meus dados]
    B --> C{O que quer?}
    C -->|parar mensagens| D[Autorização revogada na hora]
    C -->|apagar o cadastro| E[Pedido aberto, prazo de 48 horas]
    E --> F[Equipe vê em Fazer agora e na Rede]
    F --> G[Equipe atende]
    G --> H[Dado que identifica é apagado]
    H --> I[O lugar na rede continua, como Pessoa removida]
```

### Processo 3: pedido de acesso pelo link de equipe

```mermaid
flowchart LR
    A[Equipe cria link de equipe com 1 perfil] --> B[Pessoa se cadastra pelo link]
    B --> C[Entra na rede e abre 1 pedido]
    C --> D{Equipe decide}
    D -->|aprova| E[Conta criada, senha inicial aparece 1 vez]
    D -->|recusa| F[E-mail do pedido apagado]
    E --> G[Pessoa entra e troca a senha]
```

### Processo 4: gasto

```mermaid
flowchart LR
    A[Registrar o combinado] --> B{Outra pessoa aprova}
    B --> C[Registrar pagamentos]
    C --> D{Soma igual ao combinado?}
    D -->|não| C
    D -->|sim| E[A pagar: zero]
```

A soma dos pagamentos nunca passa do combinado. O banco recusa.

## Matriz de rastreabilidade

As provas `t1` a `t50` estão em [09. Registro de Testes de Integração](09-Registro%20de%20Testes%20de%20Integração.md). Os grupos do navegador têm o prefixo `teste_`, em `web/testes/navegador.py`. Cada linha traz até 5 provas do banco que chamam as funções do requisito.

| Requisito | Tela | Função do banco | Provas do banco | Grupos do navegador |
|---|---|---|---|---|
| RF-001 | Convite | `convite_abrir` | t3, t4, t5, t9, t12 | `convite`, `slug_inexistente`, `convite_cabe` |
| RF-002 | Convite | `convite_cadastrar`, `listas_cadastro`, `municipios_buscar` | t3, t4, t12, t23, t27, t54 | `convite`, `viacep_fora`, `acoes_convite`, `b9_telas` |
| RF-003 | Convite pronto | `convite_cadastrar` | t3, t4, t5, t9, t10 | `convite`, `acoes_convite` |
| RF-004 | Convite | `convite_abrir`, `convite_cadastrar` | t3, t4, t5, t9, t12 | `convite` |
| RF-005 | Convite | `convite_cadastrar` | t3, t4, t5, t9, t28 | `celular_repetido`, `convite_repetido` |
| RF-006 | Meus dados | `titular_pedir` | t4, t5, t6, t9, t28 | `meus_dados` |
| RF-007 | Convite | `convite_abrir` | t3, t4, t5, t9, t18 | `frente_e_nomeado`, `nada` |
| RF-008 | Página 404 e página de erro | não chama o banco | não se aplica | `paginas_de_erro` |
| RF-009 | Entrar | `entrar`, `sair`, `conta_minha` | t11, t12, t17, t23, t27 | `entrada` |
| RF-010 | Entrar | `senha_trocar`, `conta_minha` | t11, t17, t18, t19, t23 | `entrada`, `casca_primeiro_acesso` |
| RF-011 | Entrar | `entrar` | t8, t11, t12, t17, t28 | `espera_entrada` |
| RF-012 | Escolha do acesso | `meus_acessos` | t4, t5, t11, t12, t33 | `entrada`, `casca_equipe` |
| RF-013 | Minha conta | `conta_nome_mudar`, `senha_trocar` | t11, t17, t18, t19, t23 | `nome_exibicao` |
| RF-014 | Hoje | `inicio` | t4, t5, t6, t7, t8 | `inicio_total`, `hoje_meta`, `hoje_celular`, `frase_da_meta` |
| RF-015 | Hoje | `inicio` | t4, t6, t7, t33, t40 | `inicio_total`, `pedidos_em_hoje`, `mensagens` |
| RF-016 | Hoje | `inicio`, `pessoas_listar`, `metricas` | t4, t6, t14, t18, t21 | `inicio_total`, `numeros_e_rotulos`, `janela_atrasada`, `ver_os_dias_vizinhos` |
| RF-017 | Rede, Lista | `pessoas_listar` | t4, t5, t6, t8, t43 | `pessoas`, `rede_grande`, `selecao_a_vista` |
| RF-018 | Rede | `pessoas_listar`, `rede_abrir`, `rede_de_fora`, `mapa_dados` | t4, t5, t18, t22, t49, t54 | `rede_filtros`, `rede_contas_toques`, `rede_contas_lugar`, `rede_contas_mais`, `filtros_a_vista`, `filtros_iguais`, `arvore_inteira`, `quem_trouxe_de_fora`, `b9_telas`, `faixa_larga` |
| RF-019 | Rede, Quem trouxe quem | `rede_abrir` | t4, t5, t7, t22, t43 | `pessoas`, `rede_filtros` |
| RF-020 | Rede, Mapa | `mapa_dados`, `populacao_listar` | t4, t5, t6, t8, t18, t53 | `mapa`, `mapa_de_uma_pessoa`, `mapa_municipio_novo`, `b9_telas` |
| RF-021 | Rede, Lista, filtro Lideranças | `liderancas_listar`, `pessoas_listar` | t4, t22, t23, t25, t28 | `rede_lideres` |
| RF-022 | Rede, Mapa, janela Regiões | `regiao_listar`, `regiao_criar`, `regiao_mudar`, `regiao_municipio_incluir`, `regiao_municipio_tirar` | t5, t8, t14, t18, t34, t37 | `mapa`, `rede_janelas`, `erro_de_regiao` |
| RF-023 | Ficha | `pessoa_abrir`, `pessoa_acao`, `pessoa_trocar_indicador` | t4, t9, t12, t23, t43, t51 | `pessoas`, `trocar_celular`, `rede_janelas`, `redes_da_ficha`, `b9_telas` |
| RF-024 | Rede, Lista, Pedidos de exclusão | `titular_listar`, `titular_atender` | t5, t6, t9, t17, t23 | `pessoas`, `rede_perfis` |
| RF-025 | Convites | `link_criar`, `slug_livre`, `link_listar` | t5, t21, t23, t24, t33 | `convites`, `acoes_convites` |
| RF-026 | Convites | `link_mudar`, `link_desativar`, `link_reativar` | t15, t23, t24, t28 | `acoes_convites` |
| RF-027 | Convites, janela Convite por dia | `link_dias` | t23, t24, t25, t28, t54 | `acoes_convites`, `b9_telas` |
| RF-028 | Gestão | `gestao_resumo` | t23, t28, t29, t31 | `gestao_cartoes` |
| RF-029 | Equipe | `equipe_listar`, `equipe_incluir`, `equipe_mudar`, `equipe_senha_nova` | t4, t12, t17, t23, t24 | `equipe`, `acoes_equipe`, `senha_perdida` |
| RF-030 | Equipe, Pedidos de acesso | `equipe_pedido_listar`, `equipe_pedido_aprovar`, `equipe_pedido_recusar` | t23, t31 | `pedidos_acesso`, `convite_equipe` |
| RF-031 | Perfis | `perfil_listar`, `perfil_criar`, `perfil_mudar` | t4, t5, t12, t24, t33, t37, t52 | `equipe`, `perfil_repetido`, `perfil_recusado`, `perfil_sem_nomes`, `permissao_do_banco`, `perfil_com_gastos` |
| RF-032 | Metas | `meta_listar`, `meta_gravar`, `meta_tirar` | t14, t15, t16, t23, t40 | `ajustes`, `ritmo_e_fontes`, `frase_da_meta` |
| RF-033 | Cenários | `cenario_listar`, `cenario_gravar`, `cenario_tirar`, `cenario_calcular` | t5, t14, t15, t16, t23, t70 | `simular`, `simular_celular`, `sobras`, `acoes_cenarios`, `planilha_cenarios`, `onda-b22.test.mjs` |
| RF-034 | Aliados | `aliado_listar`, `aliado_gravar`, `aliado_tirar` | t5, t14, t15, t16, t23 | `simular`, `acoes_cenarios` |
| RF-035 | Gastos | `gasto_listar`, `gasto_incluir`, `gasto_mudar`, `gasto_aprovar`, `pagamento_incluir` | t4, t14, t23, t29, t40, t52, t73 | `gastos`, `totais_de_gastos`, `acoes_gastos`, `ritmo_e_fontes`, `pagamentos_no_celular`, `gastos_so_com_permissao`, `perfil_com_gastos` |
| RF-036 | Planilhas | `planilha`, `planilha_pagina`, `planilhas_contar` | t4, t23, t28, t29, t30 | `planilhas`, `rede_planilha`, `planilha_paginas`, `planilha_cenarios` |
| RF-037 | Histórico | `historico_listar` | t4, t5, t12, t43, t46, t52 | `historico`, `historico_cortado`, `historico_periodo` |
| RF-038 | Ajustes | `campanha_abrir`, `campanha_ajustar` | t5, t15, t18, t23, t24, t54 | `ajustes`, `acoes_ajustes`, `ajustes_280`, `link_pronto` |
| RF-039 | Frente | `organizacao_campanha_incluir`, `campanha_abrir` | t5, t18, t23, t24, t25 | `ajustes`, `acoes_ajustes`, `link_pronto` |
| RF-040 | Candidaturas | `organizacao_resumo` | t4, t5, t6, t8, t12 | `organizacoes`, `organizacao_d` |
| RF-041 | Candidaturas | `meus_acessos`, `organizacao_resumo` | t4, t5, t12, t18, t21 | `organizacoes`, `casca_organizacao` |
| RF-042 | Candidaturas, janela Nova candidatura | `organizacao_candidatura_criar` | t5, t12, t23 | `organizacao_d`, `acoes_organizacao`, `link_pronto` |
| RF-061 | Candidaturas, janela Nova candidatura | `organizacao_candidatura_criar`, `listas_cadastro` | t62, t68, t69 | `ano_e_final_do_link`, `onda-b17.test.mjs`, `onda-b20.test.mjs` |
| RF-043 | Candidaturas, janela Mudar dados | `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` | t5, t17, t18, t19, t23 | `mudar_dados` |
| RF-044 | Marca | `organizacao_ajustar`, `organizacao_resumo` | t4, t5, t6, t18, t23 | `nada`, `organizacao_d` |
| RF-045 | Todas as telas da Frente | `convite_abrir`, `inicio`, `organizacao_resumo` | t4, t5, t12, t18, t28 | `frente_e_nomeado`, `nada` |
| RF-046 | Organizações | `plataforma_resumo`, `plataforma_organizacao_criar`, `plataforma_organizacao_mudar` | t12, t18, t21, t23, t24 | `plataforma`, `acoes_plataforma`, `link_pronto` |
| RF-047 | Administradores | `plataforma_admin_incluir`, `plataforma_admin_tirar`, `plataforma_senha_nova`, `plataforma_planilha` | t12, t23, t24 | `plataforma`, `acoes_plataforma` |
| RF-048 | Acessos | `plataforma_acessos`, `plataforma_acesso_incluir`, `plataforma_acesso_tirar`, `plataforma_perfis` | t12, t15, t17, t21, t23, t61 | `plataforma`, `acoes_plataforma`, `perfis_do_lugar` |
| RF-049 | Histórico da plataforma | `plataforma_historico` | t12, t15, t17, t21, t23 | `plataforma` |
| RF-050 | Busca | `pessoas_listar`, `municipios_buscar` | t3, t4, t5, t12, t23 | `busca`, `busca_uma_janela` |
| RF-051 | Conta e Entrar | não chama o banco | não se aplica | `entrada`, `acessibilidade`, `tema_claro_de_partida` |
| RF-052 | Entrar e Conta | não chama o banco | não se aplica | bateria do aplicativo (`aplicativo.py`) |
| RF-053 | Sem conexão | não chama o banco | não se aplica | bateria do aplicativo (`aplicativo.py`) |
| RF-054 | Todas as que gravam | `gasto_incluir`, `convite_cadastrar`, `equipe_incluir` | t4, t12, t17, t23, t27 | `gravacao_atrasada`, `gravacao_sem_resposta`, `senha_perdida` |
| RF-058 | Entrar, Esqueci a senha | `senha_codigo_pedir`, `senha_codigo_usar` | t12, t37, t57, t71, t73 | `entrada` |
| RF-059 | Janela da senha inicial | as 9 que devolvem `senha_inicial` | t57, t58 | `onda-b12.test.mjs`, `equipe` |
| RF-062 | Janela que diz se o e-mail saiu | as 9 que criam conta ou acesso | t58, t63 | `onda-b17.test.mjs`, `ano_e_final_do_link` |
| RF-063 | Ajustes e Convites da organização, janela Mudar o final do link | `link_final_mudar` | t64 | `ano_e_final_do_link` |
| RF-064 | Candidaturas e Organizações, janela Mudar dados | `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar`, `plataforma_resumo` | t66 a t69 | `mudar_ano`, `onda-b19.test.mjs`, `onda-b20.test.mjs` |
| RF-065 | Gestão da plataforma, janela E-mails enviados | `plataforma_emails` | t23, t58, t71 | `emails_enviados`, `busca_abre_emails`, `onda-b22.test.mjs`, `onda-b24.test.mjs` |
| RF-060 | Convite e Entrar | não chama o banco | não se aplica | `buscadores.test.mjs`, `conferir_rotas.mjs` |
| RF-056 | Convite, Entrar e todas as que mostram o link | não chama o banco | não se aplica | `acoes_convites`, `rotas.test.mjs`, `onda-b11.test.mjs`, `conferir_rotas.mjs` |

As funções `regiao_mudar`, `regiao_municipio_incluir` e `regiao_municipio_tirar` ganharam prova própria em 26/12/2026, a t34.

## Gerenciamento de Projeto

### Gerenciamento de Tempo

Datas reais do `git log`. A pausa vai de 07/12 a 23/12/2026.

```mermaid
gantt
    title Etapas da MultipliqueAi
    dateFormat YYYY-MM-DD
    axisFormat %d/%m
    section Ideia
    Proposta e protótipo, versões 1 a 9 :done, 2026-11-19, 2026-11-23
    section Aplicação
    Banco, login e telas da candidatura :done, 2026-12-06, 2026-12-07
    Organização, plataforma e primeira publicação :done, 2026-12-07, 2026-12-08
    Pausa :crit, 2026-12-08, 2026-12-23
    section Visual e banco novos
    Visual, Rede, Convites, Gestão e aplicativo instalável :done, 2026-12-23, 2026-12-24
    Banco nas versões 6, 7 e 8 :done, 2026-12-24, 2026-12-25
    Números, limpeza e prova real :done, 2026-12-24, 2026-12-25
    Web no contrato da versão 8 :done, 2026-12-24, 2026-12-25
    Documentação 01 a 13 :done, 2026-12-24, 2026-12-25
    Migrações 31 a 50 na produção :done, 2026-12-25, 2026-12-26
    Web da versão 8 no ar :done, 2026-12-26, 2026-12-27
    Fecho do banco e da web :active, 2026-12-26, 2026-12-27
```

Sem data marcada: publicar o ramo `fecho-b9`, aplicar as migrações 67 a 73 e fazer a página de homologação.

### Gerenciamento de Equipe

| Frente | Responsável | Entrega |
|---|---|---|
| Produto e decisões | Bruno-LSO | Pedidos, aprovações e uso real |
| Coordenação, conferência e publicação | Bruno-LSO | Desenho, PR integrado, banco aplicado, web no ar |
| Banco | Bruno-LSO | Migrações, voltas, cargas e provas |
| Web | Bruno-LSO | Telas, componentes e testes de navegador |
| Documentação | Bruno-LSO | Documentos 01 a 13 |
