# Template Padrão da Aplicação

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 06. Template Padrão da Aplicação | 2.7 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 27/12/2026 | Bruno-LSO | Medida em 360 px; filtros ligados e tabela de janela em tela estreita |
| 1.2 | 27/12/2026 | Bruno-LSO | Faixa de filtros num componente só |
| 1.3 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi e a logo: composições, cores e tamanhos |
| 1.4 | 28/12/2026 | Bruno-LSO | Figura da prévia do link |
| 1.5 | 29/12/2026 | Bruno-LSO | Pé da janela (`pe-janela.js`): erro e botões sempre à vista |
| 1.6 | 29/12/2026 | Bruno-LSO | Material de vidro em 3 alturas, regra do espaço, tempos dos efeitos e 15 larguras |
| 1.7 | 29/12/2026 | Bruno-LSO | Janela de filtros no celular, tela larga sem vazio e relógio único dos números |
| 1.8 | 30/12/2026 | Bruno-LSO | Tela baixa, celular de Gastos e Equipe, tela larga a partir de 1366 px e 17 tamanhos |
| 1.9 | 30/12/2026 | Bruno-LSO | Filtros do celular em toda tela, Hoje em 3 faixas de 1366 a 1919 px, lista do Mapa com contagem e frase única da prévia |
| 2.0 | 30/12/2026 | Bruno-LSO | Etiquetas de filtro em 1 linha no celular e faixa "Você está em" no topo |
| 2.1 | 30/12/2026 | Bruno-LSO | Hoje em janela baixa, faixa "Você está em" em 1 linha e etiqueta curta |
| 2.2 | 30/12/2026 | Bruno-LSO | Os 3 desenhos da Hoje, escolhidos pela medida, e etiqueta em 2 linhas |
| 2.3 | 31/12/2026 | Bruno-LSO | Hoje em janela de 490 a 599 px de altura |
| 2.4 | 31/12/2026 | Bruno-LSO | Cabeçalho de filtros dentro de janela e título que abre e fecha |
| 2.5 | 31/12/2026 | Bruno-LSO | Título que abre e fecha num lugar só, `secao.js`, e botão "Filtros" das listas em janela |
| 2.6 | 31/12/2026 | Bruno-LSO | Hoje com "Ver os dias" aberto |
| 2.7 | 02/01/2027 | Bruno-LSO | Entrada e convite: cartão no centro, sem rolar, e o teclado do celular |

O arquivo `web/css/tokens.css`, versão 10 da identidade, é o único lugar com cor, fonte, raio, espaço e tempo. A forma do vidro (luz, aresta, espessura e sombra) fica no bloco "material" de `web/css/base.css`. Nenhuma tela escreve esses valores por conta própria.

## Identidade visual

O visual é de vidro com espessura: peças translúcidas sobre um fundo com luzes que se movem devagar. O dono do produto aprovou o visual em 23/12/2026, com o tema claro como padrão. Em 28/12/2026, ele pediu mais profundidade e efeitos.

![Ícone do aplicativo: duas faixas cruzadas, turquesa e coral, sobre azul-marinho](img/icone-512.jpg)

*Ícone do aplicativo. Os desenhos de origem estão em `web/ferramentas/icones/`.*

| Regra | Descrição |
|---|---|
| Marca | Turquesa e coral, só como destaque |
| Tema escuro | Azul-marinho, nunca preto |
| Desfoque | Só atrás da janela, o único lugar com conteúdo atrás. As barras têm lugar próprio |
| Navegador sem desfoque | As superfícies ficam opacas e legíveis |

### Cores dos temas

