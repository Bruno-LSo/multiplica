# Multiplica: base da web

Site estático em módulos ES, sem framework e sem build. Autor: Bruno-LSO.

## Páginas

| Página | Para quê |
|---|---|
| `convite.html` | Link de convite em 1 tela e a tela Meus dados (pedido do titular). Em produção, `endereco/<slug>`. Em teste local, `convite.html?c=<slug>`. |
| `app/entrar.html` | Login próprio: e-mail e senha, "Manter neste aparelho", troca obrigatória da senha inicial, "Esqueci a senha" e escolha do acesso numa janela no centro. |
| `app/app.html` | Casca do app com até 4 destinos. Candidatura: Hoje, Rede, Convites e Gestão. Liderança: Hoje, Rede (só a rede dela) e Convites. Organização: Candidaturas, Convites e Gestão. Plataforma: Organizações e Gestão. A busca (Ctrl K) e a conta ficam no topo. |
| `app/sem-conexao.html` | Tela do aplicativo sem internet, com "Tentar de novo". Não mostra número guardado. |

## Casca do app

`js/rotas-app.js` é o mapa: destinos da barra, visões da Rede, cartões de Gestão, ações da busca e endereços antigos. Quem vê o quê vem de `destinos`, em `meus_acessos`. O mapa só diz qual destino do banco abre cada tela.

- **Barra**: no topo, a partir de 900 px. Abaixo disso, fixa no rodapé.
- **Hoje** (`#/hoje`): a rede e a meta, Fazer agora, os outros números de `inicio` (no celular, numa faixa que desliza de lado), entradas por dia, quem entrou agora e as fontes que mais cresceram.
- **Rede** (`#/rede?visao=`): 1 cabeçalho fixo e 3 visões, `lista`, `rede` (Quem trouxe quem) e `mapa`, com os mesmos filtros. Detalhe em "Tela Rede".
- **Convites** (`#/convites`): 1 tela com o cabeçalho fixo. Detalhe em "Convites por dentro".
- **Gestão** (`#/gestao`): 1 cartão por assunto, com 1 número ou 1 situação. Candidatura: Equipe, Perfis, Metas, Cenários, Aliados, Gastos, Planilhas, Histórico, Ajustes e Frente. Organização: Acessos, Perfis, Marca e Histórico. Plataforma: Administradores, Acessos e Histórico. Cada assunto tem endereço próprio e "Voltar para Gestão". Detalhe em "Gestão por dentro". A Liderança não tem Gestão: Planilhas fica no fim da Lista. Planilhas traz só as que não têm lista própria: pessoas e lideranças saem da Rede. O perfil que não abre a Lista continua com as 2 em Planilhas.
- **Conta**: o botão com o nome abre Minha conta, tema, Trocar de acesso, Instalar o aplicativo (só quando o navegador deixa) e Sair.
- **Busca** (`js/componentes/busca.js`): telas, visões, ações, pessoas e cidades. Pessoa só aparece para quem abre a Lista. Cidade vem da lista de municípios do filtro e abre a Rede com ele; a malha do mapa não é baixada. A ação abre a tela e aciona o botão com o `data-acao` dela.
- **Endereços antigos**: `#/inicio`, `#/pessoas`, `#/minha_rede` e `#/mapa` abrem o lugar novo, com os parâmetros. Na Rede, `visao=liderancas`, `visao=pedidos`, `visao=regioes`, `pessoa=` e `indicador=` viram o filtro ou a janela de hoje.

## Convite

`js/convite.js` é 1 tela: quem chamou, nome, celular, cidade, autorizações e 1 botão. "Mais sobre você" fica recolhido e guarda como a pessoa quer aparecer, o CEP e os opcionais que a campanha ligou. A cidade vem da lista com busca; "Bom Jesus, PI" busca só no estado. Em 390x844 o botão fica à vista sem rolar, também com o maior texto que o banco aceita (140 caracteres).

O link de candidatura não é convite de pessoa. A página mostra só o aviso: o endereço se cola em Gestão, Frente.

## Convites por dentro

`js/telas/convites.js` junta o seu link, os convites da campanha e os de equipe. Cada cartão mostra o link, o dono, as visitas, quantas pessoas entraram e as ações: WhatsApp, copiar, QR e pausar (com Desfazer). O número de pessoas abre a Rede com o filtro daquele convite. Criar convite abre 1 janela.

- O banco não muda nome, dono nem prazo de um convite. A tela não oferece essa ação.
- O link de equipe cadastra a pessoa na rede e não cria acesso. A tela diz isso e manda a Gestão, Equipe.

## Gestão por dentro

