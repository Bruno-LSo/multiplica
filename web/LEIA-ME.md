# Multiplica: base da web

Site estático em módulos ES, sem framework e sem build. Autor: Bruno-LSO.

## Páginas

| Página | Para quê |
|---|---|
| `convite.html` | Link de convite em 3 passos e a tela Meus dados (pedido do titular). Em produção, `endereco/<slug>`. Em teste local, `convite.html?c=<slug>`. |
| `entrar.html` | Login próprio: e-mail e senha, "Manter neste aparelho", troca obrigatória da senha inicial, "Esqueci a senha" e escolha do acesso numa janela no centro. |
| `app.html` | Casca do app com até 4 destinos. Candidatura: Hoje, Rede, Convites e Gestão. Liderança: Hoje, Rede (só a rede dela) e Convites. Organização: Candidaturas, Convites e Gestão. Plataforma: Organizações e Gestão. A busca (Ctrl K) e a conta ficam no topo. |

## Casca do app

`js/rotas-app.js` é o mapa: destinos da barra, visões da Rede, cartões de Gestão, ações da busca e endereços antigos. Quem vê o quê vem de `destinos`, em `meus_acessos`. O mapa só diz qual destino do banco abre cada tela.

- **Barra**: no topo, a partir de 900 px. Abaixo disso, fixa no rodapé.
- **Hoje** (`#/hoje`): a rede e a meta, Fazer agora, todos os números de `inicio`, entradas por dia, quem entrou agora e as fontes que mais cresceram.
- **Rede** (`#/rede?visao=`): `lista`, `rede` (Quem trouxe quem) e `mapa`; em 1 toque, `liderancas`, `regioes` e `pedidos`. Os filtros da Lista voltam depois de passar por outra visão. Quem trouxe quem e Mapa ainda não usam esses filtros.
- **Gestão** (`#/gestao`): 1 cartão por tela. Candidatura: Equipe, Gastos, Simular votos, Ajustes, Histórico e Planilhas. Organização: Acessos, Marca e Histórico. Plataforma: Acessos e Histórico. Cada tela tem "Voltar para Gestão". A Liderança não tem Gestão: Planilhas fica no alto da Rede.
- **Conta**: o botão com o nome abre Minha conta, tema, Trocar de acesso e Sair.
- **Busca** (`js/componentes/busca.js`): telas, visões, ações e pessoas. Pessoa só aparece para quem abre a Lista. A ação abre a tela e aciona o botão com o `data-acao` dela.
- **Endereços antigos**: `#/inicio`, `#/pessoas`, `#/minha_rede` e `#/mapa` abrem o lugar novo, com os parâmetros. Os outros não mudaram.

## Visual

- `css/tokens.css` é a versão 10 da identidade e o único lugar com cor, fonte, raio, espaço, sombra e tempo. O tema claro é o padrão. O escuro é azul-marinho.
- O fundo tem 3 luzes que derivam devagar. O cartão é translúcido sobre elas. O desfoque (`backdrop-filter`) fica onde passa conteúdo atrás: barras e janela. Sem suporte a desfoque, as superfícies ficam opacas.
- A fonte é uma só, Geist, com algarismos de largura igual.
- `js/efeitos.js` tem todos os efeitos. Nenhuma tela escreve animação própria. Com "reduzir movimento", nada roda. Se os quadros atrasarem, o módulo leva tudo ao estado final.

## Modo dos dados

O padrão é `supabase`: a tela chama as funções do schema `multiplica` por `fetch` (`js/rpc.js`). Abra qualquer página com `?modo=exemplo` para usar os dados fictícios; a escolha fica na aba até `?modo=supabase`. Detalhe em `js/config.js`.

As funções do login próprio (`entrar`, `sair`, `conta_minha`, `senha_trocar`) seguem a seção 8 do desenho. A web segue o contrato da versão 5 do banco (`banco/LEIA-ME.md`). Em 07/12/2026, as 73 funções de `js/dados.js` estão em produção com os mesmos nomes e parâmetros, na mesma ordem (conferido no `pg_proc` e em `information_schema.parameters`). O teste de contrato confere cada uma contra a última definição nas migrações. O servidor de exemplo devolve o mesmo formato do banco: por exemplo, `gasto_listar` devolve `{gastos, totais}`.

Versão 5 na tela:

- Nome que aparece (D22): o convite tem "Como quer aparecer" em "Completar meu cadastro"; Minha conta, na janela da conta, muda o nome (`conta_nome_mudar`) e troca a senha com o mesmo formulário da entrada (`js/componentes/senha.js`). A tela mostra o nome que o banco manda. A linha "Nome completo" aparece na ficha, na Equipe, nos Acessos da plataforma e nos pedidos de exclusão, só quando é diferente.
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
| `js/csv.js` | Planilha CSV para o Excel: BOM, ponto e vírgula, identificador como texto e proteção contra fórmula. |
| `js/campos/` | Um arquivo por campo de formulário. |
| `js/componentes/` | Janela, Numero, Lista, Estado, Ajuda, Aviso, Navegacao, Busca, Tema, Icones, QR, Escolha do acesso, Senha inicial, Senha (campo e troca de senha) e Prévia. A janela nunca empilha: abrir outra troca a página dentro da mesma janela. |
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
py -3.12 web/testes/paralelo.py larguras [--capturas <pasta>]
py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css [--tabela]
py -3.12 web/testes/peso.py
py -3.12 web/testes/fluidez.py
```

`paralelo.py` divide a bateria em partes e usa 1 Chrome só. `navegador.py` e `larguras.py` também rodam sozinhos: `py -3.12 web/testes/larguras.py [--tema claro|escuro] [--larguras 390,768] [--telas simular,ajustes]`. Com `--servidor 127.0.0.1:8787`, `paralelo.py navegador` roda contra o `wrangler dev`, com a CSP ligada. Não rode `node --test publicacao/testes/` com o `wrangler dev` aberto: o teste monta o pacote de novo e o servidor passa a responder erro 500.

- `contraste.py` mede cada texto e cada borda sobre o pior fundo: a luz mais forte atrás do vidro.
- `peso.py` soma os arquivos do primeiro carregamento, sem os do modo exemplo.
- `fluidez.py` mede o tempo de quadro em 390 px com a CPU 4 vezes mais lenta.

Os testes de navegador usam o Chrome instalado, o modo exemplo e servem as páginas por interceptação de rota. Nenhum teste chama a internet: o ViaCEP é simulado. `larguras.py` mede rolagem lateral, sobreposição, palavra quebrada e texto cortado, inclusive dentro de `select`.

Para gerar de novo os dados de exemplo e a malha do mapa:

```
py -3.12 -I web/ferramentas/gerar_exemplo.py app/dados web/exemplo
py -3.12 web/ferramentas/copiar_geo.py
```
