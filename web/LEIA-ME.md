# MultipliqueAi: base da web

Site estático em módulos ES, sem framework e sem build. Autor: Bruno-LSO.

## Páginas

| Página | Para quê |
|---|---|
| `convite.html` | Link de convite em 1 tela e a tela Meus dados (pedido do titular). Em produção, `endereco/<slug>`. Em teste local, `convite.html?c=<slug>`. |
| `app/entrar.html` | Login próprio: e-mail e senha, "Manter neste aparelho", troca obrigatória da senha inicial, "Esqueci a senha" por código (`js/componentes/senha-codigo.js`) e escolha do acesso numa janela no centro. |
| `app/app.html` | Casca do app com até 4 destinos. Candidatura: Hoje, Rede, Convites e Gestão. Liderança: Hoje, Rede (só a rede dela) e Convites. Organização: Candidaturas, Convites e Gestão. Plataforma: Organizações e Gestão. A busca (Ctrl K) e a conta ficam no topo. |
| `app/sem-conexao.html` | Tela do aplicativo sem internet, com "Tentar de novo". Não mostra número guardado. |

## Casca do app

`js/rotas-app.js` é o mapa: destinos da barra, visões da Rede, cartões de Gestão, ações da busca e endereços antigos. Quem vê o quê vem de `destinos`, em `meus_acessos`. O mapa só diz qual destino do banco abre cada tela.

- **Rolagem**: a página não rola. Só o miolo rola (`.conteudo`, `.rede-miolo` ou o corpo da janela). Topo, barra, avisos e barra de seleção têm linha própria e não cobrem o conteúdo.
- **Barra**: no topo, a partir de 900 px e no celular deitado. Nos outros casos, no rodapé.
- **Hoje** (`#/hoje`): a rede e a meta, Fazer agora, os outros números de `inicio`, todos à vista, entradas por dia, quem entrou agora e as fontes que mais cresceram.
- **Rede** (`#/rede?visao=`): 1 cabeçalho fixo e 3 visões, `lista`, `rede` (Quem trouxe quem) e `mapa`, com os mesmos filtros. Detalhe em "Tela Rede".
- **Convites** (`#/convites`): 1 tela com o cabeçalho fixo. Detalhe em "Convites por dentro".
- **Gestão** (`#/gestao`): 1 cartão por assunto, com 1 número ou 1 situação. Candidatura: Equipe, Perfis, Metas, Cenários, Aliados, Planilhas, Histórico, Ajustes e Frente. O acesso com a permissão financeira tem também Gastos. Organização: Acessos, Perfis, Marca e Histórico. Plataforma: Administradores, Acessos e Histórico. Cada assunto tem endereço próprio e "Voltar para Gestão". Detalhe em "Gestão por dentro". A Liderança não tem Gestão: Planilhas fica no fim da Lista. Planilhas traz só as que não têm lista própria: pessoas e lideranças saem da Rede. O perfil que não abre a Lista continua com as 2 em Planilhas.
- **Conta**: o botão com o nome abre Minha conta, tema, Trocar de acesso, Instalar o aplicativo (só quando o navegador deixa) e Sair.
- **Busca** (`js/componentes/busca.js`): telas, visões, ações, pessoas e cidades. Pessoa só aparece para quem abre a Lista. Cidade vem da lista de municípios do filtro e abre a Rede com ele; a malha do mapa não é baixada. A ação abre a tela e aciona o botão com o `data-acao` dela.
- **Endereços antigos**: `#/inicio`, `#/pessoas`, `#/minha_rede` e `#/mapa` abrem o lugar novo, com os parâmetros. Na Rede, `visao=liderancas`, `visao=pedidos`, `visao=regioes`, `pessoa=` e `indicador=` viram o filtro ou a janela de hoje.

## Convite

`js/convite.js` é 1 tela: quem chamou, nome, celular, cidade, autorizações e 1 botão. Quando o cadastro não cabe inteiro, e sempre em tela com até 560 px de altura, ele vem em passos (`componentes/passos.js`, baixado só nesse caso). "Mais sobre você" fica recolhido e guarda como a pessoa quer aparecer, o CEP e os opcionais que a campanha ligou. Do endereço, a tela pede só o CEP, e a cidade vem dele. No lugar da data de nascimento, a pessoa marca "Tenho 16 anos ou mais". A cidade vem da lista com busca; "Bom Jesus, PI" busca só no estado. Em 390x844 o botão fica à vista sem rolar, também com o maior texto que o banco aceita (140 caracteres).

O link de candidatura não é convite de pessoa. A página mostra só o aviso: o link se cola em Gestão, Frente.

O link de equipe pede também o e-mail e diz que a equipe confirma o acesso. O cadastro vira pedido de acesso, em Gestão, Equipe. A página nunca diz se a pessoa já estava na rede.

## Convites por dentro

`js/telas/convites.js` junta o seu link, os convites da campanha e os de equipe. Cada cartão mostra o link, o dono, as visitas, quantas pessoas entraram e as ações: WhatsApp, copiar, QR e pausar (com Desfazer). O número de pessoas abre a Rede com o filtro daquele convite. Criar convite abre 1 janela.

- **Mudar**: nome, dono e validade, por `link_mudar`. O botão só aparece com `pode_mudar`.
- **Por dia**: visitas e cadastros de cada dia, com período, por `link_dias`. As entradas saem divididas pelo link e pelo QR, no cartão e no período.
- **Link de equipe**: quem se cadastra por ele vira pedido de acesso. A equipe aprova ou recusa em Gestão, Equipe.

## Gestão por dentro

`js/componentes/cabecalho.js` (`Painel`) é o cabeçalho fixo de Convites e de cada assunto: contagem ("4 de 11 acessos"), busca, filtros com "x", Baixar planilha e a ação principal. O filtro vai no endereço. O miolo é a tabela da `Lista` ou cartões. `js/componentes/passos.js` divide o formulário longo em passos: perfil, cenário, ajustes, nova candidatura, Frente e Partido.

| Assunto | Arquivo em `js/telas/` |
|---|---|
| Equipe, Perfis e Acessos | `equipe.js` |
| Metas | `metas.js` |
| Cenários | `simular.js` (endereço `#/simular`) |
| Aliados | `aliados.js` |
| Gastos | `../total/gastos.js`, com as visões Cada gasto e Por pessoa. O servidor só a entrega a quem tem a permissão |
| Ajustes e Frente | `ajustes.js` |
| Planilhas | `planilhas.js` |
| Histórico | `historico.js` |
| Marca e convite da organização | `organizacao.js` |
| Organizações, Administradores, Acessos e Histórico da plataforma | `plataforma.js` |