| Token | Uso | Claro | Escuro |
|---|---|---|---|
| `--fundo` | Fundo da página | `#e9f0f3` | `#0a1524` |
| `--vidro` | Cartão | `rgba(255, 255, 255, 0.56)` | `rgba(18, 34, 56, 0.56)` |
| `--vidro-forte` | Barra e janela | `rgba(248, 252, 253, 0.86)` | `rgba(16, 30, 50, 0.86)` |
| `--solido` | Superfície opaca | `#ffffff` | `#16263d` |
| `--tinta` | Texto principal | `#0d1f24` | `#eef5f6` |
| `--tinta-2` | Texto de apoio | `#3a5055` | `#c9d6dc` |
| `--botao` | Botão principal | `#0d1f24` | `#eef5f6` |
| `--multiplica-vivo` | Turquesa da marca | `#14b8a6` | `#2dd4bf` |
| `--abraco-vivo` | Coral da marca | `#ff7a59` | `#ff8f73` |
| `--critico` | Erro e prazo vencido | `#a01c19` | `#ffb9b5` |
| `--bom` | Confirmado | `#0f5e2a` | `#8ff0b0` |
| `--foco` | Contorno do foco | `#05463f` | `#5eead4` |
| `--grafico-1` | Gráfico, 1ª cor | `#0a857a` | `#2dd4bf` |
| `--grafico-2` | Gráfico, 2ª cor | `#3f6fe0` | `#7aa2ff` |

### Material

O vidro tem 3 alturas. Quanto mais alta a peça, mais longa a sombra.

| Altura | Onde | O que tem |
|---|---|---|
| Superfície | Cartão, lista e formulário | Luz dentro, aresta clara em cima, espessura embaixo, sombra de contato e sombra ambiente |
| Elevada | Topo, barra, cabeçalho da tela e aviso | Vidro mais denso e sombra mais longa |
| Janela | Janela no centro | Sombra maior, com o fundo escurecido e desfocado |

1. O bloco entre `material:inicio` e `material:fim`, em `web/css/base.css`, é o único lugar com vidro, luz, aresta, sombra e desfoque.
2. O teste `onda-b14.test.mjs` falha quando outra folha define vidro.
3. O botão é saliente e afunda no toque. O campo de texto é cavado.
4. A lista longa é 1 superfície só. A linha não tem vidro próprio.
5. O texto direto sobre o fundo usa só `--tinta`. O texto de apoio em `--tinta-2` fica sobre vidro.

### Contraste

`web/ferramentas/contraste.py` mede cada texto e cada borda sobre o pior fundo, com a luz mais forte atrás do vidro. Em 29/12/2026, mediu 568 pares. Nenhum ficou abaixo do mínimo. O mínimo do texto é 4,5:1. `larguras.py` repete a medida na tela pronta, no pior pixel atrás de cada texto.

### Tipografia

A fonte é 1 só, Geist, servida pelo próprio site. Os algarismos têm largura igual.

| Token | Peso e tamanho | Uso |
|---|---|---|
| `--t-display` | 700, 40/42 px | Título de abertura |
| `--t-titulo` | 700, 30/34 px | Título da tela |
| `--t-subtitulo` | 650, 18/24 px | Título de seção e de cartão |
| `--t-abertura` | 400, 16/24 px | Texto de abertura |
| `--t-corpo` | 400, 14/21 px | Texto comum |
| `--t-legenda` | 400, 13/18 px | Legenda |
| `--t-numero-grande` | 700, de 44 a 76 px | Número principal |
| `--t-numero` | 700, de 28 a 38 px | Número do cartão |
| `--t-rotulo` | 600, 12/16 px | Rótulo |

### Espaço, raio, sombra e tempo

| Grupo | Valores |
|---|---|
| Espaço | 4, 8, 12, 16, 24 e 32 px |
| Raio | 10, 14, 18 e 22 px, e pílula |
| Sombra | 1 por altura do material: `--alto-1`, `--alto-2` e `--alto-3` |
| Tempo | rápido 180 ms; troca de tela 240 ms; entrada, barra, contagem e pulso 320 ms; 1 volta do fundo 48.000 ms |

## Layout

| Peça | Medida |
|---|---|
| Largura do conteúdo | A tela inteira, com margem de 12 a 48 px (`--margem`) |
| Linha de texto | Até 80 letras |
| Destinos no topo | A partir de 900 px de largura, e no celular deitado |
| Destinos no rodapé | Abaixo de 900 px |
| Alvo de toque | 44 px |
| Área segura | Respeita o recorte da câmera e a barra de gestos |

Regras de composição:

1. O detalhe abre em janela no centro. Nada abre de lado.
2. Só 1 janela por vez. Abrir outra troca o conteúdo da mesma janela.
3. Cada tela tem 1 cabeçalho com a contagem, a busca, os filtros e a ação principal.
4. Todo número diz a medida e abre a lista que o compõe.
5. A ajuda fica atrás do botão "?". A tela não carrega explicação solta.
6. Formulário longo vira passos.
7. Texto curto, com verbo no início do botão.

