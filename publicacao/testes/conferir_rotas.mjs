/* publicacao/testes/conferir_rotas.mjs
   Confere as rotas e os cabeçalhos contra um endereço servido: o wrangler dev ou o endereço no ar.
   Só faz GET, sem seguir redirecionamento. Não fica na bateria do node --test porque precisa do servidor.
   No endereço principal, confere também o www e o http sem segurança. No teste local, o www é outro servidor:
   npx wrangler dev --port 8788 --ip 127.0.0.1 --host www.multipliqueai.com.br
   Uso: node publicacao/testes/conferir_rotas.mjs [http://127.0.0.1:8787] [--www http://127.0.0.1:8788] */
import { ROBOS, SEGURANCA } from '../cabecalhos.mjs';
import { readFileSync } from 'node:fs';
import { WWW } from '../rotas.mjs';
import { ENDERECO_PUBLICO } from '../../web/js/config.js';

const args = process.argv.slice(2);
const i = args.indexOf('--www');
const wwwPedido = i >= 0 ? args.splice(i, 2)[1] : null;
const BASE = (args[0] || 'http://127.0.0.1:8787').replace(/\/$/, '');
const NO_AR = BASE === ENDERECO_PUBLICO;
const BASE_WWW = (wwwPedido || (NO_AR ? `https://${WWW}` : '')).replace(/\/$/, '');
const ARQ = '-'; // sem a marca X-Multiplica-Worker: saiu direto dos arquivos, sem chamar o Worker

