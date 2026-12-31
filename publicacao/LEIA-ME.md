# MultipliqueAi: publicação na Cloudflare

A web da MultipliqueAi (`web/`) vai ao ar como um Worker chamado `multiplica`, com arquivos estáticos, no plano grátis da Cloudflare. Autor: Bruno-LSO.

| Endereço | Papel |
|---|---|
| https://multipliqueai.com.br | Principal. O link de convite sai sempre com ele |
| https://www.multipliqueai.com.br | 301 para o principal |
| https://multiplica.bruno-ls.workers.dev | Antigo. Continua no ar e não redireciona |

## Arquivos

| Arquivo | Para quê |
|---|---|
| `wrangler.jsonc` | Configuração do Worker e dos arquivos estáticos. |
| `worker.mjs` | Worker pequeno. Leva `/`, `/entrar`, `/app` e os endereços antigos para `/app/`, entrega o convite em `/<slug>` e a página "não existe". |
| `rotas.mjs` | Único lugar com a regra de rota e a do `www`. Mesma regra de slug do banco (`multiplica.norm_slug`). |
| `cabecalhos.mjs` | Cabeçalhos de segurança (CSP e outros) e de cache. Vale para os arquivos (via `_headers`) e para o Worker. |
| `montar.mjs` | Monta o pacote em `pacote/` a partir de `web/`. Tira os comentários do CSS. Escreve a versão e a lista de arquivos no `sw.js`, a versão em `app/versao.json` e, em cada página, o aviso dos módulos que ela usa (`modulepreload`). Recusa o pacote se algo estiver fora da regra. |
| `publicar.mjs` | Ensaio e publicação num comando só. |
| `paginas/` | Página "não existe" (404) e página de erro (500), no visual da aplicação. |
| `testes/rotas.test.mjs` | Regra de rota, domínio próprio, `www`, palavras reservadas, cabeçalhos e pacote (`node --test`). |
| `parte.mjs` | Entrega o código das telas restritas só com o bilhete que o banco confirma. |
| `parte.gerado.mjs` | Esse código, gravado por `montar.mjs`. Fica fora do git e vai dentro do Worker. |
| `testes/parte.test.mjs` | Bilhete válido e cada recusa, igual à de um endereço que não existe; nenhum arquivo público cita as telas restritas (`node --test`). |
| `testes/buscadores.test.mjs` | `noindex` em toda rota e página, `robots.txt` e prévia do link (`node --test`). |
| `testes/aplicativo.test.mjs` | Regras do service worker, do manifesto e dos ícones (`node --test`). |
| `testes/aplicativo.py` | O aplicativo no Chrome: cache, versão nova, desligamento, sem rede, instalar, Voltar, área segura e a busca do PWABuilder pelo service worker. |
| `testes/servidor.mjs` | Servidor de teste com o Worker e o `_headers` do pacote. O `aplicativo.py` usa. |
| `testes/conferir_rotas.mjs` | Confere rotas e cabeçalhos contra um servidor: o `wrangler dev` ou um endereço no ar. No domínio principal, confere também o `www` e a passagem de `http` para `https`. |
| `testes/navegador_publicado.py` | Roda a bateria `web/testes/navegador.py` contra o servidor, com a CSP ligada. |
| `testes/conferir_banco_real.py` | Abre um convite que não existe e a entrada com o banco real, sem função que grava. |

## Rotas

| Endereço | Resposta | Quem responde |
|---|---|---|
| `/`, `/entrar`, `/entrar.html`, `/app/entrar` | 302 para `/app/entrar.html`, com a mesma consulta | Worker (1 chamada) |
| `/app`, `/app/`, `/app.html` | 302 para `/app/app.html`, com a mesma consulta | Worker (1 chamada) |
| `/app/entrar.html`, `/app/app.html`, `/convite.html?c=<slug>` e as outras 3 páginas | 200, a própria página | Worker (1 chamada) |
| `/<slug>` (1 trecho, slug válido, não reservado) | 200, página do convite; o endereço não muda | Worker (1 chamada) |
| `/<slug>/` | 301 para o endereço sem a barra | Worker (1 chamada) |
| mais de 1 trecho, ou trecho que não é slug nem arquivo | 404, página "não existe" | Worker (1 chamada) |
| arquivo que existe (`/css/...`, `/js/...`, `/sw.js`, `/manifest.webmanifest`, imagens, fontes, dados) | 200 | arquivo |