- **Números dos cartões**: `gestao_resumo`, 1 chamada. Os de Planilhas vêm de `planilhas_contar`, também 1 chamada.
- **Pedidos de acesso** (`equipe.js`): a lista fica na tela Equipe. Aprovar e recusar só aparecem com `pode_decidir`. A senha inicial aparece 1 vez, na janela, com "Copiar".
- **Perfil criado pela equipe**: abre as telas que o perfil marca, também Equipe, Perfis, Ajustes e Histórico. Frente segue só com o Acesso total. O banco recusa dar perfil maior que o próprio (`perfil_acima_do_seu`); a lista de perfis já não o oferece.
- **Quem não edita**: vê a tela sem os botões de gravar. Ajustes, Frente e Marca abrem só para ler. Gastos segue a permissão própria.
- **Baixar planilha** (`baixar-lista.js`): o arquivo vem do banco, com registro no Histórico. Pessoas e lideranças vêm em páginas de 10.000 linhas, com o progresso e "Cancelar". Se a soma das linhas não é igual a `total`, a tela avisa e não entrega o arquivo. "Gastos por pessoa" e "Organizações" saem da tela, sem registro: o banco não tem essas 2.
- **Planilha do Histórico**: tem período. O banco para em 20.000 linhas e diz isso em `cortada` e `total`. A tela avisa e o nome do arquivo diz "cortado". A da plataforma vai até 2.000 linhas.
- **Soma da plataforma**: a candidatura ligada a 2 organizações conta 1 vez.

## Tela Rede

`js/telas/rede.js` tem o cabeçalho: contagem, visão, busca, filtros e Baixar planilha. O estado inteiro mora em `js/telas/rede-estado.js` e vai no endereço. Cada mudança é 1 passo do Voltar do navegador.

- **Filtros**: as 3 visões aceitam o mesmo filtro inteiro: grupos, Celular, Cidade, Região, Papel, Rede social, Área de atuação, busca, Minha rede, Rede de, Fonte, Link, Indicada por e datas.
- **Grupos**: Lideranças, Entraram em 7 dias, Sem contato e os de Mais filtros somam. A pessoa precisa estar em todos os ligados.
- **Pedidos de exclusão**: fila só da Lista, sem outro filtro. Trocar de visão ou ligar um filtro sai dela.
- **Lista** (`pessoas.js`): `pessoas_listar` com o filtro. Com Lideranças, a tabela vem de `liderancas_listar`, com a rede de cada uma (`liderancas.js`).
- **Quem trouxe quem** (`arvore.js`): `rede_abrir` com o filtro, 1 chamada por ramo aberto, mais 1 de `rede_de_fora` no ramo com gente trazida por quem não está à vista, de 30 em 30 pessoas, com "Carregar mais".
- **Mapa** (`mapa.js`): `mapa_dados` com o filtro inteiro, também na rede de 1 pessoa ("Ver no Mapa"). As medidas "Entraram em 7 dias" e "Lideranças" ligam o filtro do mesmo nome. Tocar no município liga o filtro Cidade. Regiões abre em janela (`regioes.js`).
- **Busca por nome** (`rede-dados.js`): o perfil que não vê nomes não tem a busca de pessoa. O banco também recusa.
- **Contagens guardadas** (`rede-dados.js`): a mesma conta não vai 2 vezes ao banco. Uma gravação ou uma visita nova à tela limpa tudo.

## Estados da tela

`js/componentes/estado.js` (`Estado`) desenha os 4 estados com o mesmo quadro. Nenhuma tela escreve o próprio.

| Estado | O que mostra |
|---|---|
| Carregando | Linhas no lugar do conteúdo |
| Vazio | O que falta e, quando há, o botão que resolve |
| Erro | "Não foi possível carregar" e o nome do que faltou, 1 frase com a causa e "Tentar de novo" |
| Sem permissão | O que o perfil não mostra e a quem pedir. Não oferece "Tentar de novo" |

A tela chama `Estado.falha(erro, tentar, oQue)`. A função decide entre erro e sem permissão pelo código do banco (`sem_permissao` e `fora_do_escopo`). O texto de cada erro vem de `js/erros.js`.

## Visual

- `css/tokens.css` é a versão 10 da identidade e o único lugar com cor, fonte, raio, espaço, sombra e tempo. O tema claro é o padrão. O escuro é azul-marinho.
- O fundo tem 3 luzes que derivam devagar. O cartão é translúcido sobre elas. O desfoque (`backdrop-filter`) fica onde passa conteúdo atrás: barras e janela. Sem suporte a desfoque, as superfícies ficam opacas.
- A fonte é uma só, Geist, com algarismos de largura igual.
- `js/efeitos.js` tem todos os efeitos. Nenhuma tela escreve animação própria. Com "reduzir movimento", nada roda. Se os quadros atrasarem, o módulo leva tudo ao estado final. Os números e o anel andam num relógio só (`avancar`): efeito novo que troca texto ou desenho entra nele.

## Modo dos dados

O padrão é `supabase`: a tela chama as funções do schema `multiplica` por `fetch` (`js/rpc.js`). Abra qualquer página com `?modo=exemplo` para usar os dados fictícios; a escolha fica na aba até `?modo=supabase`. Detalhe em `js/config.js`.

As funções do login próprio (`entrar`, `sair`, `conta_minha`, `senha_trocar`) seguem a seção 8 do desenho. A web segue o contrato da versão 23 do banco, com 90 migrações (`banco/LEIA-ME.md`, seção 13). A produção tem as 90. O teste de contrato confere cada função de `js/dados.js` contra a última definição nas migrações: nome, parâmetros e ordem. O servidor de exemplo devolve o mesmo formato do banco: por exemplo, `gasto_listar` devolve `{gastos, totais}`.

Onda B27, ainda na versão 23:

- **Entrada**: cada etapa é 1 cartão no centro, montado por `moldura()` em `js/entrar.js`. A página é o contêiner (`container-type: size`, em `css/telas.css`), e as regras de altura são `@container`. Por isso elas valem também com o teclado do celular aberto. No Android, `interactive-widget` encolhe a janela. No iPhone, `entrar.js` ajusta a altura da página pela parte à vista.
- **Convite**: `arrumar()`, em `js/convite.js`, mede o cadastro vazio ao abrir e ao girar. Se ele não cabe, o cadastro vem em passos.
- **Testes**: `testes/entrada_estados.py` abre cada estado e mede. `apoio.perfis(pg)` abre "Perfis para testar".

Onda B26, ainda na versão 23:

- **"Ver os dias" aberto em Hoje**: de 1240 px de largura em diante, a lista sai do fluxo e fica à direita do gráfico, em `css/app.css`. Por isso ela não muda a altura dos cartões. A altura da lista é de linhas inteiras, com `round()`. Navegador sem `round()` usa a área toda, e o último dia à vista pode ficar cortado.