## Responsividade

As telas são medidas em 17 tamanhos, nos 2 temas. As larguras são 280, 320, 360, 390, 430, 768, 1024, 1366, 1600, 1864, 1920, 2560, 3840 e 5120 px. Somam-se o celular deitado (844 × 390 px), o notebook baixo (1365 × 600 px) e o zoom de 200% (683 × 384 px).

A regra do espaço fica em 1 linha de `tokens.css`, `--letra`. Toda medida é em `rem` e segue a letra.

| Tela | Letra base |
|---|---|
| Até 1920 × 1080 px | 16 px |
| 2560 × 1440 px | 20,7 px |
| 3840 × 2160 e 5120 × 2160 px | 30 px |

| Faixa | Comportamento |
|---|---|
| Até 599 px | Com 4 filtros ou mais, os desligados ficam na janela "Filtros". Os ligados continuam à vista, com o "x" |
| Até 599 px, em Gastos e Equipe | Todo filtro e a visão "Por pessoa" ficam na janela "Filtros". Os totais ocupam 1 linha, e os pedidos de acesso começam recolhidos |
| Até 599 px, com altura até 560 px | O cabeçalho afina, e cada pessoa ocupa 4 linhas curtas. Os totais e os pedidos vêm depois da lista |
| Antes do login, em todo tamanho | Cada etapa de Entrar é 1 cartão no centro exato da tela e não rola. O convite fica no centro e vem em passos quando o cadastro não cabe |
| Entrar, altura até 560 px e largura de 560 px ou mais | Os campos ficam lado a lado, com a mesma largura. O botão continua no eixo |
| Entrar, com o teclado do celular aberto | O cartão se arruma na parte à vista. Ficam a marca, os campos e o botão. Com o celular deitado, só os campos e o botão |
| Até 899 px | Destinos no rodapé. Números e filtros quebram linha |
| Altura até 520 px | Destinos no topo e barras finas. O cabeçalho alto rola com o miolo |
| De 900 px em diante | Destinos no topo |
| Tela larga | O conteúdo ganha colunas: Hoje, Gestão e Mapa |
| De 1366 px em diante | O conteúdo curto cresce por igual, até 1,6 vez. As linhas dos cartões e das tabelas dividem a altura que sobra. Vazio, erro e formulário curto ficam no centro |

O teste procura rolagem lateral, sobreposição no início, no meio e no fim da rolagem, palavra quebrada, texto cortado, linha com mais de 80 letras e contraste baixo. Em 1366 px ou mais, procura também faixa vazia maior que 25% da altura do miolo.

## Logo

O símbolo é o do ícone do aplicativo: 2 faixas cruzadas, turquesa e coral, sobre azul-marinho. O nome tem 1 grafia só: MultipliqueAi, com M e A maiúsculos.

| Composição | Arquivo em `web/imagens/` | Uso |
|---|---|---|
| Horizontal | `logo-claro.svg` e `logo-escuro.svg` | Fora da tela: documento, apresentação e rede social |
| Empilhada | `logo-empilhada-claro.svg` e `logo-empilhada-escuro.svg` | Espaço quadrado ou estreito |
| Símbolo | `icone-*.png` e `favicon.svg` | Ícone do aplicativo e da aba |
| Figura da prévia do link | `compartilhar.png`, 1200 por 630 px | Prévia do convite e da entrada no WhatsApp e em rede social. É a mesma em todo link |

Regras:

- "claro" e "escuro" no nome do arquivo dizem o tema do fundo.
- Nos arquivos SVG, o nome é contorno da fonte Geist, peso 700. O arquivo não depende de fonte instalada.
- Na barra do app, o nome é texto em Geist, com o símbolo ao lado. Abaixo de 320 px, o símbolo mede 24 px e o nome 14 px. O nome fica em 1 linha.
- Abaixo de 32 px, o símbolo usa o desenho simples, sem volume.
- Não mude as cores das faixas, não separe "Multiplique" de "Ai" e não use só parte do nome.