No `www`, toda resposta do Worker é 301 para o mesmo caminho e a mesma consulta no principal. Arquivo que não é página (CSS, JS, imagem) responde 200 também no `www`: ninguém abre um deles pelo link.

Quem chama o Worker: `run_worker_first`, em `wrangler.jsonc`, traz as 6 páginas HTML. Sem isso, `www.multipliqueai.com.br/app/app.html` sairia direto, sem redirecionar, e a pessoa ficaria com sessão e aplicativo presos ao `www`. Nos outros caminhos, a Cloudflare procura o arquivo primeiro e só chama o Worker quando nenhum casa. A mesma lista está em `rotas.mjs`, `PELO_WORKER`; o teste compara as 2 e o pacote. Com `html_handling: "none"`, o endereço é o nome do arquivo, sem redirecionamento. Toda resposta do Worker leva o cabeçalho `X-Multiplica-Worker`; resposta de arquivo não leva.

O convite aberto custa 1 chamada ao Worker. A entrada por `/` custa 2: o endereço curto e a página. O aplicativo instalado custa 1 a cada abertura.

A entrada e o app moram em `/app/` por causa do alcance do aplicativo instalado. Assim, o convite em `/<slug>` abre no navegador e fica sem service worker.

## Palavras reservadas

A lista única é a do banco: `multiplica.palavra_reservada`, com 50 palavras a partir da migração 54. A web repete a lista 1 vez só, em `web/js/regras.js`. A tela do convite, a rota do Worker (`rotas.mjs`) e o `montar.mjs` leem essa cópia. O teste compara as 2 palavra por palavra, com `banco/cargas/0200_referencia.sql`. Com o banco na migração 50, o banco ainda aceita 8 delas (`404`, `erro`, `exemplo`, `ferramentas`, `fontes`, `integracao`, `publicacao` e `testes`), e a tela já as recusa. O `montar.mjs` recusa o pacote se algum nome da raiz não estiver reservado.

## O que vai ao ar

Entram: `app/`, `convite.html`, `manifest.webmanifest`, `sw.js`, `favicon.ico`, `favicon.svg`, `robots.txt`, `imagens/`, `css/`, `js/`, `dados/`, `fontes/`, `vendor/`, `exemplo/`, mais `404.html`, `erro.html` e `_headers`. A pasta `.well-known/` entra quando existe (o `assetlinks.json` do Android). Ficam fora: `web/testes/`, `web/ferramentas/`, todo `.md`, todo `.py` e `__pycache__`.

### Código com bilhete

1. `web/js/total/` não entra no pacote. `montar.mjs` grava esses arquivos em `parte.gerado.mjs`, que vai dentro do Worker.
2. O Worker pergunta ao banco se o bilhete do cookie vale. Ele usa só a chave pública da web e espera até 3 segundos.
3. Bilhete válido: o arquivo sai com `Cache-Control: no-store`. Qualquer outro caso, também com o banco fora do ar: o mesmo 404 de um endereço que não existe.
4. Custo: 3 chamadas ao Worker por abertura do aplicativo, só de quem tem a permissão. Continua no plano grátis.
5. Rode `montar.mjs` antes do `wrangler dev`: sem `parte.gerado.mjs`, o Worker não abre. `publicar.mjs` já monta.

O modo exemplo (`?modo=exemplo`) continua no ar, sem as telas restritas. Ele pesa 7 arquivos e 598,3 KB (`exemplo/` e `js/exemplo/`). Ele sai da primeira carga: `js/dados.js` só importa `js/exemplo/servidor.js` quando o modo é exemplo.

## Cabeçalhos