Onda B25, ainda na versão 23:

- **1 busca por vez**: `buscar`, em `js/app.js`, confere antes de esperar os arquivos. Com a busca aberta ou a caminho, outro Ctrl K só devolve o foco ao campo.
- **Botão de filtros das listas em janela**: `js/componentes/lista.js` diz "Filtros (N)", com todo filtro ligado. Os campos abrem no lugar, sem trocar a página da janela.
- **Título que abre e fecha**: `tituloQueAbre(titulo, conteudo, aberto)`, em `js/componentes/secao.js`, é o único jeito. `onda-b25.test.mjs` falha quando outra tela monta o dela.

Onda B24, ainda na versão 23:

- **Painel dentro de janela**: `emJanela: true`, em `js/componentes/cabecalho.js`. O nome sai, porque já é o título da janela, e o filtro não vai no endereço. "E-mails enviados" usa.
- **Relógio do exemplo**: data de exemplo parte de `S.AGORA`, nunca de `Date.now()`.

Versão 23 na tela (onda B23):

- **Partes com bilhete**: `js/a-mais.js` pede o bilhete ao banco e carrega o código de `js/total/` pelo endereço que o banco devolve. Só roda quando `meus_acessos` traz `mais`. O bilhete vai num cookie de 60 segundos, preso à pasta do código, e sai ao sair da conta.
- **Nada público cita a seção**: nome, rota, texto, comentário e classe de CSS ficam em `js/total/`. `publicacao/montar.mjs` para com erro se um arquivo público citar. No exemplo, a linha com `// @parte` e o bloco entre `// @parte {` e `// @parte }` não vão ao ar; `// @publico` traz a linha que entra no lugar.
- **Busca**: "E-mails enviados" abre a janela, só para o dono da plataforma.

Versão 22 na tela (onda B22):

- **Fase de cada cadeira**: `linhasPorCadeira`, em `js/telas/simular.js`, junta as cadeiras seguidas do quociente numa linha. O banco calcula; no modo exemplo, `js/exemplo/cadeiras.js` faz a mesma conta. Mudou a regra num, mude no outro: os casos de `testes/casos-sobras.mjs` valem para os 2. Com 85 migrações, a tela mostra só as cadeiras por lista.
- **Votos dos candidatos**: campo opcional do formulário, 1 número por linha, sem nome. Aceita milhar com ponto.
- **E-mails enviados**: `js/telas/emails-enviados.js` abre em janela, pelo cartão de Gestão da plataforma. Assunto que abre em janela entra em `JANELAS`, em `js/telas/gestao.js`. Com 85 migrações, o cartão não aparece.
- **Hoje em janela baixa**: o desenho `partes` vale de 490 px de altura em diante. Os números do bloco `max-height: 599.98px`, em `css/app.css`, só apertam o espaço: a escolha do desenho continua em `desenhoDaHoje`.
- **Ação em 2 linhas**: em 280 px, quando a etiqueta em 2 linhas ainda não cabe, `faixa-filtros.js` põe a classe `dupla` na linha, e "Novo cenário" quebra em 2.

Versão 21 na tela (onda B20):

- **Totais de Gastos**: `somar`, em `js/total/gastos.js`, é a única soma. `aoContar`, em `js/componentes/cabecalho.js`, entrega as linhas achadas a cada filtro ou busca. O cartão da Gestão usa os totais do banco.
- **Faixa do ano**: `js/campos/candidatura.js` lê `eleicao_faixa` de `listas_cadastro`, na criação e em "Mudar dados". Com 84 migrações, a faixa não vem, e o banco decide.
- **Etiqueta curta**: com 1 filtro que não cabe na linha, `js/componentes/faixa-filtros.js` põe a classe `curta`, e a etiqueta mostra só o valor. Se ainda não cabe, a classe `dupla` põe o valor em 2 linhas. A conta usa a largura do desenho parado (`getComputedStyle`), porque a tela entra com escala.
- **Faixa "Você está em"**: `encolherFaixa`, em `js/app.js`, põe o nome comprido em 1 linha e o nome inteiro no título. Em 1920 px ou mais, com até 899 px de altura, a faixa também fica no topo.
- **Desenho da Hoje** (onda B21): em 1366 px ou mais, `desenhoDaHoje`, em `js/telas/inicio.js`, mede a tela e grava `data-hoje`: `quadro`, `faixas` ou `faixas partes`. Vale o 1º que cabe inteiro. É o único lugar da escolha: não ponha altura de janela no CSS desses blocos. `maisAbaixo` cria o botão do desenho `partes`. Cartão novo na Hoje precisa entrar nos 3 blocos de `css/app.css`.

Versão 20 na tela (onda B19):

- **Ano da eleição em Mudar dados**: `js/campos/candidatura.js` mostra o ano gravado. Trocar o cargo sugere o ano de `eleicoes`, e a linha embaixo do campo diz o gravado. O ano digitado não muda com o cargo. O banco confere a faixa, do ano de hoje a 8 anos à frente. Com 83 migrações, o banco recusa a troca do ano.
- **Etiquetas em 1 linha**: abaixo de 600 px, com 2 filtros ligados ou mais, `caber()`, em `js/componentes/faixa-filtros.js`, mede a linha e esconde as etiquetas que não cabem. "+N" abre a janela Filtros. Ela mede de novo quando a largura ou a letra muda. Se o botão que abriu a janela some, o foco vai para "+N". O teste que procura uma etiqueta no celular precisa aceitar "+N".
- **Limpar filtros na janela**: com filtro ligado, o botão limpa todos (`data-limpar-tudo`). Sem filtro ligado, "Limpar estes" limpa só os campos da janela.
- **Faixa "Você está em"**: `lugarDaFaixa`, em `js/app.js`, põe a faixa dentro do topo de 1366 a 1919 px. A busca vira só a lupa de 1366 a 1599 px, para a faixa caber.

Onda B18, só na web:

- **Hoje no computador**: de 1366 a 1919 px, o CSS "computador comum", em `css/app.css`, põe a tela em 3 faixas. De 1920 px em diante, vale o desenho em 2 lados. Mude os 2 blocos quando a Hoje ganhar um cartão.
- **Lista do Mapa**: `contarAVista`, em `js/telas/mapa.js`, diz quantos municípios estão inteiros à vista. O texto some quando todos cabem.
- **Prévia do convite**: `fraseDoPedido`, em `js/componentes/previa.js`, escreve a frase sobre o que o convite pede. Marca lê os campos da 1ª candidatura com `campanha_abrir`. Sem permissão ou sem candidatura, a frase diz que a candidatura escolhe os outros campos.
- **Entrada em tela baixa**: a grade usa `grid-auto-rows: max-content`. Sem isso, a linha com altura mínima encolhe, e o conteúdo passa por cima do vizinho.

