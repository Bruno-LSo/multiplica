# Multiplica: publicação na Cloudflare

A web da Multiplica (`web/`) vai ao ar como um Worker chamado `multiplica`, com arquivos estáticos, no plano grátis da Cloudflare. Autor: Bruno-LSO.

Endereço: https://multiplica.bruno-ls.workers.dev

## Arquivos

| Arquivo | Para quê |
|---|---|
| `wrangler.jsonc` | Configuração do Worker e dos arquivos estáticos. |
| `worker.mjs` | Worker pequeno. Abre `/`, `/entrar` e `/app`, entrega o convite em `/<slug>` e a página "não existe". |
| `rotas.mjs` | Único lugar com as palavras reservadas e a regra de rota. Mesma regra de slug do banco (`multiplica.norm_slug`). |
| `cabecalhos.mjs` | Cabeçalhos de segurança (CSP e outros) e de cache. Vale para os arquivos (via `_headers`) e para o Worker. |
| `montar.mjs` | Monta o pacote em `pacote/` a partir de `web/`. Recusa o pacote se algo estiver fora da regra. |
| `publicar.mjs` | Ensaio e publicação num comando só. |
| `paginas/` | Página "não existe" (404) e página de erro (500), no visual da aplicação. |
| `testes/rotas.test.mjs` | Regra de rota, palavras reservadas, cabeçalhos e pacote (`node --test`). |
| `testes/conferir_rotas.mjs` | Confere rotas e cabeçalhos contra um servidor: o `wrangler dev` ou o endereço no ar. |
| `testes/navegador_publicado.py` | Roda a bateria `web/testes/navegador.py` contra o servidor, com a CSP ligada. |
| `testes/conferir_banco_real.py` | Abre um convite que não existe e a entrada com o banco real, sem função que grava. |

## Rotas

| Endereço | Resposta | Quem responde |
|---|---|---|
| `/` e `/entrar` | 200, página de entrada | Worker (1 chamada) |
| `/app` | 200, app | Worker (1 chamada) |
| `/entrar.html`, `/app.html`, `/convite.html?c=<slug>` | 200, a própria página | arquivo |
| `/<slug>` (1 trecho, slug válido, não reservado) | 200, página do convite; o endereço não muda | Worker (1 chamada) |
| `/<slug>/`, `/entrar/`, `/app/` | 301 para o endereço sem a barra | Worker (1 chamada) |
| mais de 1 trecho, ou trecho que não é slug nem arquivo | 404, página "não existe" | Worker (1 chamada) |
| arquivo que existe (`/css/...`, `/js/...`, fontes, dados) | 200 | arquivo |

Como fica garantido que arquivo não chama o Worker: com `run_worker_first: false`, a Cloudflare procura o arquivo primeiro e só chama o Worker quando nenhum arquivo casa. Com `html_handling: "none"`, o endereço é o nome do arquivo, sem redirecionamento. Toda resposta do Worker leva o cabeçalho `X-Multiplica-Worker`; resposta de arquivo não leva.

Medido no `wrangler dev` em 07/12/2026:

| Abertura | Pedidos ao endereço | Chamadas ao Worker |
|---|---|---|
| 1 convite (`/<slug>`) | 41 | 1 |
| entrada por `/` e app pelo login (`app.html`) | 63 | 1 |
| app reaberto por `/app` | mais 38 | mais 1 |

## Palavras reservadas

A lista fica em `rotas.mjs`. `RESERVADAS_BANCO` é a cópia das 42 palavras de `multiplica.palavra_reservada`, lida em produção em 07/12/2026. O teste confere a cópia contra `banco/cargas/0200_referencia.sql`. `RESERVADAS_SO_WEB` traz o que a web usa e o banco ainda não reserva: `404`, `erro`, `exemplo`, `ferramentas`, `fontes`, `publicacao` e `testes`. Essas palavras precisam entrar no banco, para o banco não aceitar um link com esse endereço. O `montar.mjs` recusa o pacote se algum nome da raiz não estiver reservado.

## O que vai ao ar

Entram: `entrar.html`, `app.html`, `convite.html`, `css/`, `js/`, `dados/`, `fontes/`, `vendor/`, `exemplo/`, mais `404.html`, `erro.html` e `_headers`. Ficam fora: `web/testes/`, `web/ferramentas/`, todo `.md`, todo `.py` e `__pycache__`.

O modo exemplo (`?modo=exemplo`) continua no ar. Ele pesa 6 arquivos e 471,5 KB (`exemplo/` e `js/exemplo/`). Ele sai da primeira carga: `js/dados.js` só importa `js/exemplo/servidor.js` quando o modo é exemplo.

## Cabeçalhos