- `Content-Security-Policy`: só a própria origem, o Supabase Arquivologia e o ViaCEP em `connect-src`, `worker-src 'self'` para o service worker, `frame-ancestors 'none'`. Os 2 scripts embutidos entram pelo hash, sem `unsafe-inline` em script: tema e cor da barra, em todas as páginas, e o registro do service worker, em `app.html` e `entrar.html`. O atributo `style` que as telas montam entra por `style-src-attr`.
- `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `Strict-Transport-Security`.
- `Cross-Origin-Opener-Policy: same-origin`: o site que abre a MultipliqueAi não alcança a janela dela. `Cross-Origin-Resource-Policy: same-origin`: outro site não carrega os arquivos daqui.
- `X-Robots-Tag: noindex, nofollow, noarchive` em toda resposta, também nos 302 e no 301 do `www`. Ver "Fora dos buscadores".
- Cache: página HTML com `no-store`. CSS, JS, `vendor/` e `exemplo/` com validação pelo ETag (`max-age=0, must-revalidate`; o navegador recebe 304 quando nada mudou). Fontes com 30 dias. Malha dos municípios (`dados/`), `imagens/` e ícones da aba com 1 dia. `sw.js`, `manifest.webmanifest`, `app/versao.json` e `.well-known/` com `no-cache`: por eles chega a versão nova.

Script embutido novo ou mudado numa página: o `montar.mjs` para com o hash novo. Ponha o hash em `SCRIPTS_EMBUTIDOS`, em `cabecalhos.mjs`.

## Fora dos buscadores

O convite traz nome de pessoa e de candidatura, e a entrada só serve a quem tem conta. Nada do site aparece em buscador.

| Peça | Onde |
|---|---|
| Cabeçalho em toda resposta | `ROBOS`, em `cabecalhos.mjs` |
| `<meta name="robots">` em toda página | as 6 páginas. O `montar.mjs` recusa o pacote se 1 delas ficar sem |
| `robots.txt` sem bloqueio | `web/robots.txt` |

O `robots.txt` não bloqueia de propósito. O Google e o Bing só obedecem ao `noindex` se puderem ler a página. Página bloqueada ainda pode aparecer na busca, só com o endereço, quando outro site aponta para ela. Fontes, lidas em 28/12/2026: https://developers.google.com/search/docs/crawling-indexing/block-indexing e https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240.

Se a zona tiver "Managed robots.txt" ou "Block AI bots" ligado, a Cloudflare acrescenta regras ao arquivo. O `conferir_rotas.mjs` compara o conteúdo no ar com o do repositório e falha se for diferente.

O 301 de `http` para `https` sai da Cloudflare, antes do Worker, e não leva o cabeçalho. O destino leva.

## Prévia do link

O convite e a entrada têm título, texto e figura para o WhatsApp e as redes sociais. São iguais em todo link: nenhum nome de candidatura, de Frente ou de partido. O Worker só troca `og:url` pelo endereço do convite pedido, porque quem monta a prévia pode seguir esse endereço. A figura é `web/imagens/compartilhar.png`, gerada por `web/ferramentas/gerar_icones.py`.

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

Depois de mudar `wrangler.jsonc`, pare e suba o `wrangler dev` de novo. Depois de mudar `web/`, pare o `wrangler dev`, rode o `montar.mjs` e suba de novo. Montar com ele aberto deixa a lista de arquivos pela metade: os arquivos respondem 500 e saem sem cabeçalho.

Testar:

```
node --test web/testes/ publicacao/testes/
node publicacao/testes/conferir_rotas.mjs http://127.0.0.1:8787
node publicacao/testes/conferir_rotas.mjs http://127.0.0.1:8787 --www http://127.0.0.1:8788
py -3.12 publicacao/testes/navegador_publicado.py --servidor 127.0.0.1:8787
py -3.12 publicacao/testes/aplicativo.py [grupo ...] [--capturas <pasta>]
py -3.12 publicacao/testes/conferir_banco_real.py --servidor 127.0.0.1:8787
```

A segunda linha do `conferir_rotas.mjs` confere o `www`. Ela precisa de outro `wrangler dev`, com `--port 8788 --host www.multipliqueai.com.br`.

O `node --test` monta o pacote: rode antes de subir o `wrangler dev`. O `aplicativo.py` usa o pacote montado e servidor próprio: rode o `montar.mjs` antes. Confira também se a porta 8787 está livre: no Windows, 2 servidores podem abrir a mesma porta, e o antigo responde.

**Pedido parado por 10 segundos ou mais, neste notebook**: a causa não é o servidor. Medido em 23/12/2026: abrir processo e abrir conexão param juntos por cerca de 10 segundos, enquanto relógio, disco e conexão aberta seguem. O padrão é de filtro de segurança do Windows. Rode a bateria com menos partes: `paralelo.py navegador --servidor <endereço> --partes 4`.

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

O script confere a árvore, roda os testes, monta o pacote, publica e imprime a versão no ar e a anterior. O token precisa de 2 permissões: "Workers Scripts: Edit" na conta e "Workers Routes: Edit" na zona `multipliqueai.com.br`. Nunca grave o token em arquivo.

Conferir o endereço no ar (só leitura):

```
node publicacao/testes/conferir_rotas.mjs https://multipliqueai.com.br
node publicacao/testes/conferir_rotas.mjs https://multiplica.bruno-ls.workers.dev
py -3.12 publicacao/testes/conferir_banco_real.py --base https://multipliqueai.com.br/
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