Versão 19 na tela:

- **Ano da eleição**: Nova candidatura mostra o ano que o banco calcula para o cargo (`listas_cadastro`, `eleicoes`). O ano digitado vale. Com 79 migrações, o campo não aparece. No modo exemplo, `js/exemplo/eleicao.js` tem a mesma regra, e o teste `onda-b17.test.mjs` compara as 2.
- **Mudar o final do link**: `js/telas/mudar-link.js`, em Ajustes e em Convites da Frente e do Partido. Usa o campo da criação. O link antigo continua a abrir.
- **Acesso novo**: a janela diz se o e-mail saiu também para quem já tem login.

Versão 16 na tela:

- **Esqueci a senha**: no mesmo cartão de Entrar, a pessoa digita o e-mail, recebe 1 código de 6 números e cria a senha. Ao gravar, ela já entra. A tela nunca diz se o e-mail tem conta. Com 73 migrações, ou sem a chave do envio, a tela diz: "Peça uma senha nova a quem administra a sua equipe."
- **Senha inicial**: a janela diz se o e-mail de aviso saiu (`aviso_email`). Sem o envio configurado, ela fica como antes.
- **Modo exemplo**: nenhum e-mail sai. O código é 000000, e a tela avisa.

Versão 15 na tela:

- **Gastos**: só o acesso com a permissão financeira recebe a seção. `js/a-mais.js` pede `partes.js` só para ele, com o bilhete do banco, e esse arquivo põe em `js/extras.js` a tela, o cartão, a busca, a planilha, as frases do Histórico, a opção do perfil e a ajuda. Para os outros, `#/gastos` abre o mesmo lugar que um endereço que não existe. O service worker não guarda `js/total/`: sem internet, Gastos não abre. Esse código não é arquivo público: `publicacao/LEIA-ME.md` diz como ele sai.
- **Perfil**: a opção de gastos só aparece para o Acesso total e sai da tela quando o perfil é preso à própria rede ou à região.
- **"Pediu para sair"**: a ficha relê a pessoa depois da gravação e tira os botões de mensagem.
- **População**: `populacao_listar` traz o ano, a fonte e a população. O Mapa escreve os 3 na legenda e no município. Nenhum ano fica escrito no código. Com 66 migrações, a medida por 1.000 habitantes não aparece.
- **Área de atuação**: filtro em Mais filtros e coluna na planilha. O filtro só aparece com `filtra_segmento` em `listas_cadastro`. Com 66 migrações, a coluna sai vazia.
- **Convites**: cada cartão divide as entradas em "pelo link" e "pelo QR", com a mesma soma do total.
- **Convite e Ajustes**: o ano da eleição aparece nos 2. O nome completo de quem concorre aparece em "quem guarda o seu cadastro".
- **Texto único**: "Pessoa de fora da sua área" em toda tela, também no Histórico.

Versão 14 na tela:

- **Quem trouxe quem**: o ramo com gente trazida por quem não está à vista abre com um grupo no alto. O nome diz o caso: "Trazidas por pessoas de fora da sua área", "Trazidas por quem saiu da rede" ou os 2 juntos. O alto, a soma dos ramos e a Lista dão o mesmo total. Com banco de 50 a 65 migrações, no lugar do grupo vai uma frase com a contagem.
- **Quem trouxe**: `quemTrouxe`, em `js/regras.js`, é a regra única da Lista, da ficha e das planilhas. Quem está fora sai como "Pessoa de fora da sua área". Quem está no topo da rede não tem quem trouxe, e o rótulo não aparece.
- **Rótulo sem valor**: em tela estreita, a célula vazia de qualquer tabela some com o rótulo. A regra está em `css/app.css`, num lugar só.
- **Faixa de filtros** (`js/componentes/faixa-filtros.js`): 1 componente para a Rede e para toda tela com `Painel`. O corte de 1240 px está em 2 lugares, `css/app.css` e o componente: mude os 2 juntos. Abaixo de 600 px, em toda tela com filtro, os desligados saem da faixa e o botão "Filtros" abre a janela, com as visões da tela, quando há. A Rede usa `js/telas/mais-filtros.js`; as outras telas, `js/componentes/janela-filtros.js`. Tela com `Painel` ganha isso sozinha: se o campo de um filtro de 1 toque é novo, dê o nome dele em `NOME_DO_CAMPO`, em `cabecalho.js`. No celular, a ação principal e as etiquetas dividem a linha: abaixo do nome ficam até 2 linhas de controles.
- **Tela larga** (`js/componentes/encher.js`): em 1366 px ou mais, acha o maior tamanho do conteúdo em que o miolo não rola, de 1 a 1,6 vez, e grava em `--z`. O CSS está no fim de `css/app.css`, "tela larga". Medida lida com `getBoundingClientRect` e escrita em `style` precisa ser dividida por `currentCSSZoom`.

Versão 13 na tela:

- **Histórico**: o perfil restrito vê as ações dele. Se a linha cita pessoa fora da área, a frase diz isso com o texto único da versão 15. O banco manda a quantidade em `fora_da_area`.
- **Planilha de cenários**: 1 linha por número informado. As colunas são Cenário, Tipo, O que foi informado, Lista, candidatura ou cidade, Código IBGE da cidade, Número, Medida, Fonte, Criado em e Mudado em. "(valor de partida)" marca o que ninguém informou. A fonte que falta sai como "não informada". O cartão e o Histórico contam cenários; o aviso do download conta linhas do arquivo.
- **Filtros da Rede**: até 1240 px, os filtros ligados e "Limpar filtros" ficam numa caixa que quebra linha (`.ligados`), e só os desligados rolam de lado (`.faixa`). Na versão 14, vale em toda tela com filtro. No celular, com 2 filtros ou mais, o cabeçalho rola com a página, para não cobrir a lista.
- **Pagamentos do gasto**: na janela, em tela estreita, cada pagamento é um item de lista.
- **Modo exemplo**: o perfil preso à região vê só a região em todas as leituras, com a mesma regra de `na_area`. `testes/onda-b7.test.mjs` refaz cada contagem por outro caminho.

Versão 12 na tela:

- **Seleção da Lista**: a seleção vale só para o que está à vista. Trocar filtro, busca, visão ou página de dados limpa. Depois de uma ação, só continua marcado quem continua na lista. Se a lista muda com a janela da ação aberta, nada é gravado, e o aviso pede para marcar de novo.
- **Frase da meta**: `ritmoDaMeta`, em `js/regras.js`, faz a conta, e `js/telas/ritmo.js` escreve. Hoje e Metas mostram o mesmo texto.

