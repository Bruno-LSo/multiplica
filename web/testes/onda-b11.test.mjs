// web/testes/onda-b11.test.mjs
// Onda B11, sem navegador: o nome MultipliqueAi mora num lugar só e aparece igual nas páginas, no manifesto e na logo;
// o nome antigo não aparece em nenhum texto da tela; o link de convite sai com o domínio próprio em qualquer endereço.
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.location = { origin: 'https://multiplica.bruno-ls.workers.dev', search: '' };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { NOME_PRODUTO, ENDERECO_PUBLICO, enderecoDoConvite } = await import('../js/config.js');

const WEB = fileURLToPath(new URL('../', import.meta.url));
const ler = (f) => readFileSync(join(WEB, f), 'utf8');
const arquivos = (pasta, fim) => readdirSync(join(WEB, pasta), { recursive: true }).map((f) => join(pasta, String(f)).replaceAll('\\', '/')).filter((f) => fim.test(f));
const PAGINAS = ['app/app.html', 'app/entrar.html', 'app/sem-conexao.html', 'convite.html', '../publicacao/paginas/404.html', '../publicacao/paginas/erro.html'];

// o que é nome interno e fica: schema, cabeçalho, chave guardada no navegador, evento, cache, token de cor e palavra reservada
const INTERNO = [/x-multiplica-(sessao|chave)/g, /multiplica\.(acesso|ligar|origem|modo|sessao|tema|exemplo\.\w+)/g, /multiplica:janela/g, /--(na-)?multiplica(-vivo|-suave)?\b/g, /'multiplica-(malha)?'/g,
  /SCHEMA = 'multiplica'/g, /'multiplica', 'multiplique', 'multipliqueai'/g, /'suporte-multiplica'/g, /'multiplica: sem service worker\.'/g];
const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

test('nome: 0 texto da tela com o nome antigo', () => {
  const achados = [];
  for (const f of [...arquivos('js', /\.js$/), ...arquivos('css', /\.css$/), ...arquivos('exemplo', /\.json$/), ...PAGINAS, 'manifest.webmanifest', 'sw.js']) {
    let t = semComentario(ler(f));
    for (const r of INTERNO) t = t.replace(r, '');
    for (const m of t.matchAll(/.{0,40}multiplica(?!ção|r|do|da).{0,20}/gi)) achados.push(`${f}: ${m[0].trim()}`);
  }
  assert.deepEqual(achados, []);
});

test('nome: as telas leem de config.js; o texto escrito à mão fica só nas páginas e no manifesto', () => {
  assert.equal(NOME_PRODUTO, 'MultipliqueAi');
  const comNome = arquivos('js', /\.js$/).filter((f) => semComentario(ler(f)).includes(NOME_PRODUTO));
  assert.deepEqual(comNome, ['js/config.js']);
  for (const f of arquivos('js', /\.js$/)) if (/\$\{NOME_PRODUTO\}|\(NOME_PRODUTO\)/.test(ler(f))) assert.match(ler(f), /import \{[^}]*\bNOME_PRODUTO\b[^}]*\} from '[./]+config\.js'/, `${f}: usa o nome sem importar`);
});

test('nome: título, marca e nome do iPhone iguais ao de config.js em cada página', () => {
  for (const f of PAGINAS) {
    const t = ler(f);
    assert.match(t.match(/<title>(.*?)<\/title>/)[1], new RegExp(`(^|\\| )${NOME_PRODUTO}$`), f);
    for (const [, n] of t.matchAll(/<\/svg><span>([^<]+)<\/span>/g)) assert.equal(n, NOME_PRODUTO, f);
    for (const [, n] of t.matchAll(/apple-mobile-web-app-title" content="([^"]+)"/g)) assert.equal(n, NOME_PRODUTO, f);
  }
});

test('nome: nenhuma grafia diferente', () => {
  for (const f of [...arquivos('js', /\.js$/), ...PAGINAS, 'manifest.webmanifest']) {
    for (const [m] of semComentario(ler(f)).matchAll(/multipli(que|ca)\s?a[ií]/gi)) assert.ok([NOME_PRODUTO, 'multipliqueai'].includes(m), `${f}: ${m}`);
  }
});

test('logo: 4 arquivos, com o nome certo, sem fonte, sem variável e com as cores do tema', () => {
  const tokens = ler('css/tokens.css').split(':root[data-tema="escuro"]');
  const cor = (nome, tema) => (tema === 'escuro' && tokens[1].match(new RegExp(`--${nome}: (#[0-9a-f]{6})`))?.[1]) || tokens[0].match(new RegExp(`--${nome}: (#[0-9a-f]{6})`))[1];
  assert.match(ler('ferramentas/icones/nome.svg'), new RegExp(`<title>${NOME_PRODUTO}</title>`));
  for (const tema of ['claro', 'escuro']) for (const forma of ['logo', 'logo-empilhada']) {
    const t = ler(`imagens/${forma}-${tema}.svg`);
    assert.match(t, new RegExp(`<title>${NOME_PRODUTO}</title>`));
    assert.doesNotMatch(t, /<text|var\(|font|href|Gradient/);
    for (const c of ['tinta', 'logo-vidro', 'logo-a', 'logo-a2', 'logo-b', 'logo-b2']) assert.ok(t.includes(`"${cor(c, tema)}"`), `${forma}-${tema}: ${c}`);
  }
});

test('link de convite: domínio próprio, também para quem está no endereço antigo', () => {
  assert.equal(enderecoDoConvite('paula-souza'), 'https://multipliqueai.com.br/paula-souza');
  assert.ok(!ENDERECO_PUBLICO.endsWith('/'));
});