`web/ferramentas/gerar_icones.py` gera os arquivos. `desenhar_nome.py` refaz o contorno do nome, só quando o nome ou a fonte muda.

## Iconografia

Os ícones são desenhos SVG em linha, no arquivo `web/js/componentes/icones.js`. O ícone acompanha o texto. A tela não usa emoji.

O aplicativo tem 16 ícones no manifesto: 13 comuns, 2 com margem para recorte e 1 de uma cor só.

## Componentes

| Componente | Arquivo em `web/js/componentes/` | Regra |
|---|---|---|
| Janela | `janela.js` | No centro, 1 por vez. Esc volta 1 passo ou fecha |
| Número | `numero.js` | Valor, medida e a lista que abre |
| Lista | `lista.js` | Tabela no computador, cartões no celular. Em janela, os filtros que não cabem na linha ficam atrás do botão "Filtros", ou "Filtros (2)" com 2 ligados, e abrem no lugar |
| Cabeçalho | `cabecalho.js` | Contagem, busca, filtros com "x" e ação principal. Dentro de uma janela (`emJanela`), sai o nome, que já é o título dela |
| Título que abre e fecha | `secao.js`, função `tituloQueAbre` | Seta para a direita, fechado; para baixo, aberto. Área de toque de 44 px e `aria-expanded`. Vale nas tabelas de Cenários, em "Votos dos candidatos", em "Ver os dias" e em "Ver as candidaturas". A árvore de Quem trouxe quem usa o mesmo desenho, `ramo`, de `icones.js` |
| Faixa de filtros | `faixa-filtros.js` | Até 1240 px, os filtros ligados e "Limpar filtros" ficam na 1ª caixa, e os desligados, na 2ª. As 2 quebram linha. Vale em toda tela com filtro. Abaixo de 600 px, com qualquer número de filtros, mostra o botão "Filtros", com o número de ligados. A ação principal e as etiquetas ligadas dividem a mesma linha. Com 2 filtros ligados ou mais, as etiquetas que não cabem viram "+N", que abre a janela. "Limpar filtros" fica na janela, e na linha quando cabe. 1 etiqueta sozinha que não cabe mostra só o valor. Se ainda não cabe, o valor fica em 2 linhas, sem partir palavra. Se nem assim cabe, em 280 px de largura, o botão de incluir também fica em 2 linhas. O leitor de tela ouve o texto inteiro |
| Janela de filtros | `janela-filtros.js` e `telas/mais-filtros.js` | 1 campo por filtro, aplicados de 1 vez. A 2ª é a da Rede |
| Tela larga | `encher.js` | Acha o tamanho do conteúdo curto em 1366 px ou mais |
| Passos | `passos.js` | Formulário longo dividido |
| Estado | `estado.js` | Carregando, vazio e erro, sempre com a próxima ação |
| Aviso | `aviso.js` | Resposta curta, com Desfazer quando cabe |
| Ajuda | `ajuda.js` | O "?" de cada seção |
| Busca | `busca.js` | Telas, ações, pessoas e cidades. 1 por vez: com ela aberta, Ctrl K só devolve o foco ao campo |
| Navegação | `navegacao.js` | Barra do topo e do rodapé |
| Escolha em lista | `escolha-lista.js` | Lista com busca, no lugar de texto livre |
| Ações do link | `acoes-link.js` e `qr.js` | WhatsApp, copiar e QR |
| Prévia | `previa.js` | O convite como o apoiador vê. `fraseDoPedido` é o único lugar da frase sobre o que o convite pede |
| Senha | `senha.js` e `senha-inicial.js` | Troca de senha e senha que aparece 1 vez |
| Espera | `espera.js` | Contagem depois de senha errada |
| Instalar | `instalar.js` | Botão ou passo a passo, conforme o aparelho |
| Tema | `tema.js` | Claro ou escuro, guardado no aparelho |

Os campos de formulário ficam em `web/js/campos/`, 1 arquivo por campo.

## Movimento

Todos os efeitos ficam em `web/js/efeitos.js`.

1. O valor final já está na página. O efeito não segura a leitura nem o clique.
2. Com "reduzir movimento" ligado no aparelho, nada roda.
3. Com 4 quadros seguidos acima de 32 ms, o módulo leva tudo ao estado final. Na 3ª abertura assim, os efeitos com fim param até a página recarregar.
4. Nada se move com a aba escondida nem com a janela aberta.
5. Todo efeito dura de 120 a 320 ms. Só o fundo é lento, numa camada só.
6. Os números e o anel andam no mesmo relógio, em passos de 48 ms.

