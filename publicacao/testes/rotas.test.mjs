// publicacao/testes/rotas.test.mjs
// Regra de rota do Worker, palavras reservadas, cabeçalhos e pacote. Uso: node --test publicacao/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { decidirRota, ehSlug, saidaDoWww, PELO_WORKER, RESERVADAS, WWW } from '../rotas.mjs';
import { CSP, SEGURANCA, SCRIPTS_EMBUTIDOS, textoHeaders, cabecalhosDoWorker } from '../cabecalhos.mjs';
import { montar, scriptsEmbutidos, semComentarios, WEB, PACOTE } from '../montar.mjs';
import { ENDERECO_PUBLICO, SUPABASE_URL } from '../../web/js/config.js';
import { RESERVADAS as DA_TELA } from '../../web/js/regras.js';

// o Worker usa parte.gerado.mjs, que só existe depois de montar
montar({ silencioso: true });
const { default: worker } = await import('../worker.mjs');

const ARQUIVOS = new Set(['/app/entrar.html', '/app/app.html', '/app/versao.json', '/sw.js', '/manifest.webmanifest', '/convite.html', '/404.html', '/css/base.css', '/js/app.js', '/fontes/Geist-Variable.woff2']);
const rota = (c) => decidirRota(c, ARQUIVOS).tipo;

const CASOS = [
  // [caminho, tipo esperado, motivo]
  ['/', 'redirecionar', 'raiz leva à entrada'],
  ['/entrar', 'redirecionar', 'endereço curto da entrada'],
  ['/app', 'redirecionar', 'endereço curto do app'],
  ['/app/entrar.html', 'arquivo', 'a entrada'],
  ['/app/app.html', 'arquivo', 'a casca do app'],
  ['/sw.js', 'arquivo', 'service worker na raiz'],
  ['/manifest.webmanifest', 'arquivo', 'manifesto na raiz'],
  ['/sw', 'nao-existe', 'reservada no banco'],
  ['/app/paula-souza', 'nao-existe', 'convite não abre dentro de /app/'],
  ['/index.html', 'nao-existe', 'não há index.html no pacote'],
  ['/css/base.css', 'arquivo', 'arquivo que existe'],
  ['/js/app.js', 'arquivo', 'módulo que existe'],
  ['/entrar.html', 'redirecionar', 'endereço antigo da entrada'],
  ['/app.html', 'redirecionar', 'endereço antigo do app'],
  ['/fontes/Geist-Variable.woff2', 'arquivo', 'fonte que existe'],
  ['/paula-souza', 'convite', 'slug válido'],
  ['/feira-de-campinas', 'convite', 'slug com 3 trechos de hífen'],
  ['/abc', 'convite', 'slug com 3 caracteres, o mínimo'],
  ['/' + 'a'.repeat(40), 'convite', 'slug com 40 caracteres, o máximo'],
  ['/joao2026', 'convite', 'slug com número'],
  ['/2026', 'convite', 'slug só com número'],
  ['/Paula-Souza', 'convite', 'maiúscula: o banco e a página convertem para minúscula'],
  ['/removida-0123456789abcdef', 'convite', 'link de pessoa removida: o banco responde que não existe'],
  ['/' + 'a'.repeat(41), 'nao-existe', 'slug com 41 caracteres'],
  ['/ab', 'nao-existe', 'slug com 2 caracteres'],
  ['/admin', 'nao-existe', 'reservada no banco'],
  ['/convite', 'nao-existe', 'reservada: a página do convite só abre por /<slug> ou convite.html'],
  ['/css', 'nao-existe', 'pasta sem índice'],
  ['/fontes', 'nao-existe', 'reservada só na web'],
  ['/exemplo', 'nao-existe', 'reservada só na web'],
  ['/testes', 'nao-existe', 'pasta que não vai ao ar'],
  ['/ferramentas', 'nao-existe', 'pasta que não vai ao ar'],
  ['/ADMIN', 'nao-existe', 'reservada em maiúscula'],
  ['/jos%C3%A9', 'nao-existe', 'acento codificado'],
  ['/josé', 'nao-existe', 'acento sem codificar'],
  ['/paula.souza', 'nao-existe', 'ponto'],
  ['/naoexiste.js', 'nao-existe', 'arquivo que não existe na raiz'],
  ['/js/naoexiste.js', 'nao-existe', 'arquivo que não existe numa pasta'],
  ['/css/base.css.map', 'nao-existe', 'arquivo que não existe ao lado de um que existe'],
  ['/paula-souza/extra', 'nao-existe', '2 trechos'],
  ['/a/b/c', 'nao-existe', '3 trechos'],
  ['/paula--souza', 'nao-existe', 'hífen duplo'],
  ['/-paula', 'nao-existe', 'começa com hífen'],
  ['/paula-', 'nao-existe', 'termina com hífen'],
  ['/paula_souza', 'nao-existe', 'sublinhado'],
  ['/paula%20souza', 'nao-existe', 'espaço'],
  ['/paula%2Fsouza', 'nao-existe', 'barra codificada vira 2 trechos'],
  ['/%E0%A4%A', 'nao-existe', 'codificação quebrada'],
  ['//paula-souza', 'nao-existe', 'barra dupla'],
  ['', 'redirecionar', 'vazio vira a raiz'],
  ['/.well-known/security.txt', 'nao-existe', 'pasta com ponto'],
];