| Caso | O que a frase diz |
|---|---|
| Chega | quantas pessoas precisam entrar, quantas entram e em quantos dias a rede chega: "antes do prazo" ou "no dia do prazo" |
| Não chega no prazo | em quantos dias chega, quantos dias depois do prazo e quantas pessoas a mais faltam |
| 0 entrada em 7 dias | "Ninguém entrou nos últimos 7 dias. Neste ritmo, a rede não chega à meta." |
| Prazo hoje | "O prazo é hoje." e se chega hoje ou quantos dias depois |
| Prazo vencido | "O prazo passou." e em quantos dias chega |
| Sem prazo, ou meta batida | nada muda: a tela fica como antes |

- **Dia, semana ou mês**: `noMesmoPeriodo` dá 1 unidade só para a frase inteira: o 1º período em que todos os números ditos chegam a 1 pessoa. O mês tem 30 dias. O que falta arredonda para cima, e o que entra, para baixo, com 1 casa.
- **Ficha**: rede social sem conta não aparece. Em 280 px, o texto fica dentro da margem da janela.
- **Modo exemplo**: as contas de rede social passam na regra do cadastro, e a Liderança recebe só a rede dela, como no banco. `testes/onda-b6.test.mjs` valida cada dado de exemplo.

Versão 11 na tela:

- **Autorização de mensagens**: `podeMensagem`, em `js/regras.js`, é a regra única. Usa o campo `mensagens` do banco; sem ele, as autorizações da ficha; sem nenhum dos 2, não se sabe, e a ficha não oferece mensagem.

| Ponto de contato | O que oferece | Regra |
|---|---|---|
| Ficha, "Abrir no WhatsApp" | conversa com a pessoa | só para quem autorizou. Para os outros, "Não autorizou mensagens" |
| Ficha, link do Telegram em Redes sociais | conversa com a pessoa | só para quem autorizou. Para os outros, o nome de usuário sem link |
| Ficha e Lista, "Registrar contato feito" | o tipo Mensagem | some se 1 pessoa da escolha não autorizou, e a janela diz quantas |
| Hoje, "Chame" e "Dê boas-vindas" | a lista de quem chamar | conta e lista só quem autorizou |
| Lista e Lideranças | a linha da pessoa | aviso "Não autorizou mensagens" |
| Planilhas de pessoas e de lideranças | o celular | coluna "Autorizou mensagens" |
| Convites, "Mandar no WhatsApp" | o link de convite | não se aplica: a pessoa escolhe no WhatsApp para quem manda |

- **Filtro**: "Autorização de mensagens", em Mais filtros, vale nas 3 visões e na planilha. No endereço, `mensagens=mensagens` ou `mensagens=sem_mensagens`.
- **Ritmo da meta**: precisam entrar por dia são as pessoas que faltam, divididas pelos dias até o prazo. Entram por dia são as entradas de 7 dias, divididas por 7. O texto é o da versão 12.
- **Gastos**: a janela do gasto mostra e muda a marca da prestação de contas.
- **Cenários**: cada valor de partida tem um "?", que diz que ele não é dado oficial. O corte das sobras cita a lei e a decisão do STF. O cenário de quociente guarda a fonte.

Versão 10 na tela:

- **Regra do nome**: `NOME_PERFIL` (3 a 40 caracteres) e `NOME_REGIAO` (2 a 60), em `js/regras.js`, são iguais às do banco. O campo mostra a regra e o erro. `testes/regra-unica.test.mjs` compara com as migrações.
- **Erro de região**: `regiao_nome_invalido` e `regiao_pai_invalida` aparecem no campo certo da janela.

Versão 9 na tela:

- **Pedidos de acesso em Hoje**: a tarefa `pedidos_acesso` leva a Equipe com `?pedidos=1`. Com 1 pedido, a janela de aprovar abre. Com 2 ou mais, a lista de pedidos aparece no alto.
- **Limites do perfil**: `js/permissoes.js` lê `mais`, `so_propria_rede` e `preso_a_regiao` de `meus_acessos`. Campo que não vem vale falso.
- **Nome de perfil repetido**: `perfil_repetido` aparece no campo do nome, no passo 1.
- **Janela atrasada**: a janela que depende de resposta do servidor só abre se a pessoa continua na mesma tela. A regra é `lugarDoToque`, em `js/componentes/janela.js`.

Versão 8 na tela:

- **Gravação repetida**: `gravacao_repetida` quer dizer que a gravação já entrou. A tela fecha o formulário e lê a lista. Em conta e senha novas, a senha da 1ª resposta se perdeu: a tela diz isso e oferece "Gerar senha nova".
- **Entrada com espera**: com `espere_segundos`, `js/componentes/espera.js` conta o tempo e libera o botão no fim. O arquivo só é lido quando o banco pede.
- **Rótulo de número**: vem de `metricas`. Um teste falha se uma tela escrever o rótulo por conta própria.

Desde a versão 5:

- Nome que aparece (D22): o convite tem "Como quer aparecer" em "Mais sobre você"; Minha conta, na janela da conta, muda o nome (`conta_nome_mudar`) e troca a senha com o mesmo formulário da entrada (`js/componentes/senha.js`). A tela mostra o nome que o banco manda. A linha "Nome completo" aparece na ficha, na Equipe, nos Acessos da plataforma e nos pedidos de exclusão, só quando é diferente.
- Aparecer ou não (D21, D23): o que aparece da organização no convite fica em `js/apresentacao.js`; as escolhas da Marca e do Criar ficam em `js/exibicao.js`, que o convite não baixa. A Frente nasce com "Nada"; o Partido, com a marca. Com "Nada", nenhuma tela da candidatura e nenhum convite mostram a organização. A faixa "Você está em" continua para quem entrou pela organização.
- Dados da candidatura: "Mudar dados" (`js/telas/mudar-dados.js`, campos em `js/campos/candidatura.js`) chama `organizacao_candidatura_ajustar` ou `plataforma_candidatura_mudar` e manda só o que mudou. Na Frente, a organização não vê partido nem número; a plataforma muda os 2. Em Ajustes, esses dados ficam só para ler.

No modo exemplo, a senha de todos os perfis de teste é `exemplo-2026`. Perfis: Acesso total, Liderança, Partido, Frente, Coordenação regional, Plataforma e Primeiro acesso. O exemplo das telas de gestão fica em `exemplo/gestao.json` e `js/exemplo/gestao.js`. No exemplo, as mudanças de nome, de exibição e de dados da candidatura ficam guardadas na aba, como a troca de senha.