- `Content-Security-Policy`: só a própria origem, o Supabase Arquivologia e o ViaCEP em `connect-src`, `frame-ancestors 'none'`. O script embutido de cada página (tema e menu) entra pelo hash, sem `unsafe-inline` em script. O atributo `style` que as telas montam entra por `style-src-attr`.
- `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `Strict-Transport-Security`.
- Cache: página HTML com `no-store`. CSS, JS, `vendor/` e `exemplo/` com validação pelo ETag (`max-age=0, must-revalidate`; o navegador recebe 304 quando nada mudou). Fontes com 30 dias. Malha dos municípios (`dados/`) com 1 dia.

Script embutido novo ou mudado numa página: o `montar.mjs` para com o hash novo. Ponha o hash em `SCRIPTS_EMBUTIDOS`, em `cabecalhos.mjs`.

## Comandos

Todos na raiz do repositório, salvo indicação.

Instalar (uma vez):

```
cd publicacao
npm install
```

Rodar local (servidor em http://127.0.0.1:8787):

```
node publicacao/montar.mjs
cd publicacao
npx wrangler dev --port 8787 --ip 127.0.0.1
```

Depois de mudar `wrangler.jsonc`, pare e suba o `wrangler dev` de novo. Depois de mudar `web/`, rode o `montar.mjs` de novo.

Testar:

```
node --test web/testes/ publicacao/testes/
node publicacao/testes/conferir_rotas.mjs http://127.0.0.1:8787
py -3.12 publicacao/testes/navegador_publicado.py --servidor 127.0.0.1:8787
py -3.12 publicacao/testes/conferir_banco_real.py --servidor 127.0.0.1:8787
```

Ensaiar (nada vai ao ar):

```
node publicacao/publicar.mjs
```

Publicar (só na `main` limpa):

```
git switch main
git pull
$env:CLOUDFLARE_API_TOKEN = "<token>"
$env:CLOUDFLARE_ACCOUNT_ID = "<conta>"
node publicacao/publicar.mjs --publicar
```

O script confere a árvore, roda os testes, monta o pacote, publica e imprime a versão no ar e a anterior. O token precisa da permissão "Workers Scripts: Edit" na conta. Nunca grave o token em arquivo.

Conferir o endereço no ar (só leitura):

```
node publicacao/testes/conferir_rotas.mjs https://multiplica.bruno-ls.workers.dev
py -3.12 publicacao/testes/conferir_banco_real.py --base https://multiplica.bruno-ls.workers.dev/
```

Ver a versão no ar e as anteriores (na pasta `publicacao`):

```
npx wrangler deployments status
npx wrangler deployments list
```

Voltar à versão anterior (na pasta `publicacao`):

```
npx wrangler rollback -m "volta à versão anterior" -y
```

Para voltar a uma versão escolhida, passe o identificador dela: `npx wrangler rollback <id-da-versao> -m "motivo" -y`.

## Domínio próprio

A troca é só de rota. Quando houver domínio na mesma conta da Cloudflare:

1. Tire o comentário de `routes` em `wrangler.jsonc` e ponha o domínio.
2. Fixe o domínio em `ENDERECO_PUBLICO`, em `web/js/config.js`, para o link copiado sair com o domínio novo.
3. Publique de novo.

O endereço `workers.dev` continua no ar até `workers_dev` virar `false`.

## Versões

O Wrangler fica em 4.86.0, a última versão que roda no Node 20 desta máquina. O motor local dele aceita data de compatibilidade até 26/04/2026; por isso `compatibility_date` é `2026-04-26`, no teste local e no ar. Com Node 22 ou mais novo, suba o Wrangler e a data juntos.

Se o `npm install` falhar com `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, o antivírus está no meio da conexão. Junte o certificado dele à lista do npm só no comando, com `--cafile`. Não desligue a verificação.

## Limites do plano grátis

Lidos em 07/12/2026 em https://developers.cloudflare.com/workers/platform/limits/ e https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/.

| Limite | Plano grátis | Este desenho |
|---|---|---|
| Chamadas ao Worker | 100.000 por dia, zeradas à meia-noite UTC (21h em Brasília) | 1 por convite aberto e 1 por entrada aberta por `/`, `/entrar` ou `/app` |
| Pedidos a arquivo estático | sem limite e sem custo | todo o resto |
| CPU por chamada | 10 ms | o Worker só decide a rota e busca 1 arquivo |
| Arquivos por versão | 20.000 | 101 |
| Tamanho de 1 arquivo | 25 MiB | o maior tem 432,2 KB (`dados/geo/MG.json`) |

Ao passar de 100.000 chamadas no dia, o Worker responde com o erro 1027 da Cloudflare até a meia-noite UTC. Os arquivos estáticos continuam no ar: `entrar.html` e `app.html` abrem, mas o convite por `/<slug>`, `/`, `/entrar` e `/app` param. Não há cobrança: o plano grátis não cobra, só recusa.
