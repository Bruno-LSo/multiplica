# Template Padrão da Aplicação

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 06. Template Padrão da Aplicação | 1.4 | 28/12/2026 | Bruno-LSO |
| 1.5 | 29/12/2026 | Bruno-LSO | Pé da janela (`pe-janela.js`): erro e botões sempre à vista |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 27/12/2026 | Bruno-LSO | Medida em 360 px; filtros ligados e tabela de janela em tela estreita |
| 1.2 | 27/12/2026 | Bruno-LSO | Faixa de filtros num componente só |
| 1.3 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi e a logo: composições, cores e tamanhos |
| 1.4 | 28/12/2026 | Bruno-LSO | Figura da prévia do link |

O arquivo `web/css/tokens.css`, versão 10 da identidade, é o único lugar com cor, fonte, raio, espaço, sombra e tempo. Nenhuma tela escreve esses valores por conta própria.

## Identidade visual

O visual é de vidro: cartões translúcidos sobre um fundo com 3 luzes que se movem devagar. O dono do produto aprovou o visual em 23/12/2026, com o tema claro como padrão.

![Ícone do aplicativo: duas faixas cruzadas, turquesa e coral, sobre azul-marinho](img/icone-512.jpg)

*Ícone do aplicativo. Os desenhos de origem estão em `web/ferramentas/icones/`.*

| Regra | Descrição |
|---|---|
| Marca | Turquesa e coral, só como destaque |
| Tema escuro | Azul-marinho, nunca preto |
| Desfoque | Só onde passa conteúdo atrás: barras e janela |
| Navegador sem desfoque | As superfícies ficam opacas e legíveis |

### Cores dos temas

| Token | Uso | Claro | Escuro |
|---|---|---|---|
| `--fundo` | Fundo da página | `#e9f0f3` | `#0a1524` |
| `--vidro` | Cartão | `rgba(255, 255, 255, 0.62)` | `rgba(24, 42, 66, 0.62)` |
| `--vidro-forte` | Barra e janela | `rgba(248, 252, 253, 0.86)` | `rgba(16, 30, 50, 0.88)` |
| `--solido` | Superfície opaca | `#ffffff` | `#16263d` |
| `--tinta` | Texto principal | `#0d1f24` | `#eef5f6` |
| `--tinta-2` | Texto de apoio | `#3a5055` | `#c3d1d8` |
| `--botao` | Botão principal | `#0d1f24` | `#eef5f6` |
| `--multiplica-vivo` | Turquesa da marca | `#14b8a6` | `#2dd4bf` |
| `--abraco-vivo` | Coral da marca | `#ff7a59` | `#ff8f73` |
| `--critico` | Erro e prazo vencido | `#a01c19` | `#ffb9b5` |
| `--bom` | Confirmado | `#0f5e2a` | `#8ff0b0` |
| `--foco` | Contorno do foco | `#0a7468` | `#5eead4` |
| `--grafico-1` | Gráfico, 1ª cor | `#0a857a` | `#2dd4bf` |
| `--grafico-2` | Gráfico, 2ª cor | `#3f6fe0` | `#7aa2ff` |

### Contraste

`web/ferramentas/contraste.py` mede cada texto e cada borda sobre o pior fundo, com a luz mais forte atrás do vidro. Em 24/12/2026, mediu 504 pares. Nenhum ficou abaixo do mínimo. O mínimo do texto é 4,5:1.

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
| Sombra | pequena, média, padrão e alta |
| Tempo | rápido 180 ms, entrada 500 ms, barra 700 ms, contagem 1.400 ms, luz do fundo 16.000 ms |

## Layout

| Peça | Medida |
|---|---|
| Largura máxima do conteúdo | 1.360 px |
| Barra do topo | 66 px, a partir de 900 px de largura |
| Barra do rodapé | 68 px, abaixo de 900 px |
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

As telas são medidas em 8 larguras: 280, 320, 360, 390, 768, 1366, 1920 e 2560 px, nos 2 temas.

| Faixa | Comportamento |
|---|---|
| Até 767 px | Destinos no rodapé. Os números de Hoje ficam numa faixa que desliza |
| De 768 a 899 px | Destinos no rodapé. Os números de Hoje ficam em grade |
| De 900 px em diante | Destinos no topo |
| Acima de 1.360 px | O conteúdo fica centralizado |

O teste procura rolagem lateral da página, sobreposição, palavra quebrada e texto cortado.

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
| Lista | `lista.js` | Tabela no computador, cartões no celular |
| Cabeçalho | `cabecalho.js` | Contagem, busca, filtros com "x" e ação principal |
| Faixa de filtros | `faixa-filtros.js` | Até 1240 px, os filtros ligados e "Limpar filtros" quebram linha, sempre à vista. Os desligados rolam de lado. Vale em toda tela com filtro |
| Passos | `passos.js` | Formulário longo dividido |
| Estado | `estado.js` | Carregando, vazio e erro, sempre com a próxima ação |
| Aviso | `aviso.js` | Resposta curta, com Desfazer quando cabe |
| Ajuda | `ajuda.js` | O "?" de cada seção |
| Busca | `busca.js` | Telas, ações, pessoas e cidades |
| Navegação | `navegacao.js` | Barra do topo e do rodapé |
| Escolha em lista | `escolha-lista.js` | Lista com busca, no lugar de texto livre |
| Ações do link | `acoes-link.js` e `qr.js` | WhatsApp, copiar e QR |
| Prévia | `previa.js` | O convite como o apoiador vê |
| Senha | `senha.js` e `senha-inicial.js` | Troca de senha e senha que aparece 1 vez |
| Espera | `espera.js` | Contagem depois de senha errada |
| Instalar | `instalar.js` | Botão ou passo a passo, conforme o aparelho |
| Tema | `tema.js` | Claro ou escuro, guardado no aparelho |

Os campos de formulário ficam em `web/js/campos/`, 1 arquivo por campo.

## Movimento

Todos os efeitos ficam em `web/js/efeitos.js`.

1. O valor final já está na página. O efeito não segura a leitura nem o clique.
2. Com "reduzir movimento" ligado no aparelho, nada roda.
3. Se o aparelho não acompanha, o módulo leva tudo ao estado final.
4. Nada se move com a aba escondida.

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