`js/componentes/cabecalho.js` (`Painel`) é o cabeçalho fixo de Convites e de cada assunto: contagem ("4 de 11 acessos"), busca, filtros com "x", Baixar planilha e a ação principal. O filtro vai no endereço. O miolo é a tabela da `Lista` ou cartões. `js/componentes/passos.js` divide o formulário longo em passos: perfil, cenário, ajustes, nova candidatura, Frente e Partido.

| Assunto | Arquivo em `js/telas/` |
|---|---|
| Equipe, Perfis e Acessos | `equipe.js` |
| Metas | `metas.js` |
| Cenários | `simular.js` (endereço `#/simular`) |
| Aliados | `aliados.js` |
| Gastos | `gastos.js`, com as visões Cada gasto e Por pessoa |
| Ajustes e Frente | `ajustes.js` |
| Planilhas | `planilhas.js` |
| Histórico | `historico.js` |
| Marca e convite da organização | `organizacao.js` |
| Organizações, Administradores, Acessos e Histórico da plataforma | `plataforma.js` |

- **Perfil criado pela equipe**: o banco só responde Equipe, Perfis, Ajustes, Frente e Histórico ao Acesso total. Com outro perfil, o assunto não vira cartão. Uma nota diz o motivo e com quem falar.
- **Baixar planilha** (`baixar-lista.js`): Equipe, Gastos e Histórico da candidatura saem do banco, com registro no Histórico. As outras saem da lista à vista, sem registro.
- **Planilha do Histórico**: o banco para em 20.000 linhas. Se o filtro passa disso, a tela avisa e o nome do arquivo diz "cortado". A da plataforma vai até 2.000 linhas.
- **Soma da plataforma**: a candidatura ligada a 2 organizações conta 1 vez.

## Tela Rede

`js/telas/rede.js` tem o cabeçalho: contagem, visão, busca, filtros e Baixar planilha. O estado inteiro mora em `js/telas/rede-estado.js` e vai no endereço. Cada mudança é 1 passo do Voltar do navegador.

| Filtro | Lista | Quem trouxe quem | Mapa |
|---|---|---|---|
| Grupo: Lideranças, Entraram em 7 dias, Falta chamar e os de Mais filtros (1 por vez) | sim | sim | sim |
| Celular | sim | sim | sim, sem outro grupo |
| Cidade | sim | sim | sim |
| Região, Papel, Rede social, busca, Minha rede, Rede de, Fonte, Link, datas | sim | sim | não |
| Indicada por | sim | não | não |
| Pedidos de exclusão (sozinho) | sim | não | não |

- **Filtro que não vale na visão**: o controle fica desligado, com o motivo escrito nele. Se já estava ligado, a visão diz qual é e não mostra número.
- **Lista** (`pessoas.js`): `pessoas_listar` com o filtro. Com Lideranças, entram as colunas de `liderancas.js`. Os números vêm de `rede_abrir`, só da página à vista, até 4 chamadas ao mesmo tempo. Célula que falha diz "não carregou".
- **Quem trouxe quem** (`arvore.js`): os ramos vêm de `rede_abrir`, só quando abrem, de 30 em 30 pessoas, com "Carregar mais". Com filtro, cada número vem de `pessoas_listar`, por `sub_rede_de` e `indicado_por`. Cada lote com filtro para em 40 chamadas dessa conta, 4 ao mesmo tempo.
- **Mapa** (`mapa.js`): `mapa_dados` com o grupo do filtro. As medidas "Entraram em 7 dias" e "Lideranças" ligam o filtro do mesmo nome. Tocar no município liga o filtro Cidade. Regiões abre em janela (`regioes.js`).
- **Busca por nome** (`rede-dados.js`): o perfil que não vê nomes não busca por nome. A tela responde igual, exista a pessoa ou não.
- **Contagens guardadas** (`rede-dados.js`): a mesma conta não vai 2 vezes ao banco. Uma gravação ou uma visita nova à tela limpa tudo.

## Visual

- `css/tokens.css` é a versão 10 da identidade e o único lugar com cor, fonte, raio, espaço, sombra e tempo. O tema claro é o padrão. O escuro é azul-marinho.
- O fundo tem 3 luzes que derivam devagar. O cartão é translúcido sobre elas. O desfoque (`backdrop-filter`) fica onde passa conteúdo atrás: barras e janela. Sem suporte a desfoque, as superfícies ficam opacas.
- A fonte é uma só, Geist, com algarismos de largura igual.
- `js/efeitos.js` tem todos os efeitos. Nenhuma tela escreve animação própria. Com "reduzir movimento", nada roda. Se os quadros atrasarem, o módulo leva tudo ao estado final.

## Modo dos dados

O padrão é `supabase`: a tela chama as funções do schema `multiplica` por `fetch` (`js/rpc.js`). Abra qualquer página com `?modo=exemplo` para usar os dados fictícios; a escolha fica na aba até `?modo=supabase`. Detalhe em `js/config.js`.