## Pastas

| Pasta | Conteúdo |
|---|---|
| `css/` | `tokens.css` (único lugar com cor, fonte, raio e espaço), `base.css`, `telas.css` (convite, entrada e páginas de erro) `aplicativo.css` (entrada, app e tela sem conexão) e `app.css` (só o app carrega). |
| `js/dados.js` e `js/rpc.js` | Camada de dados: uma função por função do banco, com os mesmos parâmetros. Sessão no cabeçalho `x-multiplica-sessao`. |
| `js/rotas-app.js` | Mapa do app: destinos, visões, cartões, ações da busca e endereços antigos. |
| `js/efeitos.js` | Todos os efeitos de movimento. |
| `js/gravacao.js` | O que cada função faz: lê, registra ou grava. A leitura tenta de novo sozinha em falha de rede. A gravação vai 1 vez só, com 1 chave por ação (`x-multiplica-chave`). Sem resposta, "Tentar de novo" manda a mesma chave, e o banco não grava 2 vezes. |
| `js/permissoes.js` | O que o acesso pode fazer, num lugar só, pela resposta de `meus_acessos`: dado pessoal, editar, financeiro e limite à rede ou à região. Nenhuma tela decide pelo nome do perfil. |
| `js/formato.js` | O único lugar que escreve número, percentual, reais, data e hora, no fuso de Brasília, e que lê número digitado. Tem as máscaras de reais e de inteiro. O valor em reais sai com espaço que não quebra entre "R$" e o número (`colarReais`). `testes/formato.test.mjs` falha se outro arquivo formatar por conta própria. |
| `js/regras.js` | Normalização dos campos, regra da senha nova e palavras reservadas, iguais às do banco. Parte da meta (1 casa, por corte), previsão e ritmo da meta até o prazo. Quem pode receber mensagem (`podeMensagem`). |
| `js/referencias.js` | Cargos e partidos, iguais às cargas do banco (o teste confere). |
| `js/csv.js` | Planilha CSV para o Excel: BOM, ponto e vírgula, identificador como texto e proteção contra fórmula. É o único lugar que monta CSV; as colunas de pessoas ficam em `js/telas/planilha-pessoas.js`. |
| `js/campos/` | Um arquivo por campo de formulário. `final-do-link.js` mostra o link de convite pronto em Criar Frente, Criar Partido, Nova candidatura e na janela que muda o final; "Mudar o final do link" abre o campo, e todo erro do link também. |
| `js/componentes/` | Janela, Numero, Lista, Estado, Ajuda, Aviso, Cabecalho (Painel), Passos, Acoes do link, Navegacao, Busca, Escolha em lista (com busca), Tema, Icones, QR, Escolha do acesso, Senha inicial, Senha (campo e troca de senha), Senha por código, Prévia, Seção com o "?", Copiar e Final do link pelo nome. A janela nunca empilha: abrir outra troca a página dentro da mesma janela. |
| `js/total/` | A seção Gastos inteira: tela, campo de reais, listas, textos e ajuda. A pasta não vai ao ar como arquivo. |
| `js/a-mais.js` | Pede o bilhete e carrega as partes que só alguns acessos têm. |
| `js/extras.js` | O que `js/total/` acrescenta às telas comuns. Nasce vazio. |
| `js/telas/` | Telas do app, carregadas só ao abrir. `geo.js` projeta o mapa; `ajudas.js` guarda os textos do "?". |
| `app/` | As páginas do aplicativo e o `versao.json`, que liga e desliga o service worker. |
| `sw.js` e `js/servico.js` | Service worker e o lado dele na página. Ver "Aplicativo instalável". |
| `manifest.webmanifest`, `imagens/`, `favicon.svg` e `favicon.ico` | Manifesto, ícones, telas do manifesto, ícone da aba e a figura da prévia do link (`compartilhar.png`). |
| `robots.txt` | Deixa o buscador ler as páginas, para ele achar o `noindex`. Motivo em `publicacao/LEIA-ME.md`, "Fora dos buscadores". |
| `ferramentas/icones/` | Os 3 desenhos do ícone, em SVG: `icone.svg` (com volume), `simples.svg` (24 px) e `monocromatico.svg`. E `nome.svg`, o contorno do nome para a logo. |
| `dados/geo/` | Malha dos municípios, 1 arquivo por UF, só com a forma e o nome. A população vem do banco. Carrega só ao abrir o Mapa. Gerada por `ferramentas/copiar_geo.py`. Mato Grosso usa a malha do IBGE em `ferramentas/malha_ibge/MT.json`, com 142 municípios. |
| `exemplo/` | Dados fictícios gerados por `ferramentas/gerar_exemplo.py`. `populacao.json` é a cópia da base do IBGE, gerada por `banco/cargas/populacao_anual.py`. |
| `vendor/` e `fontes/` | Cópias locais das bibliotecas e das fontes. Ver `vendor/LEIA-ME.md`. |
| `testes/` | Testes de regra, de navegador e de largura. |

## Como abrir

Sirva a pasta `web/` por HTTP. Módulo ES não abre por `file://`.

A web fica em https://multipliqueai.com.br, o endereço principal, e em https://multiplica.bruno-ls.workers.dev, o antigo. Os 2 são o mesmo Worker da Cloudflare. O convite abre por `endereco/<slug>`; a entrada, por `/` ou `/entrar`; o app, por `/app`. A entrada e o app moram em `/app/`; os endereços antigos (`/entrar.html` e `/app.html`) levam para lá. Esta pasta não vai inteira ao ar: `testes/`, `ferramentas/` e os LEIA-ME ficam fora. Publicação, rotas, cabeçalhos e palavras reservadas em `publicacao/LEIA-ME.md`.

`js/config.js`: o modo padrão é `supabase`. `ENDERECO_PUBLICO` é o domínio próprio: o link copiado, o do WhatsApp e o do QR saem sempre com ele. `NOME_PRODUTO` é o nome que a pessoa vê. As páginas HTML e o manifesto não leem módulo e repetem o nome; `testes/onda-b11.test.mjs` falha se ficar diferente.

## Como testar

```
node --test web/testes/
py -3.12 web/testes/paralelo.py navegador [nome_do_grupo ...]
py -3.12 web/testes/paralelo.py larguras [--capturas <pasta>] [--larguras 390,768] [--telas simular,ajustes]
py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css [--tabela]
py -3.12 web/testes/peso.py
py -3.12 web/testes/fluidez.py
py -3.12 web/testes/numeros.py [bloco ...] [--saida <arquivo.json>]
py -3.12 web/testes/tempo.py [--raiz <pasta web>] [--rodadas 3] [--saida <arquivo.json>]
```