for (const [caminho, esperado, motivo] of CASOS) {
  test(`rota ${JSON.stringify(caminho)}: ${esperado} (${motivo})`, () => assert.equal(rota(caminho), esperado));
}

test('rota /paula-souza/ volta para /paula-souza', () => {
  assert.deepEqual(decidirRota('/paula-souza/'), { tipo: 'redirecionar', destino: '/paula-souza', codigo: 301 });
});
test('rota das páginas: endereço curto e endereço antigo da entrada levam a /app/entrar.html', () => {
  for (const c of ['/', '/entrar', '/entrar/', '/entrar.html', '/app/entrar']) assert.deepEqual(decidirRota(c), { tipo: 'redirecionar', destino: '/app/entrar.html', codigo: 302 }, c);
});
test('rota das páginas: endereço curto e endereço antigo do app levam a /app/app.html', () => {
  for (const c of ['/app', '/app/', '/app.html']) assert.deepEqual(decidirRota(c), { tipo: 'redirecionar', destino: '/app/app.html', codigo: 302 }, c);
});
test('rota /a/b/ com barra no fim continua 404', () => assert.equal(decidirRota('/a/b/').tipo, 'nao-existe'));

test('ehSlug segue a regra de multiplica.norm_slug', () => {
  for (const s of ['abc', 'paula-souza', 'a1b', '1-2']) assert.ok(ehSlug(s), s);
  for (const s of ['', null, 'ab', 'a--b', '-ab', 'ab-', 'á-b', 'a b', 'a.b', 'a_b', 'app', 'entrar']) assert.ok(!ehSlug(s), String(s));
});

test('palavras reservadas: a lista pedida está toda lá', () => {
  for (const p of ['entrar', 'app', 'css', 'js', 'dados', 'fontes', 'vendor', 'exemplo', 'testes', 'ferramentas', 'convite', 'index', '404', 'erro']) {
    assert.ok(RESERVADAS.has(p), p);
  }
});

test('palavras reservadas: a lista da web é a do banco, palavra por palavra (banco/cargas/0200_referencia.sql)', () => {
  const sql = readFileSync(join(WEB, '..', 'banco', 'cargas', '0200_referencia.sql'), 'utf8');
  const bloco = sql.slice(sql.indexOf('insert into multiplica.palavra_reservada'));
  const doBanco = [...bloco.slice(0, bloco.indexOf(';')).matchAll(/\('([a-z0-9-]+)'\)/g)].map((m) => m[1]).sort();
  assert.equal(doBanco.length, 50);
  assert.deepEqual([...RESERVADAS].sort(), doBanco);
  assert.deepEqual([...DA_TELA].sort(), doBanco); // sem palavra repetida na lista que a tela usa
});