As funções do login próprio (`entrar`, `sair`, `conta_minha`, `senha_trocar`) seguem a seção 8 do desenho. A web segue o contrato da versão 5 do banco (`banco/LEIA-ME.md`). Em 07/12/2026, as 73 funções de `js/dados.js` estão em produção com os mesmos nomes e parâmetros, na mesma ordem (conferido no `pg_proc` e em `information_schema.parameters`). O teste de contrato confere cada uma contra a última definição nas migrações. O servidor de exemplo devolve o mesmo formato do banco: por exemplo, `gasto_listar` devolve `{gastos, totais}`.

Versão 5 na tela:

- Nome que aparece (D22): o convite tem "Como quer aparecer" em "Mais sobre você"; Minha conta, na janela da conta, muda o nome (`conta_nome_mudar`) e troca a senha com o mesmo formulário da entrada (`js/componentes/senha.js`). A tela mostra o nome que o banco manda. A linha "Nome completo" aparece na ficha, na Equipe, nos Acessos da plataforma e nos pedidos de exclusão, só quando é diferente.
- Aparecer ou não (D21, D23): o que aparece da organização no convite fica em `js/apresentacao.js`; as escolhas da Marca e do Criar ficam em `js/exibicao.js`, que o convite não baixa. A Frente nasce com "Nada"; o Partido, com a marca. Com "Nada", nenhuma tela da candidatura e nenhum convite mostram a organização. A faixa "Você está em" continua para quem entrou pela organização.
- Dados da candidatura: "Mudar dados" (`js/telas/mudar-dados.js`, campos em `js/campos/candidatura.js`) chama `organizacao_candidatura_ajustar` ou `plataforma_candidatura_mudar` e manda só o que mudou. Na Frente, a organização não vê partido nem número; a plataforma muda os 2. Em Ajustes, esses dados ficam só para ler.

No modo exemplo, a senha de todos os perfis de teste é `exemplo-2026`. Perfis: Acesso total, Liderança, Partido, Frente, Financeiro, Plataforma e Primeiro acesso. O exemplo das telas de gestão fica em `exemplo/gestao.json` e `js/exemplo/gestao.js`. No exemplo, as mudanças de nome, de exibição e de dados da candidatura ficam guardadas na aba, como a troca de senha.

## Pastas

| Pasta | Conteúdo |
|---|---|
| `css/` | `tokens.css` (único lugar com cor, fonte, raio e espaço), `base.css`, `telas.css` (convite, entrada e páginas de erro) `aplicativo.css` (entrada, app e tela sem conexão) e `app.css` (só o app carrega). |
| `js/dados.js` e `js/rpc.js` | Camada de dados: uma função por função do banco, com os mesmos parâmetros. Sessão no cabeçalho `x-multiplica-sessao`. |
| `js/rotas-app.js` | Mapa do app: destinos, visões, cartões, ações da busca e endereços antigos. |
| `js/efeitos.js` | Todos os efeitos de movimento. |
| `js/gravacao.js` | A lista única das funções que só leem. A leitura tenta de novo sozinha em falha de rede. A gravação vai 1 vez só; sem resposta, a tela oferece "Tentar de novo" e confere antes se o banco já gravou. |
| `js/formato.js` | O único lugar que escreve número, percentual, reais, data e hora, no fuso de Brasília, e que lê número digitado. Tem as máscaras de reais e de inteiro. `testes/formato.test.mjs` falha se outro arquivo formatar por conta própria. |
| `js/regras.js` | Normalização dos campos e regra da senha nova, iguais às do banco. Parte da meta (1 casa, por corte) e previsão da meta. |
| `js/referencias.js` | Cargos, tipos de gasto, partidos e formas de pagamento, iguais às cargas do banco (o teste confere). |
| `js/csv.js` | Planilha CSV para o Excel: BOM, ponto e vírgula, identificador como texto e proteção contra fórmula. É o único lugar que monta CSV; as colunas de pessoas ficam em `js/telas/planilha-pessoas.js`. |
| `js/campos/` | Um arquivo por campo de formulário. |
| `js/componentes/` | Janela, Numero, Lista, Estado, Ajuda, Aviso, Cabecalho (Painel), Passos, Acoes do link, Navegacao, Busca, Escolha em lista (com busca), Tema, Icones, QR, Escolha do acesso, Senha inicial, Senha (campo e troca de senha), Prévia, Seção com o "?", Copiar e Endereço pelo nome. A janela nunca empilha: abrir outra troca a página dentro da mesma janela. |
| `js/telas/` | Telas do app, carregadas só ao abrir. `geo.js` projeta o mapa; `ajudas.js` guarda os textos do "?". |
| `app/` | As páginas do aplicativo e o `versao.json`, que liga e desliga o service worker. |
| `sw.js` e `js/servico.js` | Service worker e o lado dele na página. Ver "Aplicativo instalável". |
| `manifest.webmanifest`, `imagens/`, `favicon.svg` e `favicon.ico` | Manifesto, ícones, telas do manifesto e ícone da aba. |
| `ferramentas/icones/` | Os 3 desenhos do ícone, em SVG: `icone.svg` (com volume), `simples.svg` (24 px) e `monocromatico.svg`. |
| `dados/geo/` | Malha dos municípios, 1 arquivo por UF, com nome e população. Carrega só ao abrir o Mapa. Gerada por `ferramentas/copiar_geo.py`. |
| `exemplo/` | Dados fictícios gerados por `ferramentas/gerar_exemplo.py`. |
| `vendor/` e `fontes/` | Cópias locais das bibliotecas e das fontes. Ver `vendor/LEIA-ME.md`. |
| `testes/` | Testes de regra, de navegador e de largura. |

