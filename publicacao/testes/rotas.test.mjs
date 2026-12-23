// publicacao/testes/rotas.test.mjs
// Regra de rota do Worker, palavras reservadas, cabeçalhos e pacote. Uso: node --test publicacao/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { decidirRota, ehSlug, RESERVADAS, RESERVADAS_BANCO, RESERVADAS_SO_WEB } from '../rotas.mjs';
import { CSP, SEGURANCA, SCRIPTS_EMBUTIDOS, textoHeaders, cabecalhosDoWorker } from '../cabecalhos.mjs';
import { montar, scriptsEmbutidos, WEB, PACOTE } from '../montar.mjs';
import { SUPABASE_URL } from '../../web/js/config.js';

const ARQUIVOS = new Set(['/entrar.html', '/app.html', '/convite.html', '/404.html', '/css/base.css', '/js/app.js', '/fontes/Geist-Variable.woff2']);
const rota = (c) => decidirRota(c, ARQUIVOS).tipo;

const CASOS = [
  // [caminho, tipo esperado, motivo]
  ['/', 'pagina', 'raiz abre a entrada'],
  ['/entrar', 'pagina', 'endereço curto da entrada'],
  ['/app', 'pagina', 'endereço curto do app'],
  ['/index.html', 'nao-existe', 'não há index.html no pacote'],
  ['/css/base.css', 'arquivo', 'arquivo que existe'],
  ['/js/app.js', 'arquivo', 'módulo que existe'],
  ['/entrar.html', 'arquivo', 'endereço antigo com .html'],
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
  ['', 'pagina', 'vazio vira a raiz'],
  ['/.well-known/security.txt', 'nao-existe', 'pasta com ponto'],
];

for (const [caminho, esperado, motivo] of CASOS) {
  test(`rota ${JSON.stringify(caminho)}: ${esperado} (${motivo})`, () => assert.equal(rota(caminho), esperado));
}

test('rota /paula-souza/ volta para /paula-souza', () => {
  assert.deepEqual(decidirRota('/paula-souza/'), { tipo: 'redirecionar', destino: '/paula-souza' });
});
test('rota /entrar/ e /app/ voltam para o endereço sem barra', () => {
  assert.deepEqual(decidirRota('/entrar/'), { tipo: 'redirecionar', destino: '/entrar' });
  assert.deepEqual(decidirRota('/app/'), { tipo: 'redirecionar', destino: '/app' });
});
test('rota das páginas: / e /entrar abrem entrar.html, /app abre app.html', () => {
  assert.deepEqual(decidirRota('/'), { tipo: 'pagina', destino: '/entrar.html' });
  assert.deepEqual(decidirRota('/entrar'), { tipo: 'pagina', destino: '/entrar.html' });
  assert.deepEqual(decidirRota('/app'), { tipo: 'pagina', destino: '/app.html' });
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

test('palavras reservadas: a cópia do banco bate com a carga banco/cargas/0200_referencia.sql', () => {
  const sql = readFileSync(join(WEB, '..', 'banco', 'cargas', '0200_referencia.sql'), 'utf8');
  const bloco = sql.slice(sql.indexOf('insert into multiplica.palavra_reservada'));
  const doBanco = [...bloco.slice(0, bloco.indexOf(';')).matchAll(/\('([a-z0-9-]+)'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual([...RESERVADAS_BANCO].sort(), doBanco);
  assert.equal(doBanco.length, 42);
  for (const p of RESERVADAS_SO_WEB) assert.ok(!doBanco.includes(p), `${p} já está no banco: tire de RESERVADAS_SO_WEB`);
});

test('CSP: fechada, com Supabase e ViaCEP no connect-src', () => {
  assert.match(CSP, /default-src 'none'/);
  assert.match(CSP, /frame-ancestors 'none'/);
  assert.match(CSP, new RegExp(`connect-src 'self' ${SUPABASE_URL.replace(/\./g, '\\.')} https://viacep\\.com\\.br`));
  assert.doesNotMatch(CSP, /script-src[^;]*unsafe/);
  assert.doesNotMatch(CSP, /\*/);
});

test('CSP: cada script embutido das páginas tem o hash liberado', () => {
  for (const f of ['entrar.html', 'app.html', 'convite.html']) {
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
      const document = { documentElement: { dataset: {} } };
      new Function('document', 'localStorage', scripts[0])(document, { getItem: () => guardado });
      assert.equal(document.documentElement.dataset.tema, tema, `${f}: guardado ${guardado}`);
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
  for (const linha of t.split('\n')) assert.ok(linha.length <= 2000, 'linha acima de 2.000 caracteres');
});

test('pacote: fora testes, ferramentas, LEIA-ME e Python; raiz só com reservadas', () => {
  const { arquivos } = montar({ silencioso: true });
  assert.ok(!arquivos.includes('/index.html') && arquivos.includes('/404.html') && arquivos.includes('/erro.html') && arquivos.includes('/_headers'));
  assert.ok(!arquivos.some((f) => /testes|ferramentas|\.md$|\.py$|__pycache__/.test(f)), 'arquivo que não devia ir ao ar');
  for (const nome of readdirSync(PACOTE)) if (nome !== '_headers') assert.ok(RESERVADAS.has(nome.replace(/\.html$/, '')), nome);
  // todo arquivo do pacote é arquivo para a rota, nunca convite
  const conjunto = new Set(arquivos);
  for (const f of arquivos) assert.equal(decidirRota(f, conjunto).tipo, 'arquivo', f);
});