`paralelo.py` divide a bateria em partes e usa 1 Chrome só. `navegador.py` e `larguras.py` também rodam sozinhos: `py -3.12 web/testes/larguras.py [--tema claro|escuro] [--larguras 390,768] [--telas simular,ajustes]`. `--telas` mede só as telas simples, sem as janelas e os estados. `larguras.py` serve as páginas do disco: `--servidor` não vale para ele. Com `--servidor 127.0.0.1:8787`, `paralelo.py navegador` roda contra o `wrangler dev`, com a CSP ligada. Não rode `node --test publicacao/testes/` com o `wrangler dev` aberto: o teste monta o pacote de novo e o servidor passa a responder erro 500.

- `teste_axe_*`, do `navegador.py`, roda o axe-core em 67 telas e janelas, em 390 e 1366 px, nos 2 temas. Falha com problema grave ou sério. A biblioteca é a 4.14.1, só de desenvolvimento: rode `npm ci` em `publicacao/` antes. Ela não entra no pacote.
- `teste_quatro_estados` confere os 4 estados em cada tela que os tem.
- `crypto.randomUUID()` só existe em página segura. `apoio.py` marca `http://teste.local` como segura na opção `SEGURO`.
- `paralelo.py numeros [bloco ...]` divide `numeros.py` em partes, num Chrome só.
- `onda-b15.test.mjs` falha quando o anel volta a ter animação própria, quando `encher.js` entra na abertura do app ou quando algum aumento vale abaixo de 1366 px.
- `onda-b16.test.mjs` falha quando o link da campanha do exemplo fica sem entrada em 30 dias, quando uma coluna de data perde `data: true` ou quando o convite passa a baixar os passos em toda tela.
- `onda-b17.test.mjs` falha quando o ano do modo exemplo difere do banco, quando o final antigo deixa de abrir o convite ou quando a janela do acesso novo não diz se o e-mail saiu.
- `onda-b22.test.mjs` falha quando a conta das cadeiras difere dos casos montados à mão, quando a ajuda perde a fonte da regra ou quando a lista de e-mails mostra o endereço inteiro.
- `onda-b24.test.mjs` falha quando uma data de "E-mails enviados" do exemplo segue o relógio do aparelho ou quando a janela ganha filtros próprios.
- `onda-b14.test.mjs` falha quando uma folha define vidro fora do bloco "material" de `css/base.css`, medida fixa em px ou faixa que rola de lado.
- `contraste.py` mede cada texto e cada borda sobre o pior fundo: a luz mais forte atrás do vidro.
- `peso.py` soma os arquivos do primeiro carregamento, sem os do modo exemplo. "App" vai até a tela Hoje pronta. "App inteiro" soma a janela da lista e a ficha, que carregam 1 segundo depois.
- `fluidez.py` mede o tempo de quadro em 390 px com a CPU 4 vezes mais lenta.
- `numeros.py` confere cada número por 2 caminhos: o que a tela mostra e a conta feita em Python, direto de `exemplo/*.json`. O total da lista que o número abre entra na conferência. Rode depois de mudar número, rótulo ou dado de exemplo.
- `tempo.py` mede o tempo até a tela ficar pronta e as chamadas ao banco, com rede e CPU reduzidas. Com `--raiz`, mede outra cópia da web, para comparar antes e depois.
- O grupo `teste_texto_com_codigo`, do `navegador.py`, põe código HTML em todo texto do exemplo. Nenhum elemento pode nascer dele. Texto do banco entra na página sempre por `esc()`.

Os testes de navegador usam o Chrome instalado, o modo exemplo e servem as páginas por interceptação de rota. Nenhum teste chama a internet: o ViaCEP e o WhatsApp são simulados. `larguras.py` mede rolagem lateral, sobreposição, palavra quebrada e texto cortado, inclusive dentro de `select` e no texto de exemplo do campo. Valor em reais conta como 1 palavra. Mede também botão principal fora da vista na janela, alvo de toque menor que 44 px, contraste e erro no console. Compara todo par de elementos, inclusive as barras, no início, no meio e no fim da rolagem. Aponta linha com mais de 80 letras. O contraste sai da foto da tela sem as letras: vale o pior pixel atrás de cada texto. As larguras vão de 280 a 5120 px, com 844 × 390 px para o celular deitado, 1365 × 600 px para o notebook baixo e 683 × 384 px para o zoom de 200%.

Para gerar de novo os dados de exemplo e a malha do mapa:

```
py -3.12 -I web/ferramentas/gerar_exemplo.py app/dados web/exemplo
py -3.12 web/ferramentas/copiar_geo.py
```

`copiar_geo.py --baixar MT` busca de novo a malha de Mato Grosso no IBGE antes de gerar. Sem a opção, o comando não usa a internet.

## Aplicativo instalável

A MultipliqueAi instala no celular e no computador pelo navegador. As lojas usam pacotes que o PWABuilder gera a partir do endereço no ar.

### Peças

| Peça | Onde | Regra |
|---|---|---|
| Manifesto | `manifest.webmanifest` | Nome, ícones, 5 telas e 4 atalhos: Hoje, Rede, Convites e Criar convite. |
| Alcance | `scope: "/app/"` | Só `/app/` abre dentro do aplicativo. O convite, em `/<slug>`, abre no navegador. A barra no fim é obrigatória: o alcance casa pelo começo do endereço, e sem ela `/apparecida` entraria. |
| Service worker | `sw.js` | Guarda os arquivos da casca e a malha do mapa já usada. O convite não registra. |
| Registro | `registrarServico`, no HTML de `app/app.html` e `app/entrar.html` | Quem chama é `js/servico.js`, 1 segundo depois do `load` e depois de ler `app/versao.json`. O texto fica no HTML porque o PWABuilder procura ali. Fica antes do CSS: depois dele, o App abria cerca de 200 ms mais tarde em rede lenta. |
| Instalar | `js/componentes/instalar.js` | O botão aparece na entrada e na conta quando dá para instalar. Some depois. No iPhone e no iPad, abre o passo a passo. |
| Sem internet | `app/sem-conexao.html` | Tela própria, sem número guardado. |

### O que o service worker faz

- **Banco, CEP e envio de formulário**: passam direto. Nenhuma resposta do banco entra no cache.
- **Página**: a rede vem primeiro. Se ela passa de 4 segundos, abre a casca guardada. Sem rede, abre a tela "Sem conexão".
- **CSS, JS e fonte**: saem do cache da versão. A versão inteira troca junta, para não misturar arquivos de 2 publicações.
- **Malha do mapa** (`dados/geo/`): entra no cache só depois de usada.
- **Versão nova**: o `montar.mjs` escreve a versão em `sw.js` e em `app/versao.json`. A pessoa vê "Há uma versão nova" e decide quando atualizar. O cache antigo sai na troca.

