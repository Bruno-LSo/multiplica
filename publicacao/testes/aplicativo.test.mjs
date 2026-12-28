// publicacao/testes/aplicativo.test.mjs
// Aplicativo instalável: manifesto, ícones, service worker (o que ele responde e o que deixa passar) e a versão do pacote.
// O service worker roda aqui numa caixa (node:vm) com rede e cache de mentira. O navegador de verdade fica em aplicativo.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WEB, daCasca, listar } from '../montar.mjs';
import { decidirRota } from '../rotas.mjs';
import { NOME_PRODUTO, SUPABASE_URL } from '../../web/js/config.js';

const ler = (f) => readFileSync(join(WEB, f), 'utf8');
const manifesto = JSON.parse(ler('manifest.webmanifest'));
const SITE = 'https://multiplica.exemplo';

// largura, altura e tipo de cor do PNG (6 e 4 têm transparência)
function png(f) {
  const b = readFileSync(join(WEB, f));
  assert.equal(b.toString('latin1', 1, 4), 'PNG', f);
  return { lado: `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, transparente: [4, 6].includes(b[25]) };
}
// largura e altura do JPEG, no primeiro quadro (SOF)
function jpg(f) {
  const b = readFileSync(join(WEB, f));
  for (let i = 2; i < b.length;) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

test('manifesto: os campos que o navegador e o PWABuilder pedem', () => {
  for (const c of ['id', 'name', 'short_name', 'description', 'start_url', 'scope', 'theme_color', 'background_color', 'orientation']) assert.ok(manifesto[c], c);
  assert.equal(manifesto.lang, 'pt-BR');
  assert.equal(manifesto.dir, 'ltr');
  assert.equal(manifesto.display, 'standalone');
  assert.ok(manifesto.display_override.length && manifesto.categories.length);
  assert.equal(manifesto.prefer_related_applications, false);
  // o nome tem 13 letras, 1 a mais que o recomendado para o nome curto. A grafia é uma só, por ordem do dono do produto
  assert.equal(manifesto.short_name, NOME_PRODUTO);
  assert.equal(manifesto.name, `${NOME_PRODUTO}: rede de apoio`);
  assert.match(ler('css/tokens.css'), new RegExp(`--fundo: ${manifesto.theme_color};`), 'cor do tema claro');
});

test('manifesto: cada imagem existe, com o tamanho e o tipo que ele diz', () => {
  const imagens = [...manifesto.icons, ...manifesto.screenshots, ...manifesto.shortcuts.flatMap((s) => s.icons)];
  for (const i of imagens) {
    if (i.type === 'image/png') assert.equal(png(i.src).lado, i.sizes, i.src); else assert.equal(jpg(i.src), i.sizes, i.src);
  }
  const de = (p) => manifesto.icons.filter((i) => i.purpose === p).map((i) => parseInt(i.sizes, 10));
  assert.deepEqual(de('any'), [48, 72, 96, 128, 144, 152, 167, 180, 192, 256, 384, 512, 1024]);
  assert.deepEqual(de('maskable'), [192, 512]);
  assert.deepEqual(de('monochrome'), [512]);
  const telas = (f) => manifesto.screenshots.filter((s) => s.form_factor === f && s.label);
  assert.ok(telas('narrow').length >= 3 && telas('wide').length >= 2);
});

test('ícones: apple-touch-icon e maskable sem transparência; favicon.ico de 32 px', () => {
  assert.deepEqual(png('imagens/apple-touch-icon.png'), { lado: '180x180', transparente: false });
  for (const t of [192, 512]) assert.equal(png(`imagens/icone-maskable-${t}.png`).transparente, false);
  assert.equal(png('imagens/icone-monochrome-512.png').transparente, true);
  const ico = readFileSync(join(WEB, 'favicon.ico'));
  assert.deepEqual([ico.readUInt16LE(2), ico.readUInt16LE(4), ico[6], ico[7]], [1, 1, 32, 32]);
});

test('alcance: a entrada, o app e os atalhos ficam dentro; o convite fica fora', () => {
  const dentro = (u) => new URL(u, SITE).pathname.startsWith(manifesto.scope);
  assert.ok(manifesto.scope.endsWith('/'), 'sem a barra no fim, /app também casaria com /apparecida');
  for (const u of [manifesto.start_url, '/app/entrar.html', ...manifesto.shortcuts.map((s) => s.url)]) assert.ok(dentro(u), u);
  for (const u of ['/paula-souza', '/apparecida', '/convite.html', '/']) assert.ok(!dentro(u), u);
  for (const u of ['/', '/entrar', '/app']) assert.ok(dentro(decidirRota(u).destino), `${u} leva para dentro`);
  assert.deepEqual(manifesto.shortcuts.map((s) => s.name), ['Hoje', 'Rede', 'Convites', 'Criar convite']);
  assert.match(ler('js/telas/convites.js'), /criar-link/, 'o atalho Criar convite aciona um botão que existe');
});

test('páginas: as de /app/ ligam o manifesto e as marcas do iOS; o convite não oferece instalação', () => {
  for (const f of ['app/app.html', 'app/entrar.html']) {
    const t = ler(f);
    for (const p of ['rel="manifest" href="/manifest.webmanifest"', 'rel="apple-touch-icon"', 'name="theme-color"', 'apple-mobile-web-app-capable', 'apple-mobile-web-app-title', 'apple-mobile-web-app-status-bar-style', 'viewport-fit=cover']) assert.ok(t.includes(p), `${f}: ${p}`);
  }
  assert.doesNotMatch(ler('convite.html'), /manifest|aplicativo\.css/);
  assert.doesNotMatch(ler('js/convite.js'), /servico\.js|instalar\.js/);
});

test('registro do service worker: escrito no HTML do app e da entrada, onde o PWABuilder procura, e fora do convite', () => {
  // a expressão é a de ServiceWorkerDetector.cs, no repositório do PWABuilder; a busca inteira dele fica em aplicativo.py
  const registro = (f) => ler(f).match(/navigator\.serviceWorker\.register\(\s*(['"])(.*?)\1/)?.[2];
  for (const f of ['app/app.html', 'app/entrar.html']) {
    assert.equal(registro(f), '/sw.js', f);
    assert.match(ler(f), /scope: '\/app\/', updateViaCache: 'none'/, f);
    // script embutido depois do CSS espera o CSS chegar e atrasa o módulo da página: medido, 200 ms a mais em rede lenta
    assert.ok(ler(f).indexOf('registrarServico') < ler(f).indexOf('rel="stylesheet"'), `${f}: registro antes do CSS`);
  }
  assert.doesNotMatch(ler('convite.html'), /serviceWorker/);
  // a página só declara: quem chama é servico.js, depois de ler a chave de desligar
  const servico = ler('js/servico.js');
  assert.doesNotMatch(servico, /serviceWorker\.register\(/, 'o registro mora num lugar só');
  assert.ok(servico.indexOf("chave === 'desligado'") < servico.indexOf('registrarServico?.()'), 'a chave vem antes do registro');
});

/* ---------- service worker ---------- */
const CASCA = daCasca(listar(WEB));
function ligar({ rede = async () => new Response('da rede'), guardado = {} } = {}) {
  const ouvintes = {}, caixas = new Map(), pedidos = [];
  const caixa = (nome) => {
    if (!caixas.has(nome)) caixas.set(nome, new Map());
    const m = caixas.get(nome);
    const chave = (r) => new URL(typeof r === 'string' ? r : r.url, SITE).pathname;
    return { match: async (r) => m.get(chave(r))?.clone(), put: async (r, v) => { m.set(chave(r), v); }, addAll: async (l) => { for (const r of l) m.set(chave(r), new Response(`casca ${chave(r)}`)); } };
  };
  const estado = { pulou: 0, saiu: 0, atualizou: 0 };
  const self = { location: new URL(`${SITE}/sw.js`), addEventListener: (t, f) => { ouvintes[t] = f; }, skipWaiting: () => { estado.pulou++; }, clients: { claim: async () => {} },
    registration: { unregister: async () => { estado.saiu++; }, update: async () => { estado.atualizou++; } } };
  const fonte = ler('sw.js').replace(/^const VERSAO = .*$/m, "const VERSAO = 'v2';").replace(/^const CASCA = .*$/m, `const CASCA = ${JSON.stringify(CASCA)};`);
  vm.runInNewContext(fonte, { self, URL, Response, setTimeout, clearTimeout, Set, Promise,
    Request: class { constructor(u, o) { this.url = new URL(u, SITE).href; Object.assign(this, o); } },
    caches: { open: async (n) => caixa(n), keys: async () => [...caixas.keys()], delete: async (n) => caixas.delete(n) },
    fetch: async (r, o) => { const u = typeof r === 'string' ? r : r.url; pedidos.push(u); return rede(u, o); } });
  for (const [nome, itens] of Object.entries(guardado)) for (const [k, v] of Object.entries(itens)) caixa(nome).put(k, new Response(v));
  const esperar = async (tipo, dados = {}) => { const fila = []; ouvintes[tipo]({ waitUntil: (p) => fila.push(p), ...dados }); await Promise.all(fila); };
  // devolve null quando o service worker deixa o navegador seguir sozinho
  const pedir = async (url, { method = 'GET', mode = 'cors' } = {}) => {
    let resposta = null; const fila = [];
    ouvintes.fetch({ request: { url: new URL(url, SITE).href, method, mode }, waitUntil: (p) => fila.push(p), respondWith: (p) => { resposta = p; } });
    const r = resposta && await resposta;
    await Promise.all(fila);
    return r && { texto: await r.text(), tipo: r.type };
  };
  return { esperar, pedir, caixas, estado, pedidos };
}

test('service worker: banco, CEP, envio, versão, convite e modo exemplo passam direto', async () => {
  const sw = ligar();
  await sw.esperar('install');
  const antes = sw.pedidos.length;
  for (const [u, o] of [
    [`${SUPABASE_URL}/rest/v1/rpc/inicio`, { method: 'POST' }], [`${SUPABASE_URL}/rest/v1/rpc/listas_cadastro`, {}], ['https://viacep.com.br/ws/13010111/json/', {}],
    ['/css/base.css', { method: 'POST' }], ['/app/app.html', { method: 'POST', mode: 'navigate' }], ['/app/versao.json', {}], ['/sw.js', {}], ['/manifest.webmanifest', {}],
    ['/paula-souza', { mode: 'navigate' }], ['/convite.html?c=paula-souza', { mode: 'navigate' }], ['/', { mode: 'navigate' }], ['/js/convite.js', {}],
    ['/js/exemplo/servidor.js', {}], ['/exemplo/base.json', {}], ['/dados/geo/../../rest/v1/x', {}], ['/imagens/icone-512.png', {}],
  ]) assert.equal(await sw.pedir(u, o), null, u);
  assert.equal(sw.pedidos.length, antes, 'o service worker não chamou a rede por eles');
  assert.deepEqual([...sw.caixas.keys()], ['multiplica-casca-v2']);
});

test('service worker: arquivo da casca sai do cache da versão, sem rede', async () => {
  const sw = ligar({ rede: async () => { throw new TypeError('sem rede'); } });
  await sw.esperar('install');
  assert.equal((await sw.pedir('/js/app.js')).texto, 'casca /js/app.js');
  assert.equal((await sw.pedir('/fontes/Geist-Variable.woff2')).texto, 'casca /fontes/Geist-Variable.woff2');
});

test('service worker: página com rede vem da rede; sem rede vira a tela Sem conexão, nunca a casca', async () => {
  const com = ligar();
  await com.esperar('install');
  assert.equal((await com.pedir('/app/app.html', { mode: 'navigate' })).texto, 'da rede');
  const sem = ligar({ rede: async () => { throw new TypeError('sem rede'); } });
  await sem.esperar('install');
  for (const u of ['/app/app.html', '/app/entrar.html', '/app/outra']) assert.equal((await sem.pedir(u, { mode: 'navigate' })).texto, 'casca /app/sem-conexao.html', u);
});

test('service worker: rede lenta abre a casca guardada depois do limite', { timeout: 9000 }, async () => {
  const sw = ligar({ rede: (u) => (u.endsWith('versao.json') ? Promise.reject(new TypeError()) : new Promise((ok) => { setTimeout(() => ok(new Response('tarde')), 5500); })) });
  await sw.esperar('install');
  const inicio = Date.now();
  assert.equal((await sw.pedir('/app/app.html', { mode: 'navigate' })).texto, 'casca /app/app.html');
  assert.ok(Date.now() - inicio >= 3900 && Date.now() - inicio < 5200);
});

test('service worker: a malha entra no cache só depois de usada', async () => {
  let vez = 0;
  const sw = ligar({ rede: async () => new Response(`malha ${++vez}`) });
  await sw.esperar('install');
  assert.ok(!sw.caixas.has('multiplica-malha'));
  assert.equal((await sw.pedir('/dados/geo/SP.json')).texto, 'malha 1');
  assert.equal((await sw.pedir('/dados/geo/SP.json')).texto, 'malha 1', 'responde a guardada');
  assert.equal((await sw.pedir('/dados/geo/SP.json')).texto, 'malha 2', 'e a rede trocou a guardada para a próxima vez');
  assert.deepEqual([...sw.caixas.get('multiplica-malha').keys()], ['/dados/geo/SP.json']);
});

test('service worker: a ativação apaga a versão antiga e não toca no cache de outro dono', async () => {
  const sw = ligar({ guardado: { 'multiplica-casca-v1': { '/js/app.js': 'velho' }, 'multiplica-malha': { '/dados/geo/SP.json': 'm' }, outro: { '/x': 'x' } } });
  await sw.esperar('install');
  assert.equal(sw.estado.pulou, 0, 'espera a pessoa');
  await sw.esperar('activate');
  assert.deepEqual([...sw.caixas.keys()].sort(), ['multiplica-casca-v2', 'multiplica-malha', 'outro']);
  await sw.esperar('message', { data: 'outra coisa' });
  assert.equal(sw.estado.pulou, 0);
  await sw.esperar('message', { data: 'atualizar' });
  assert.equal(sw.estado.pulou, 1);
});

test('service worker: versao.json com versão nova pede a troca; com "desligado" apaga tudo e desregistra', async () => {
  const com = (v) => ligar({ rede: async (u) => (u.endsWith('versao.json') ? Response.json(v) : new Response('da rede')) });
  const igual = com({ versao: 'v2', service_worker: 'ligado' });
  await igual.esperar('install'); await igual.pedir('/app/app.html', { mode: 'navigate' });
  assert.deepEqual(igual.estado, { pulou: 0, saiu: 0, atualizou: 0 });
  const nova = com({ versao: 'v3', service_worker: 'ligado' });
  await nova.esperar('install'); await nova.pedir('/app/app.html', { mode: 'navigate' });
  assert.deepEqual(nova.estado, { pulou: 0, saiu: 0, atualizou: 1 });
  const fora = com({ versao: 'v2', service_worker: 'desligado' });
  await fora.esperar('install'); await fora.pedir('/app/app.html', { mode: 'navigate' });
  assert.equal(fora.estado.saiu, 1);
  assert.deepEqual([...fora.caixas.keys()], []);
});

test('casca: tem tudo o que o app importa e nada de convite, exemplo, imagem ou dado', () => {
  for (const f of ['/app/app.html', '/app/entrar.html', '/app/sem-conexao.html', '/js/app.js', '/js/entrar.js', '/js/telas/mapa.js', '/vendor/qrcode.mjs', '/css/aplicativo.css', '/fontes/Geist-Variable.woff2']) assert.ok(CASCA.includes(f), f);
  assert.ok(!CASCA.some((f) => /exemplo|\/convite\.(js|html)|^\/(imagens|dados)|versao|sw\.js|\.(txt|md)$/.test(f)), CASCA.join(' '));
  for (const f of CASCA) assert.ok(existsSync(join(WEB, f)), f);
});