// [caminho, código, título ou Location esperado, quem responde, cache esperado]
const CASOS = [
  ['/', 302, '/app/entrar.html', 'redirecionar'],
  ['/entrar', 302, '/app/entrar.html', 'redirecionar'],
  ['/entrar/', 302, '/app/entrar.html', 'redirecionar'],
  ['/entrar?sessao=terminou', 302, '/app/entrar.html?sessao=terminou', 'redirecionar'],
  ['/entrar.html', 302, '/app/entrar.html', 'redirecionar'],
  ['/app', 302, '/app/app.html', 'redirecionar'],
  ['/app/', 302, '/app/app.html', 'redirecionar'],
  ['/app.html', 302, '/app/app.html', 'redirecionar'],
  ['/app/entrar.html', 200, 'Entrar | MultipliqueAi', 'pagina', 'no-store'],
  ['/app/app.html', 200, 'MultipliqueAi', 'pagina', 'no-store'],
  ['/app/sem-conexao.html', 200, 'Sem conexão | MultipliqueAi', 'pagina', 'no-store'],
  ['/app/versao.json', 200, 'application/json', ARQ, 'no-cache'],
  ['/sw.js', 200, 'javascript', ARQ, 'no-cache'],
  ['/manifest.webmanifest', 200, 'application/manifest+json', ARQ, 'no-cache'],
  ['/favicon.ico', 200, 'image/', ARQ, 'public, max-age=86400'],
  ['/favicon.svg', 200, 'image/svg+xml', ARQ, 'public, max-age=86400'],
  ['/robots.txt', 200, 'text/plain', ARQ, 'public, max-age=86400'],
  ['/imagens/compartilhar.png', 200, 'image/png', ARQ, 'public, max-age=86400'],
  ['/imagens/icone-512.png', 200, 'image/png', ARQ, 'public, max-age=86400'],
  ['/app/paula-souza', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/convite.html?c=paula-souza', 200, 'Convite para a rede | MultipliqueAi', 'pagina', 'no-store'],
  ['/index.html', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/convite', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/paula-souza', 200, 'Convite para a rede | MultipliqueAi', 'convite', 'no-store'],
  ['/Paula-Souza', 200, 'Convite para a rede | MultipliqueAi', 'convite', 'no-store'],
  ['/paula-souza?meus-dados', 200, 'Convite para a rede | MultipliqueAi', 'convite', 'no-store'],
  ['/paula-souza/', 301, '/paula-souza', 'redirecionar'],
  ['/paula-souza/extra', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/a/b/c', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/jos%C3%A9', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/paula.souza', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/ab', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/fontes', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/naoexiste.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/naoexiste.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  // as partes que só alguns acessos recebem: sem bilhete, o endereço de hoje, o antigo e os disfarces não existem
  ['/js/total/', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/total/partes.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/total/gastos.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/total/dinheiro.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/%74otal/partes.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/total%2Fpartes.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/parte/', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/parte/partes.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/parte/gastos.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/parte/dinheiro.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js/parte%2Fpartes.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/js//parte/partes.js', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/parte.gerado.mjs', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/worker.mjs', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/testes/navegador.py', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/ferramentas/contraste.py', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/LEIA-ME.md', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/vendor/LEIA-ME.md', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/_headers', 404, 'Página não encontrada | MultipliqueAi', 'nao-existe', 'no-store'],
  ['/css/base.css', 200, 'text/css', ARQ, 'public, max-age=0, must-revalidate'],
  ['/js/app.js', 200, 'javascript', ARQ, 'public, max-age=0, must-revalidate'],
  ['/js/exemplo/servidor.js', 200, 'javascript', ARQ, 'public, max-age=0, must-revalidate'],
  ['/vendor/qrcode.mjs', 200, 'javascript', ARQ, 'public, max-age=0, must-revalidate'],
  ['/fontes/Geist-Variable.woff2', 200, 'font/woff2', ARQ, 'public, max-age=2592000'],
  ['/dados/geo/SP.json', 200, 'application/json', ARQ, 'public, max-age=86400'],
];

let falhas = 0;
const linhas = [];
for (const [caminho, codigo, esperado, quem, cache] of CASOS) {
  const r = await fetch(BASE + caminho, { redirect: 'manual' });
  const corpo = r.status < 300 || r.status >= 400 ? await r.text() : '';
  const titulo = corpo.match(/<title>([^<]*)<\/title>/)?.[1];
  const local = r.headers.get('location')?.replace(BASE, '');
  const tipo = r.headers.get('content-type') || '';
  const marca = r.headers.get('x-multiplica-worker') || ARQ;
  const obtido = r.status >= 300 && r.status < 400 ? local : (titulo ?? tipo);
  const erros = [];
  if (r.status !== codigo) erros.push(`código ${r.status}`);
  if (r.status >= 300 && r.status < 400 ? local !== esperado : !(titulo === esperado || (!titulo && tipo.includes(esperado)))) erros.push(`entregou ${obtido}`);
  if (marca !== quem) erros.push(`respondeu ${marca}`);
  if (cache && r.headers.get('cache-control') !== cache) erros.push(`cache ${r.headers.get('cache-control')}`);
  if (r.status === 200 || r.status === 404) {
    for (const [k, v] of Object.entries(SEGURANCA)) if (r.headers.get(k) !== v) erros.push(`sem ${k}`);
  }
  if (r.headers.get('x-robots-tag') !== ROBOS) erros.push(`x-robots-tag ${r.headers.get('x-robots-tag')}`);
  if (titulo && !corpo.includes(`<meta name="robots" content="${ROBOS}">`)) erros.push('sem a meta robots');
  // robots.txt: sem bloqueio, senão o buscador não lê o noindex. Falha também se a Cloudflare acrescentar o dela
  if (caminho === '/robots.txt' && corpo !== readFileSync(new URL('../../web/robots.txt', import.meta.url), 'utf8').replace(/\r/g, '')) erros.push('conteúdo diferente do repositório');
  if (quem === 'convite' && !corpo.includes(`<meta property="og:url" content="${ENDERECO_PUBLICO}/paula-souza">`)) erros.push('og:url não é o do convite');
  if (erros.length) falhas++;
  linhas.push(`${erros.length ? 'FALHA' : 'ok   '} ${String(r.status).padEnd(3)} ${caminho.padEnd(30)} ${(marca === ARQ ? 'arquivo' : 'Worker:' + marca).padEnd(20)} ${obtido}${erros.length ? '  <- ' + erros.join('; ') : ''}`);
}

// o www leva tudo ao principal, com o mesmo caminho e a mesma consulta; no ar, o http leva ao https
let total = CASOS.length;
async function leva(base, caminho, destino) {
  total++;
  const r = await fetch(base + caminho, { redirect: 'manual' });
  // a passagem de http para https é da Cloudflare, antes do Worker: só ela sai sem o x-robots-tag
  const ok = r.status === 301 && r.headers.get('location') === destino && (base.startsWith('http:') && NO_AR || r.headers.get('x-robots-tag') === ROBOS);
  if (!ok) falhas++;
  linhas.push(`${ok ? 'ok   ' : 'FALHA'} ${String(r.status).padEnd(3)} ${base}${caminho} -> ${r.headers.get('location')}`);
}
if (BASE_WWW) {
  for (const c of ['/', '/entrar?sessao=terminou', '/app', '/app/app.html', '/app/entrar.html?modo=exemplo', '/app/sem-conexao.html', '/convite.html?c=paula-souza', '/paula-souza', '/paula-souza?canal=qr&x=1', '/paula-souza/', '/nao/existe']) await leva(BASE_WWW, c, ENDERECO_PUBLICO + c);
}
if (NO_AR) for (const c of ['/', '/paula-souza?canal=qr', '/js/app.js']) await leva(ENDERECO_PUBLICO.replace('https:', 'http:'), c, ENDERECO_PUBLICO + c);
console.log(`Base: ${BASE}${BASE_WWW ? `; www: ${BASE_WWW}` : '; www: não conferido'}`);
console.log(linhas.join('\n'));
console.log(`\nCasos: ${total}, passaram: ${total - falhas}, falharam: ${falhas}`);
const amostra = await fetch(BASE + '/paula-souza');
console.log('\nCabeçalhos de /paula-souza:');
for (const k of [...Object.keys(SEGURANCA), 'Cache-Control', 'X-Multiplica-Worker']) console.log(`  ${k}: ${amostra.headers.get(k)}`);
process.exit(falhas ? 1 : 0);