**Desligar numa emergência**: em `web/app/versao.json`, troque `"ligado"` por `"desligado"` e publique. Na próxima abertura, cada aparelho apaga o cache e tira o registro. O site segue igual, sem ele. Para religar, volte o valor e publique.

### O que fica no aparelho

| Chave | Lugar | Conteúdo | Ao sair |
|---|---|---|---|
| `multiplica.sessao` | `localStorage` com "Manter neste aparelho"; senão, `sessionStorage` | Código da sessão | sai |
| `multiplica.acesso` | `sessionStorage` | Acesso escolhido | sai |
| `multiplica.origem` | `sessionStorage` | Organização que abriu a candidatura | sai |
| `multiplica.modo` | `sessionStorage` | `exemplo` ou `supabase` | fica |
| `multiplica.tema` | `localStorage` | `claro` ou `escuro` | fica |
| `multiplica-malha` | Cache | Malha dos estados já abertos | sai |
| `multiplica-casca-<versão>` | Cache | Arquivos públicos do site | fica |

Sem "Manter neste aparelho", o aplicativo pede o login de novo quando é fechado e aberto.

### Trocar de endereço

Tudo o que está na tabela acima pertence ao endereço. Quem usava o antigo entra de novo no domínio próprio e escolhe o tema de novo. O aplicativo já instalado continua no endereço antigo, com a versão nova: instale pelo domínio próprio e desinstale o anterior.

### Instalar

| Aparelho | Passos |
|---|---|
| Android (Chrome) | Abra o endereço. Toque em "Instalar o aplicativo", na entrada ou na conta. Confirme. |
| iPhone e iPad (Safari) | Toque em Compartilhar. Toque em "Adicionar à Tela de Início". Deixe "Abrir como App da Web" ligado. Toque em "Adicionar". |
| Windows (Chrome ou Edge) | Abra o endereço. Clique em "Instalar o aplicativo". Confirme. O ícone na barra de endereço faz o mesmo. |
| Mac (Safari, macOS Sonoma 14 ou mais novo) | No menu Arquivo, clique em "Adicionar ao Dock". No Chrome, use "Instalar o aplicativo". |

### Gerar os pacotes no PWABuilder

O PWABuilder lê o endereço no ar. Publique antes. Ele guarda o HTML por 30 minutos: depois de publicar, espere esse tempo para repetir o relatório.

Ele acha o service worker de 2 formas. Primeiro, baixa o HTML e procura `navigator.serviceWorker.register('...')`, sem abrir os scripts ligados. Se não acha, abre a página no Chrome e pergunta pelo registro por até 10 segundos. Não tire o registro do HTML: o grupo `pwabuilder` do `aplicativo.py` confere as 2 formas.

1. Abra https://www.pwabuilder.com.
2. Cole `https://multipliqueai.com.br` e inicie o teste.
3. Confira o relatório. Clique em "Package For Stores".
4. Escolha a loja, preencha os campos e baixe o pacote.

O endereço do site entra no pacote. Use o domínio próprio, nunca o endereço antigo.

**Android**

| Campo | Valor |
|---|---|
| Package ID | Um nome único, por exemplo `br.com.multipliqueai.app`. Não muda depois da primeira publicação. |
| App name | `MultipliqueAi: rede de apoio` |
| Short name | `MultipliqueAi` |
| Host | O endereço no ar |
| Start URL | `/app/app.html` |
| App version e Version code | `1.0.0.0` e `1`. Suba os 2 a cada envio. |
| Theme color e Navigation color | `#e9f0f3` |
| Splash color | `#e9f0f3` |
| Icon URL | `/imagens/icone-512.png` |
| Maskable icon URL | `/imagens/icone-maskable-512.png` |
| Monochrome icon URL | `/imagens/icone-monochrome-512.png` |
| Manifest URL | `/manifest.webmanifest` |
| Display mode | `Standalone` |
| Fallback behavior | `Custom Tabs` |
| Notification delegation, Location delegation e Google Play billing | desligados |
| Signing key | `New` no primeiro pacote; `Use mine` nos seguintes |

O pacote traz `signing.keystore` e `signing-key-info.txt`. Guarde os 2 fora do repositório: sem eles, não há como atualizar o aplicativo com a mesma chave.

**`assetlinks.json`**: prova que o aplicativo e o site são do mesmo dono. Sem ele, o Android mostra a barra do navegador.

1. Pegue o `assetlinks.json` que vem no pacote.
2. Grave em `web/.well-known/assetlinks.json`. O `montar.mjs` leva a pasta quando ela existe.
3. Se a Play assina o aplicativo, junte a impressão SHA-256 dela. Ela fica no Play Console, em "App integrity".
4. Publique e abra `/.well-known/assetlinks.json` para conferir.

**Windows**: no Partner Center, reserve o nome do aplicativo. Copie Package ID, Publisher ID e Publisher display name para os campos do PWABuilder. Envie o `.msixbundle` e o `.classic.appxbundle` do pacote.

**iPhone e iPad**: preencha Bundle ID, App name, URL e cores. O pacote é um projeto do Xcode: precisa de Mac, de `pod install` e da conta de desenvolvedor da Apple. A Apple pode recusar aplicativo que só repete um site (regra 4.2 da App Store).

### Custo de cada loja

Consultado em 23/12/2026. Instalar pelo navegador não custa nada.

| Loja | Custo | Fonte |
|---|---|---|
| Google Play | US$ 25, 1 vez. Conta pessoal criada depois de 13/11/2023 precisa de teste com 12 pessoas por 14 dias. | https://support.google.com/googleplay/android-developer/answer/6112435 e https://support.google.com/googleplay/android-developer/answer/14151465 |
| Microsoft Store | Sem taxa de registro | https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/partner-center-developer-account |
| App Store | US$ 99 por ano | https://developer.apple.com/programs/ |

### Mudar o ícone ou as telas

```
py -3.12 web/ferramentas/gerar_icones.py [--provas <pasta>]
py -3.12 web/ferramentas/tirar_telas.py
```

Edite só os SVG de `ferramentas/icones/`. O primeiro comando gera todos os PNG, os 2 ícones da aba, as 4 logos (`imagens/logo-*.svg`) e a figura da prévia do link (`imagens/compartilhar.png`, 1200 por 630 px, até 100 KB). Rodar de novo dá os mesmos arquivos. Se o nome ou a fonte mudar, rode antes `py -3.12 web/ferramentas/desenhar_nome.py`, que precisa de `fonttools` e `brotli`. O segundo refaz as 5 telas do manifesto com o modo exemplo.
