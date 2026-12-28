// web/testes/onda-b10.test.mjs
// Onda B10, sem navegador: o link pronto de Criar Frente, Criar Partido e Nova candidatura (FinalDoLink) segue o nome,
// segue a edição e abre o campo no erro; "link" e "final do link" são os únicos termos do link de convite nas telas.
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

globalThis.location = { origin: 'https://multiplica.bruno-ls.workers.dev', search: '' };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
// o mínimo de página para o componente: cada parte é achada pelo seletor e guarda o que a tela mudou
const parte = () => Object.assign(new EventTarget(), { value: '', innerHTML: '', hidden: false, atributos: {}, focos: 0,
  setAttribute(k, v) { this.atributos[k] = v; }, removeAttribute(k) { delete this.atributos[k]; }, focus() { this.focos += 1; } });
globalThis.document = { createElement: () => ({ set innerHTML(t) {
  const partes = new Map();
  this.content = { firstElementChild: { texto: t, querySelector: (s) => { if (!partes.has(s)) partes.set(s, Object.assign(parte(), { hidden: s === '[data-editar-link]' })); return partes.get(s); } } };
} }) };
const { FinalDoLink } = await import('../js/campos/final-do-link.js');

const WEB = new URL('../', import.meta.url);
const digitar = (campo, v) => { campo.value = v; campo.dispatchEvent(new Event('input')); };
function montar() {
  const nome = parte(), link = FinalDoLink({ id: 'x-slug', titulo: 'Link para ligar candidaturas a esta Frente' });
  link.seguir(nome);
  const $ = (s) => link.el.querySelector(s);
  return { nome, link, input: $('input'), botao: $('[data-mudar-link]'), editor: $('[data-editar-link]'), visto: () => $('.link-endereco').innerHTML.replace(/<[^>]+>/g, '') };
}

test('link pronto: segue o nome, com o campo fechado', () => {
  const t = montar();
  digitar(t.nome, 'Frente das Águas');
  assert.equal(t.visto(), 'multipliqueai.com.br/frente-das-aguas');
  digitar(t.nome, 'Frente do Norte');
  assert.equal(t.visto(), 'multipliqueai.com.br/frente-do-norte');
  assert.equal(t.editor.hidden, true);
  assert.deepEqual(t.link.ler(), { valor: 'frente-do-norte', rotulo: 'frente-do-norte' });
});

test('link pronto: Mudar o final do link abre o campo, o link segue a edição, e o nome não apaga o que a pessoa escreveu', () => {
  const t = montar();
  digitar(t.nome, 'Frente do Norte');
  t.botao.dispatchEvent(new Event('click'));
  assert.deepEqual([t.editor.hidden, t.botao.hidden, t.input.focos], [false, true, 1]);
  digitar(t.input, 'Norte-2026');
  assert.equal(t.visto(), 'multipliqueai.com.br/norte-2026');
  digitar(t.nome, 'Outro nome');
  assert.equal(t.visto(), 'multipliqueai.com.br/norte-2026');
  assert.equal(t.link.ler().valor, 'norte-2026');
});

test('link pronto: no erro, o campo abre com o foco e a marca de erro, que sai na edição', () => {
  const t = montar();
  digitar(t.nome, 'Campanha');
  assert.match(t.link.ler().erro, /reservado/);
  t.link.abrir();
  assert.deepEqual([t.editor.hidden, t.input.focos, t.input.atributos['aria-invalid']], [false, 1, 'true']);
  digitar(t.input, 'campanha-nova');
  assert.equal(t.input.atributos['aria-invalid'], undefined);
  assert.equal(t.link.ler().erro, undefined);
});

test('link pronto: as 2 janelas usam o componente e mandam o erro do banco para o campo', () => {
  for (const tela of ['plataforma', 'organizacao']) {
    const codigo = readFileSync(new URL(`js/telas/${tela}.js`, WEB), 'utf8');
    assert.match(codigo, /FinalDoLink\(\{/, tela);
    assert.match(codigo, /\/\^slug_\/\.test\(ex\.codigo\)\) link\.abrir\(\)/, tela);
  }
});

test('termo único: nenhuma tela diz "endereço do convite"', () => {
  const arquivos = readdirSync(WEB, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => /\.(js|html)$/.test(f) && !f.startsWith('testes/'));
  assert.ok(arquivos.length > 50);
  const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const f of arquivos) assert.doesNotMatch(semComentario(readFileSync(new URL(f, WEB), 'utf8')), /endereço (do convite|final|livre)/i, f);
});