| Efeito | Quando |
|---|---|
| Fundo vivo | Sempre, 1 volta em 48 s |
| Entrada em sequência e reflexo no vidro | 1 vez, ao abrir a tela |
| Anel, barras e números que contam | 1 vez, ao abrir a tela. O que aparece durante a rolagem já vem com o valor final |
| Troca de tela com profundidade | Ao mudar de destino |
| Janela que nasce do botão tocado | Ao abrir a janela |
| Luz do ponteiro e inclinação do cartão | Só com mouse |

## Acessibilidade

| Item | Regra |
|---|---|
| Teclado | Todo controle recebe foco, com contorno visível |
| Leitor de tela | Rótulo em campo e botão. A janela prende o foco |
| Cor | A situação tem texto, além da cor |
| Idioma | `pt-BR` declarado |

A verificação automática é o grupo `teste_acessibilidade`. O teste com leitor de tela real está **não iniciado**.

Telas em [04. Projeto de Interface](04-Projeto%20de%20Interface.md).

## Pé da janela

`web/js/componentes/pe-janela.js` é o único lugar do pé. Ele recebe a mensagem de erro e os botões, nessa ordem.

1. O pé fica preso ao fim da janela, com fundo opaco. Só o miolo rola.
2. O campo que recebe o foco nunca fica atrás do pé.
3. Em tela de até 520 px de altura, o pé fica mais baixo, com os botões lado a lado.
4. Toda janela nova com botão de gravar usa este componente.

## Hoje no computador

| Desenho | O que mostra |
|---|---|
| `quadro`, a partir de 1920 px | 2 lados. À esquerda, a rede, os números e as entradas. À direita, "Fazer agora", as fontes e quem entrou |
| `faixas`, a partir de 1366 px | 3 faixas. Em cima, a rede e "Fazer agora". No meio, os números em 1 linha. Embaixo, as entradas, quem entrou e as fontes. Cada linha de lista tem 44 px |
| `partes`, a partir de 1366 px, com 490 px de altura ou mais | 2 alturas de tela, com as mesmas faixas e o botão "Mais abaixo" |

`desenhoDaHoje`, em `js/telas/inicio.js`, mede a tela e usa o 1º desenho que cabe inteiro, na ordem da tabela. É o único lugar da escolha. O CSS só lê `data-hoje`. No modo exemplo, `quadro` pede cerca de 1064 px de altura de janela. `faixas` pede cerca de 752 px em 1366 px de largura e menos de 740 px em 1920 px.

Nos 2 primeiros desenhos, `encher.js` aumenta o conteúdo até ele ocupar a altura.

De 1366 a 1919 px, a faixa "Você está em" fica dentro do topo. Assim, a Hoje aberta pela organização também cabe inteira. Nas outras larguras, a faixa fica abaixo do topo. A exceção é a janela de 1920 px ou mais de largura com até 899 px de altura: a faixa também fica no topo.

Nome comprido na faixa fica em 1 linha, com reticências. O nome inteiro está no título e no leitor de tela.

"Ver os dias" aberto, de 1240 px de largura em diante:

1. Os cartões vizinhos não mudam de altura nem de lugar.
2. A lista de dias rola dentro do cartão "Entradas por dia".
3. O gráfico fica à esquerda, com metade da largura, e a lista à direita. As barras continuam a abrir o dia.
4. Ao abrir, a lista mostra só dias inteiros: 3 em 1366 × 768 px e 5 em 1920 × 1080 px.

Abaixo de 1240 px, a lista abre embaixo do título, e a tela rola.

No desenho `partes`:

1. Em cima ficam a rede, "Fazer agora" e os números, inteiros.
2. O botão "Mais abaixo" diz os cartões que faltam e rola até eles.
3. Embaixo ficam as entradas, quem entrou e as fontes, inteiros.
4. A menor altura em que tudo isso vale, com letra de 12 px, é 490 px. Abaixo dela, na Liderança, o botão "Mais abaixo" sai da vista.
