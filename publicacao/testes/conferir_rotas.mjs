/* publicacao/testes/conferir_rotas.mjs
   Confere as rotas e os cabeçalhos contra um endereço servido: o wrangler dev ou o endereço no ar.
   Só faz GET, sem seguir redirecionamento. Não fica na bateria do node --test porque precisa do servidor.
   Uso: node publicacao/testes/conferir_rotas.mjs [http://127.0.0.1:8787] */
import { SEGURANCA } from '../cabecalhos.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8787').replace(/\/$/, '');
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
  ['/app/entrar.html', 200, 'Entrar | Multiplica', ARQ, 'no-store'],
  ['/app/app.html', 200, 'Multiplica', ARQ, 'no-store'],
  ['/app/sem-conexao.html', 200, 'Sem conexão | Multiplica', ARQ, 'no-store'],
  ['/app/versao.json', 200, 'application/json', ARQ, 'no-cache'],
  ['/sw.js', 200, 'javascript', ARQ, 'no-cache'],
  ['/manifest.webmanifest', 200, 'application/manifest+json', ARQ, 'no-cache'],
  ['/favicon.ico', 200, 'image/', ARQ, 'public, max-age=86400'],
  ['/favicon.svg', 200, 'image/svg+xml', ARQ, 'public, max-age=86400'],
  ['/imagens/icone-512.png', 200, 'image/png', ARQ, 'public, max-age=86400'],
  ['/app/paula-souza', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/convite.html?c=paula-souza', 200, 'Convite para a rede | Multiplica', ARQ, 'no-store'],
  ['/index.html', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/convite', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/paula-souza', 200, 'Convite para a rede | Multiplica', 'convite', 'no-store'],
  ['/Paula-Souza', 200, 'Convite para a rede | Multiplica', 'convite', 'no-store'],
  ['/paula-souza?meus-dados', 200, 'Convite para a rede | Multiplica', 'convite', 'no-store'],
  ['/paula-souza/', 301, '/paula-souza', 'redirecionar'],
  ['/paula-souza/extra', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/a/b/c', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/jos%C3%A9', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/paula.souza', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/ab', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/fontes', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/naoexiste.js', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/js/naoexiste.js', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/testes/navegador.py', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/ferramentas/contraste.py', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/LEIA-ME.md', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/vendor/LEIA-ME.md', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
  ['/_headers', 404, 'Página não encontrada | Multiplica', 'nao-existe', 'no-store'],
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
  if (erros.length) falhas++;
  linhas.push(`${erros.length ? 'FALHA' : 'ok   '} ${String(r.status).padEnd(3)} ${caminho.padEnd(30)} ${(marca === ARQ ? 'arquivo' : 'Worker:' + marca).padEnd(20)} ${obtido}${erros.length ? '  <- ' + erros.join('; ') : ''}`);
}
console.log(`Base: ${BASE}`);
console.log(linhas.join('\n'));
console.log(`\nCasos: ${CASOS.length}, passaram: ${CASOS.length - falhas}, falharam: ${falhas}`);
const amostra = await fetch(BASE + '/paula-souza');
console.log('\nCabeçalhos de /paula-souza:');
for (const k of [...Object.keys(SEGURANCA), 'Cache-Control', 'X-Multiplica-Worker']) console.log(`  ${k}: ${amostra.headers.get(k)}`);
process.exit(falhas ? 1 : 0);