Desligar o service worker de todos os aparelhos: em `web/app/versao.json`, troque `"ligado"` por `"desligado"` e publique. Detalhe em `web/LEIA-ME.md`, "Aplicativo instalável".

## Domínio próprio

Situação em 28/12/2026: no ar. A zona está ativa e os 2 nomes estão ligados ao Worker.

| Peça | Onde |
|---|---|
| Os 2 nomes, como domínio próprio do Worker | `routes`, em `wrangler.jsonc` |
| `www` com 301 | `saidaDoWww`, em `rotas.mjs` |
| Domínio do link de convite | `ENDERECO_PUBLICO`, em `web/js/config.js` |
| Endereço antigo ligado | `workers_dev: true`, em `wrangler.jsonc` |

### Como foi publicado, nesta ordem

1. Espere a zona ficar "Active" no painel da Cloudflare.
2. Abra https://multipliqueai.com.br. Confira o certificado e a resposta 200. Se o nome tiver registro CNAME, apague o registro: a Cloudflare recusa domínio próprio de Worker sobre CNAME.
3. Na zona, em SSL/TLS, ligue "Always Use HTTPS".
4. Só então publique esta versão. Antes disso, o link copiado apontaria para um endereço que não abre.
5. Rode o `conferir_rotas.mjs` no principal e no antigo.
6. Abra o endereço no PWABuilder e confira o relatório.

### O que fica preso a cada endereço

O navegador guarda por endereço a sessão, o tema, o cache e o aplicativo instalado. No domínio próprio, a pessoa entra de novo e instala de novo. O link de convite já enviado abre no endereço antigo e grava no mesmo banco.

### Desligar o endereço antigo

Esta versão não redireciona o endereço antigo. Quando o dono do produto decidir:

1. Avise quem usa: entrar em https://multipliqueai.com.br, instalar de novo e desinstalar o aplicativo antigo.
2. Deixe os 2 ligados até o fim do prazo do aviso.
3. Redirecione o endereço antigo no Worker. Não troque `workers_dev` para `false` sem isso: os links já enviados deixariam de abrir.

### Mais de 100.000 chamadas por dia

As 6 páginas passam pelo Worker só por causa do `www`. Se a cota apertar, crie na zona uma regra de redirecionamento do `www` para o principal. Depois, volte `run_worker_first` a `false`, com `PELO_WORKER` vazio. A entrada e o app deixam de gastar chamada.

## Versões

O Wrangler fica em 4.86.0, a última versão que roda no Node 20 desta máquina. O motor local dele aceita data de compatibilidade até 26/04/2026; por isso `compatibility_date` é `2026-04-26`, no teste local e no ar. Com Node 22 ou mais novo, suba o Wrangler e a data juntos.

Ele ainda pede versões com aviso de segurança de `undici`, `sharp`, `ws` e `esbuild`. O campo `overrides` do `package.json` troca as 4 pelas corrigidas. Elas rodam só na máquina que publica e não vão ao ar. Ao subir o Wrangler, tire o campo e rode `npm audit`.

Se o `npm install` falhar com `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, o antivírus está no meio da conexão. Junte o certificado dele à lista do npm só no comando, com `--cafile`. Não desligue a verificação.

## Limites do plano grátis

Lidos em 07/12/2026 em https://developers.cloudflare.com/workers/platform/limits/ e https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/.

| Limite | Plano grátis | Este desenho |
|---|---|---|
| Chamadas ao Worker | 100.000 por dia, zeradas à meia-noite UTC (21h em Brasília) | 1 por convite aberto, 1 por endereço curto e 1 por página aberta |
| Pedidos a arquivo estático | sem limite e sem custo | todo o resto |
| CPU por chamada | 10 ms | o Worker só decide a rota e busca 1 arquivo |
| Arquivos por versão | 20.000 | 184 |
| Tamanho de 1 arquivo | 25 MiB | o maior tem 786,9 KB (`imagens/icone-1024.png`) |

Ao passar de 100.000 chamadas no dia, o Worker responde com o erro 1027 da Cloudflare até a meia-noite UTC. CSS, JS, imagens e dados continuam no ar, mas o convite, a entrada e o app param. Não há cobrança: o plano grátis não cobra, só recusa.
