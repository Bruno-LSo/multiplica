# Multiplica: base da web

Site estático em módulos ES, sem framework e sem build. Autor: Bruno-LSO.

## Páginas

| Página | Para quê |
|---|---|
| `convite.html` | Link de convite em 1 tela e a tela Meus dados (pedido do titular). Em produção, `endereco/<slug>`. Em teste local, `convite.html?c=<slug>`. |
| `entrar.html` | Login próprio: e-mail e senha, "Manter neste aparelho", troca obrigatória da senha inicial, "Esqueci a senha" e escolha do acesso numa janela no centro. |
| `app.html` | Casca do app com até 4 destinos. Candidatura: Hoje, Rede, Convites e Gestão. Liderança: Hoje, Rede (só a rede dela) e Convites. Organização: Candidaturas, Convites e Gestão. Plataforma: Organizações e Gestão. A busca (Ctrl K) e a conta ficam no topo. |

## Casca do app

`js/rotas-app.js` é o mapa: destinos da barra, visões da Rede, cartões de Gestão, ações da busca e endereços antigos. Quem vê o quê vem de `destinos`, em `meus_acessos`. O mapa só diz qual destino do banco abre cada tela.

- **Barra**: no topo, a partir de 900 px. Abaixo disso, fixa no rodapé.
- **Hoje** (`#/hoje`): a rede e a meta, Fazer agora, os outros números de `inicio` (no celular, numa faixa que desliza de lado), entradas por dia, quem entrou agora e as fontes que mais cresceram.
- **Rede** (`#/rede?visao=`): 1 cabeçalho fixo e 3 visões, `lista`, `rede` (Quem trouxe quem) e `mapa`, com os mesmos filtros. Detalhe em "Tela Rede".
- **Convites** (`#/convites`): 1 tela com o cabeçalho fixo. Detalhe em "Convites por dentro".
- **Gestão** (`#/gestao`): 1 cartão por assunto, com 1 número ou 1 situação. Candidatura: Equipe, Perfis, Metas, Cenários, Aliados, Gastos, Planilhas, Histórico, Ajustes e Frente. Organização: Acessos, Perfis, Marca e Histórico. Plataforma: Administradores, Acessos e Histórico. Cada assunto tem endereço próprio e "Voltar para Gestão". Detalhe em "Gestão por dentro". A Liderança não tem Gestão: Planilhas fica no fim da Lista. Planilhas traz só as que não têm lista própria: pessoas e lideranças saem da Rede. O perfil que não abre a Lista continua com as 2 em Planilhas.
- **Conta**: o botão com o nome abre Minha conta, tema, Trocar de acesso e Sair.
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
| `css/` | `tokens.css` (único lugar com cor, fonte, raio e espaço), `base.css`, `telas.css` (convite, entrada e páginas de erro) e `app.css` (só o app carrega). |
| `js/dados.js` e `js/rpc.js` | Camada de dados: uma função por função do banco, com os mesmos parâmetros. Sessão no cabeçalho `x-multiplica-sessao`. |
| `js/rotas-app.js` | Mapa do app: destinos, visões, cartões, ações da busca e endereços antigos. |
| `js/efeitos.js` | Todos os efeitos de movimento. |
| `js/regras.js` | Normalização dos campos, máscaras de reais e de inteiro e regra da senha nova, iguais às do banco. Parte da meta (1 casa, por corte) e previsão da meta. |
| `js/referencias.js` | Cargos, tipos de gasto, partidos e formas de pagamento, iguais às cargas do banco (o teste confere). |
| `js/csv.js` | Planilha CSV para o Excel: BOM, ponto e vírgula, identificador como texto e proteção contra fórmula. É o único lugar que monta CSV; as colunas de pessoas ficam em `js/telas/planilha-pessoas.js`. |
| `js/campos/` | Um arquivo por campo de formulário. |
| `js/componentes/` | Janela, Numero, Lista, Estado, Ajuda, Aviso, Cabecalho (Painel), Passos, Acoes do link, Navegacao, Busca, Escolha em lista (com busca), Tema, Icones, QR, Escolha do acesso, Senha inicial, Senha (campo e troca de senha) e Prévia. A janela nunca empilha: abrir outra troca a página dentro da mesma janela. |
| `js/telas/` | Telas do app, carregadas só ao abrir. `geo.js` projeta o mapa; `ajudas.js` guarda os textos do "?". |
| `dados/geo/` | Malha dos municípios, 1 arquivo por UF, com nome e população. Carrega só ao abrir o Mapa. Gerada por `ferramentas/copiar_geo.py`. |
| `exemplo/` | Dados fictícios gerados por `ferramentas/gerar_exemplo.py`. |
| `vendor/` e `fontes/` | Cópias locais das bibliotecas e das fontes. Ver `vendor/LEIA-ME.md`. |
| `testes/` | Testes de regra, de navegador e de largura. |

## Como abrir

Sirva a pasta `web/` por HTTP. Módulo ES não abre por `file://`.

No ar, a web fica em https://multiplica.bruno-ls.workers.dev (Worker da Cloudflare). O convite abre por `endereco/<slug>`; a entrada, por `/` ou `/entrar`; o app, por `/app`. Os endereços com `.html` continuam valendo. Esta pasta não vai inteira ao ar: `testes/`, `ferramentas/` e os LEIA-ME ficam fora. Publicação, rotas, cabeçalhos e palavras reservadas em `publicacao/LEIA-ME.md`.

`js/config.js`: o modo padrão é `supabase`. `ENDERECO_PUBLICO` vazio usa o endereço em uso; com domínio próprio, fixe o domínio ali.

## Como testar

```
node --test web/testes/
py -3.12 web/testes/paralelo.py navegador [nome_do_grupo ...]
py -3.12 web/testes/paralelo.py larguras [--capturas <pasta>] [--larguras 390,768] [--telas simular,ajustes]
py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css [--tabela]
py -3.12 web/testes/peso.py
py -3.12 web/testes/fluidez.py
```

`paralelo.py` divide a bateria em partes e usa 1 Chrome só. `navegador.py` e `larguras.py` também rodam sozinhos: `py -3.12 web/testes/larguras.py [--tema claro|escuro] [--larguras 390,768] [--telas simular,ajustes]`. Com `--servidor 127.0.0.1:8787`, `paralelo.py navegador` roda contra o `wrangler dev`, com a CSP ligada. Não rode `node --test publicacao/testes/` com o `wrangler dev` aberto: o teste monta o pacote de novo e o servidor passa a responder erro 500.

- `contraste.py` mede cada texto e cada borda sobre o pior fundo: a luz mais forte atrás do vidro.
- `peso.py` soma os arquivos do primeiro carregamento, sem os do modo exemplo.
- `fluidez.py` mede o tempo de quadro em 390 px com a CPU 4 vezes mais lenta.

Os testes de navegador usam o Chrome instalado, o modo exemplo e servem as páginas por interceptação de rota. Nenhum teste chama a internet: o ViaCEP e o WhatsApp são simulados. `larguras.py` mede rolagem lateral, sobreposição, palavra quebrada e texto cortado, inclusive dentro de `select`.

Para gerar de novo os dados de exemplo e a malha do mapa:

```
py -3.12 -I web/ferramentas/gerar_exemplo.py app/dados web/exemplo
py -3.12 web/ferramentas/copiar_geo.py
```
