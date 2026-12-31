// publicacao/testes/buscadores.test.mjs
// Onda B12: nada do site entra em buscador, e a prévia do link é igual em todo convite.
// Falha se 1 rota do Worker, 1 arquivo do pacote ou 1 página sair sem a regra. Uso: node --test publicacao/testes/
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CACHE, CSP, ROBOS, textoHeaders } from '../cabecalhos.mjs';
import { listar, WEB } from '../montar.mjs';
import { montarSite } from '../../integracao/pilha.mjs';
import { LEVA, PELO_WORKER, WWW } from '../rotas.mjs';
import { ENDERECO_PUBLICO, NOME_PRODUTO, SUPABASE_URL } from '../../web/js/config.js';

// pacote próprio, numa pasta temporária: rotas.test.mjs monta o de publicacao/pacote ao mesmo tempo
const pasta = mkdtempSync(join(tmpdir(), 'multiplica-buscadores-'));
after(() => rmSync(pasta, { recursive: true, force: true }));
const PACOTE = join(montarSite(pasta, SUPABASE_URL), 'publicacao', 'pacote');
const arquivos = listar(PACOTE);
// o Worker da mesma montagem: parte.gerado.mjs só existe depois dela
const { default: worker } = await import(pathToFileURL(join(pasta, 'publicacao', 'worker.mjs')));
const pacote = (f) => readFileSync(join(PACOTE, f));
const env = { ASSETS: { fetch: async (u) => { try { return new Response(pacote(new URL(u).pathname), { headers: { 'Content-Type': 'text/html', ETag: '"a"', 'Content-Length': '9' } }); } catch { return new Response(null, { status: 404 }); } } } };
const pedir = (u, e = env) => worker.fetch(new Request(u), e);
const META = `<meta name="robots" content="${ROBOS}">`;

test('buscador: a regra é noindex, nofollow, noarchive', () => assert.equal(ROBOS, 'noindex, nofollow, noarchive'));

test('buscador: toda resposta do Worker leva o cabeçalho, nos 3 endereços, em toda rota', async () => {
  const caminhos = [...Object.keys(LEVA), ...PELO_WORKER, '/paula-souza', '/paula-souza?canal=qr', '/Paula-Souza', '/paula-souza/', '/convite.html?c=paula-souza', '/a/b/c', '/ab', '/jos%C3%A9', '/naoexiste.js', '/%E0%A4%A'];
  const tipos = new Set();
  for (const base of [ENDERECO_PUBLICO, `https://${WWW}`, 'https://multiplica.bruno-ls.workers.dev']) {
    for (const c of caminhos) {
      const r = await pedir(base + c);
      tipos.add(r.headers.get('x-multiplica-worker'));
      assert.equal(r.headers.get('x-robots-tag'), ROBOS, base + c);
      const corpo = await r.text();
      if (r.status === 200 || r.status === 404) assert.ok(corpo.includes(META), `${base}${c}: página sem a meta`);
    }
  }
  assert.deepEqual([...tipos].sort(), ['convite', 'nao-existe', 'pagina', 'redirecionar', 'www']);
});

test('buscador: a resposta de erro também leva o cabeçalho, com e sem a página de erro', async () => {
  const quebrado = { ASSETS: { fetch: async (u) => { if (new URL(u).pathname === '/erro.html') return env.ASSETS.fetch(u); throw new Error('fora'); } } };
  for (const e of [quebrado, { ASSETS: { fetch: async () => { throw new Error('fora'); } } }]) {
    const r = await pedir(`${ENDERECO_PUBLICO}/paula-souza`, e);
    assert.equal(r.status, 500);
    assert.equal(r.headers.get('x-robots-tag'), ROBOS);
  }
});

test('buscador: arquivo que sai sem o Worker leva o cabeçalho pela regra geral, e nenhuma outra regra tira', () => {
  const t = textoHeaders(), geral = t.slice(t.indexOf('/*'), t.indexOf(CACHE[0][0]));
  assert.match(geral, new RegExp(`\\n {2}X-Robots-Tag: ${ROBOS}\\n`));
  assert.doesNotMatch(t, /! X-Robots-Tag/i);
  assert.equal(t.match(/X-Robots-Tag/g).length, 1);
});

test('buscador: toda página do pacote leva a meta, 1 vez', () => {
  const paginas = arquivos.filter((f) => f.endsWith('.html'));
  assert.equal(paginas.length, 6);
  for (const f of paginas) assert.equal(pacote(f).toString().split('<meta name="robots"').length - 1, 1, f);
  for (const f of paginas) assert.ok(pacote(f).toString().includes(META), f);
});

test('robots.txt: está na raiz e não bloqueia nada; bloqueio esconderia o noindex do buscador', () => {
  assert.ok(arquivos.includes('/robots.txt'));
  const regras = pacote('robots.txt').toString().split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
  assert.deepEqual(regras, ['User-agent: *', 'Disallow:']);
});

/* ---------- prévia do link ---------- */
const metas = (t) => Object.fromEntries([...t.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)">/g)].map((m) => [m[1], m[2]]));

test('prévia: convite e entrada têm título, texto, figura, endereço e cartão', () => {
  for (const f of ['convite.html', 'app/entrar.html']) {
    const m = metas(readFileSync(join(WEB, f), 'utf8'));
    for (const k of ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card']) assert.ok(m[k], `${f}: ${k}`);
    assert.equal(m['og:image'], `${ENDERECO_PUBLICO}/imagens/compartilhar.png`, f);
    assert.equal(m['og:site_name'], NOME_PRODUTO, f);
    assert.equal(m['twitter:card'], 'summary_large_image', f);
    assert.ok(m['og:url'].startsWith(`${ENDERECO_PUBLICO}/`), f);
    // o texto escrito na página é o da página publicada: nada de nome de candidatura entra depois
    assert.doesNotMatch(readFileSync(join(WEB, f), 'utf8'), /\{\{|\$\{/);
  }
});

test('prévia: igual em todo convite; só o endereço é o do próprio convite', async () => {
  const ler = async (c) => { const r = await pedir(ENDERECO_PUBLICO + c); assert.equal(r.headers.get('content-length'), null); assert.equal(r.headers.get('etag'), null); return metas(await r.text()); };
  const a = await ler('/paula-souza?canal=qr'), b = await ler('/Otavio-Reis');
  assert.equal(a['og:url'], `${ENDERECO_PUBLICO}/paula-souza`);
  assert.equal(b['og:url'], `${ENDERECO_PUBLICO}/otavio-reis`);
  for (const m of [a, b]) delete m['og:url'];
  assert.deepEqual(a, b);
  assert.doesNotMatch(JSON.stringify(a), /paula|otavio/i);
});

test('prévia: figura de 1200 x 630 px e até 100 KB; a CSP não mudou por causa dela', () => {
  const png = pacote('imagens/compartilhar.png');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length <= 100 * 1024, `${png.length} bytes`);
  assert.match(CSP, /(^|; )img-src 'self'(;|$)/);
});
