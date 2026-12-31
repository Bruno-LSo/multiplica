/* publicacao/testes/servidor.mjs
   Servidor de teste: um pacote montado, com o worker.mjs de verdade e os cabeçalhos do _headers. Abre na hora e serve
   qualquer pasta. O aplicativo.py usa para trocar a versão, desligar e derrubar sem mexer no pacote do repositório.
   O nome pedido (Host) chega ao Worker: dá para conferir o www e os 2 endereços na mesma porta.
   Para o comportamento exato da Cloudflare, use o wrangler dev (publicacao/LEIA-ME.md).
   Uso: node publicacao/testes/servidor.mjs <pasta do pacote> <porta> [caminho do worker.mjs] */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [pasta, porta, worker = join(import.meta.dirname, '..', 'worker.mjs')] = process.argv.slice(2);
const { default: codigo } = await import(pathToFileURL(resolve(worker)));
// páginas que passam pelo Worker antes do arquivo (run_worker_first)
const { PELO_WORKER = [] } = await import(pathToFileURL(join(dirname(resolve(worker)), 'rotas.mjs')));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

function regras() {
  const lista = [];
  for (const linha of readFileSync(join(pasta, '_headers'), 'utf8').split('\n')) {
    if (!linha.trim() || linha.startsWith('#')) continue;
    if (!linha.startsWith(' ')) { lista.push([linha.trim(), []]); continue; }
    lista.at(-1)[1].push(linha.trim());
  }
  return lista;
}
function arquivo(caminho) {
  const f = join(pasta, caminho);
  if (caminho === '/_headers' || !existsSync(f) || !statSync(f).isFile()) return new Response(null, { status: 404 });
  const corpo = readFileSync(f);
  const h = new Headers({ 'Content-Type': TIPOS[extname(f)] || 'application/octet-stream', ETag: `"${createHash('sha256').update(corpo).digest('hex').slice(0, 20)}"` });
  for (const [padrao, linhas] of regras()) {
    if (padrao.endsWith('*') ? !caminho.startsWith(padrao.slice(0, -1)) : padrao !== caminho) continue;
    for (const l of linhas) { if (l.startsWith('! ')) h.delete(l.slice(2)); else h.set(l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()); }
  }
  return new Response(corpo, { headers: h });
}
const env = { ASSETS: { fetch: async (u) => arquivo(new URL(u.url || u).pathname) } };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let r = PELO_WORKER.includes(url.pathname) ? new Response(null, { status: 404 }) : arquivo(decodeURI(url.pathname));
  if (r.status === 404) r = await codigo.fetch(new Request(url, { method: req.method, headers: { cookie: req.headers.cookie || '' } }), env);
  const igual = r.headers.get('etag') && req.headers['if-none-match'] === r.headers.get('etag');
  res.writeHead(igual ? 304 : r.status, Object.fromEntries(r.headers));
  res.end(igual || !r.body ? undefined : Buffer.from(await r.arrayBuffer()));
}).listen(Number(porta), '127.0.0.1', () => console.log('pronto'));