## Como abrir

Sirva a pasta `web/` por HTTP. Módulo ES não abre por `file://`.

No ar, a web fica em https://multiplica.bruno-ls.workers.dev (Worker da Cloudflare). O convite abre por `endereco/<slug>`; a entrada, por `/` ou `/entrar`; o app, por `/app`. A entrada e o app moram em `/app/`; os endereços antigos (`/entrar.html` e `/app.html`) levam para lá. Esta pasta não vai inteira ao ar: `testes/`, `ferramentas/` e os LEIA-ME ficam fora. Publicação, rotas, cabeçalhos e palavras reservadas em `publicacao/LEIA-ME.md`.

`js/config.js`: o modo padrão é `supabase`. `ENDERECO_PUBLICO` vazio usa o endereço em uso; com domínio próprio, fixe o domínio ali.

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

`paralelo.py` divide a bateria em partes e usa 1 Chrome só. `navegador.py` e `larguras.py` também rodam sozinhos: `py -3.12 web/testes/larguras.py [--tema claro|escuro] [--larguras 390,768] [--telas simular,ajustes]`. Com `--servidor 127.0.0.1:8787`, `paralelo.py navegador` roda contra o `wrangler dev`, com a CSP ligada. Não rode `node --test publicacao/testes/` com o `wrangler dev` aberto: o teste monta o pacote de novo e o servidor passa a responder erro 500.

- `contraste.py` mede cada texto e cada borda sobre o pior fundo: a luz mais forte atrás do vidro.
- `peso.py` soma os arquivos do primeiro carregamento, sem os do modo exemplo. "App" vai até a tela Hoje pronta. "App inteiro" soma a janela da lista e a ficha, que carregam 1 segundo depois.
- `fluidez.py` mede o tempo de quadro em 390 px com a CPU 4 vezes mais lenta.
- `numeros.py` confere cada número por 2 caminhos: o que a tela mostra e a conta feita em Python, direto de `exemplo/*.json`. O total da lista que o número abre entra na conferência. Rode depois de mudar número, rótulo ou dado de exemplo.
- `tempo.py` mede o tempo até a tela ficar pronta e as chamadas ao banco, com rede e CPU reduzidas. Com `--raiz`, mede outra cópia da web, para comparar antes e depois.
- O grupo `teste_texto_com_codigo`, do `navegador.py`, põe código HTML em todo texto do exemplo. Nenhum elemento pode nascer dele. Texto do banco entra na página sempre por `esc()`.

Os testes de navegador usam o Chrome instalado, o modo exemplo e servem as páginas por interceptação de rota. Nenhum teste chama a internet: o ViaCEP e o WhatsApp são simulados. `larguras.py` mede rolagem lateral, sobreposição, palavra quebrada e texto cortado, inclusive dentro de `select`.

Para gerar de novo os dados de exemplo e a malha do mapa:

```
py -3.12 -I web/ferramentas/gerar_exemplo.py app/dados web/exemplo
py -3.12 web/ferramentas/copiar_geo.py
```

## Aplicativo instalável

A Multiplica instala no celular e no computador pelo navegador. As lojas usam pacotes que o PWABuilder gera a partir do endereço no ar.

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
2. Cole `https://multiplica.bruno-ls.workers.dev` e inicie o teste.
3. Confira o relatório. Clique em "Package For Stores".
4. Escolha a loja, preencha os campos e baixe o pacote.

O endereço do site entra no pacote. Defina o domínio definitivo antes de enviar a uma loja.

**Android**

| Campo | Valor |
|---|---|
| Package ID | Um nome único, por exemplo `br.com.<dominio>.multiplica`. Não muda depois da primeira publicação. |
| App name | `Multiplica: rede de apoio` |
| Short name | `Multiplica` |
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

Edite só os SVG de `ferramentas/icones/`. O primeiro comando gera todos os PNG e os 2 ícones da aba. O segundo refaz as 5 telas do manifesto com o modo exemplo.