/* ---------- domínio próprio ---------- */
const ANTIGO = 'https://multiplica.bruno-ls.workers.dev';
// só wrangler.jsonc: tira a linha de comentário e lê como JSON
const wrangler = () => JSON.parse(readFileSync(join(WEB, '..', 'publicacao', 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const env = { ASSETS: { fetch: async (u) => new Response(`arquivo ${new URL(u).pathname}`, { headers: { 'Content-Type': 'text/html' } }) } };
const pedir = (u) => worker.fetch(new Request(u), env);

test('domínio: as 2 rotas são domínio próprio, e o endereço antigo segue ligado', () => {
  const c = wrangler();
  assert.deepEqual(c.routes, [{ pattern: new URL(ENDERECO_PUBLICO).hostname, custom_domain: true }, { pattern: WWW, custom_domain: true }]);
  assert.equal(c.workers_dev, true);
  assert.equal(ENDERECO_PUBLICO, 'https://multipliqueai.com.br');
});

test('domínio: toda página do pacote passa pelo Worker, e só elas', () => {
  assert.deepEqual(wrangler().assets.run_worker_first, PELO_WORKER);
  const { arquivos } = montar({ silencioso: true });
  assert.deepEqual(arquivos.filter((f) => f.endsWith('.html')).sort(), [...PELO_WORKER].sort());
});

test('www: 301 para o principal, com o caminho e a consulta; nunca para outro site', async () => {
  for (const c of ['/', '/entrar?sessao=terminou', '/app', '/app/app.html', '/app/entrar.html?modo=exemplo', '/convite.html?c=paula-souza', '/paula-souza?canal=qr&x=a%20b', '/paula-souza/', '/nao/existe', '//outro.example/x', '/jos%C3%A9']) {
    const r = await pedir(`https://${WWW}${c}`);
    assert.equal(r.status, 301, c);
    assert.equal(r.headers.get('location'), ENDERECO_PUBLICO + c, c);
    assert.equal(new URL(r.headers.get('location')).origin, ENDERECO_PUBLICO, c);
    assert.equal(r.headers.get('strict-transport-security'), SEGURANCA['Strict-Transport-Security'], c);
  }
  assert.equal(saidaDoWww(new URL('http://www.multipliqueai.com.br/paula-souza')), `${ENDERECO_PUBLICO}/paula-souza`);
});

test('principal e endereço antigo: a mesma resposta, sem sair do endereço em que a pessoa está', async () => {
  for (const base of [ENDERECO_PUBLICO, ANTIGO]) {
    for (const [c, codigo, rota] of [['/paula-souza?canal=qr', 200, 'convite'], ['/app/app.html', 200, 'pagina'], ['/app/entrar.html?modo=exemplo', 200, 'pagina'], ['/convite.html?c=paula-souza', 200, 'pagina'], ['/a/b/c', 404, 'nao-existe']]) {
      const r = await pedir(base + c);
      assert.equal(r.status, codigo, base + c);
      assert.equal(r.headers.get('x-multiplica-worker'), rota, base + c);
      for (const k of Object.keys(SEGURANCA)) assert.equal(r.headers.get(k), SEGURANCA[k], `${base}${c}: ${k}`);
      assert.equal(r.headers.get('cache-control'), 'no-store', base + c);
    }
    assert.equal((await pedir(`${base}/entrar?ligar=x`)).headers.get('location'), '/app/entrar.html?ligar=x');
    assert.equal(saidaDoWww(new URL(base)), null);
  }
});

test('CSP: fechada, com Supabase e ViaCEP no connect-src', () => {
  assert.match(CSP, /default-src 'none'/);
  assert.match(CSP, /frame-ancestors 'none'/);
  assert.match(CSP, new RegExp(`connect-src 'self' ${SUPABASE_URL.replace(/\./g, '\\.')} https://viacep\\.com\\.br`));
  assert.doesNotMatch(CSP, /script-src[^;]*unsafe/);
  assert.doesNotMatch(CSP, /\*/);
  assert.match(CSP, /(^|; )manifest-src 'self'(;|$)/);
  assert.match(CSP, /(^|; )worker-src 'self'(;|$)/);
});

test('CSP: cada script embutido das páginas tem o hash liberado', () => {
  for (const f of ['app/entrar.html', 'app/app.html', 'app/sem-conexao.html', 'convite.html']) {
    const hs = scriptsEmbutidos(readFileSync(join(WEB, f), 'utf8'));
    assert.ok(hs.length >= 1, f);
    for (const h of hs) assert.ok(SCRIPTS_EMBUTIDOS[h], `${f}: ${h}`);
  }
});

test('páginas 404 e de erro: vidro, tema claro por padrão, tema guardado, dentro da CSP', () => {
  for (const f of ['404.html', 'erro.html']) {
    const t = readFileSync(join(WEB, '..', 'publicacao', 'paginas', f), 'utf8');
    const scripts = [...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(scripts.length, 1, f);
    assert.ok(SCRIPTS_EMBUTIDOS[scriptsEmbutidos(t)[0]], `${f}: script fora da CSP`);
    for (const [guardado, tema] of [[null, 'claro'], ['claro', 'claro'], ['escuro', 'escuro']]) {
      const barra = { content: '#e9f0f3' };
      const document = { documentElement: { dataset: {} }, querySelector: () => barra };
      new Function('document', 'localStorage', scripts[0])(document, { getItem: () => guardado });
      assert.equal(document.documentElement.dataset.tema, tema, `${f}: guardado ${guardado}`);
      assert.equal(barra.content, tema === 'escuro' ? '#0a1524' : '#e9f0f3', `${f}: cor da barra, guardado ${guardado}`);
    }
    assert.match(t, /class="fundo-vivo" aria-hidden="true"/);
    // nada de fora, sem folha embutida e sem módulo: a página abre mesmo com o resto fora do ar
    assert.doesNotMatch(t, /<style|https?:\/\/|<script[^>]+src|<img/);
    for (const [, h] of t.matchAll(/<link[^>]+href="([^"]+)"/g)) assert.match(h, /^\/css\//);
  }
});

test('cabeçalhos do Worker: segurança e sem cache', () => {
  const h = cabecalhosDoWorker({ 'Content-Type': 'text/html' });
  for (const k of Object.keys(SEGURANCA)) assert.equal(h.get(k), SEGURANCA[k]);
  assert.equal(h.get('Cache-Control'), 'no-store');
  assert.equal(h.get('Content-Type'), 'text/html');
});

test('_headers: regra geral primeiro, cache de arquivo depois', () => {
  const t = textoHeaders();
  assert.ok(t.indexOf('/*') < t.indexOf('/css/*'));
  assert.match(t, /\/css\/\*\n {2}! Cache-Control\n {2}Cache-Control: public, max-age=0, must-revalidate/);
  for (const f of ['/sw.js', '/manifest.webmanifest', '/app/versao.json']) assert.match(t, new RegExp(`\\n${f.replace(/\./g, '\\.')}\\n {2}! Cache-Control\\n {2}Cache-Control: no-cache\\n`), f);
  assert.match(t, /\/manifest\.webmanifest\n.*\n.*\n {2}Content-Type: application\/manifest\+json/);
  for (const linha of t.split('\n')) assert.ok(linha.length <= 2000, 'linha acima de 2.000 caracteres');
});

test('pacote: fora testes, ferramentas, LEIA-ME e Python; raiz só com reservadas', () => {
  const { arquivos } = montar({ silencioso: true });
  assert.ok(!arquivos.includes('/index.html') && arquivos.includes('/404.html') && arquivos.includes('/erro.html') && arquivos.includes('/_headers'));
  assert.ok(!arquivos.some((f) => /testes|ferramentas|\.md$|\.py$|__pycache__/.test(f)), 'arquivo que não devia ir ao ar');
  for (const nome of readdirSync(PACOTE)) if (nome !== '_headers') assert.ok(RESERVADAS.has(nome.replace(/\.[a-z]+$/, '')), nome);
  // todo arquivo do pacote é arquivo para a rota, nunca convite
  const conjunto = new Set(arquivos);
  for (const f of arquivos) assert.equal(decidirRota(f, conjunto).tipo, 'arquivo', f);
});

test('pacote: o CSS sai sem comentário e com as mesmas regras', () => {
  const { arquivos } = montar({ silencioso: true });
  const folhas = arquivos.filter((f) => f.endsWith('.css'));
  assert.ok(folhas.length >= 5);
  const juntar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
  for (const f of folhas) {
    const [de, para] = [readFileSync(join(WEB, f), 'utf8'), readFileSync(join(PACOTE, f), 'utf8')];
    assert.doesNotMatch(para, /\/\*/, f);
    assert.equal(juntar(para), juntar(de), f);
  }
  assert.equal(semComentarios('a::before { content: "/* fica */"; } /* sai */\n\n/* sai\n */\nb { top: 0; }\n'), 'a::before { content: "/* fica */"; } \nb { top: 0; }\n');
});

test('pacote: cada página avisa todos os módulos que usa ao abrir, e só eles', () => {
  montar({ silencioso: true });
  const ler = (f) => readFileSync(join(PACOTE, f), 'utf8');
  for (const [pagina, entrada] of [['convite.html', '/js/convite.js'], ['app/app.html', '/js/app.js'], ['app/entrar.html', '/js/entrar.js']]) {
    const avisos = [...ler(pagina).matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
    assert.ok(avisos.length > 10, pagina);
    assert.deepEqual(avisos, [...new Set(avisos)], `${pagina}: aviso repetido`);
    for (const m of [entrada, ...avisos]) {
      for (const [, de] of ler(m).matchAll(/ from '(\.[^']+)';/g)) {
        const alvo = posix.join(posix.dirname(m), de);
        assert.ok(alvo === entrada || avisos.includes(alvo), `${pagina}: ${m} usa ${alvo} sem aviso`);
      }
    }
    assert.ok(!avisos.some((m) => /^\/js\/(exemplo|telas)\//.test(m)), `${pagina}: módulo que só carrega quando precisa`);
  }
});
