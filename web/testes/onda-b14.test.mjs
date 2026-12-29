// web/testes/onda-b14.test.mjs
// Onda B14, sem navegador: a regra do material (vidro num lugar só) e a regra do espaço (a letra num lugar só).
// O que a tela mostra em cada largura fica em larguras.py; os efeitos, em navegador.py (teste_efeitos).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../', import.meta.url));
const ler = (f) => readFileSync(join(WEB, f), 'utf8').replaceAll('\r\n', '\n');
const semNota = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const FOLHAS = readdirSync(join(WEB, 'css')).filter((f) => f.endsWith('.css')).map((f) => `css/${f}`);
const BLOCO = /\/\* material:inicio[\s\S]*?material:fim \*\//;
const base = ler('css/base.css');
const material = semNota(base.match(BLOCO)?.[0] || '');
const DO_MATERIAL = /backdrop-filter|filter:\s*blur|var\(--(vidro|vidro-2|vidro-forte|brilho|aresta|aro|espessura|contato|ambiente|polido|reflexo|desfoque|relevo|alto-\d)\b/;

function arquivos(pasta, fim) {
  return readdirSync(join(WEB, pasta), { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && fim.test(e.name))
    .map((e) => join(e.parentPath ?? e.path, e.name).slice(WEB.length).replaceAll('\\', '/'));
}

test('material: o vidro só existe no bloco de css/base.css', () => {
  assert.ok(material.length > 500, 'o bloco material:inicio ... material:fim sumiu');
  for (const f of FOLHAS.filter((x) => x !== 'css/tokens.css')) {
    const fora = semNota(f === 'css/base.css' ? base.replace(BLOCO, '') : ler(f)).split('\n').filter((l) => DO_MATERIAL.test(l));
    assert.deepEqual(fora, [], `${f} define vidro fora do bloco material`);
  }
  for (const f of [...arquivos('js', /\.js$/), ...arquivos('app', /\.html$/)]) assert.doesNotMatch(semNota(ler(f)), /backdrop-?filter\s*[:=]|blur\(/i, f);
});

test('material: 3 alturas, e o desfoque só atrás da janela', () => {
  assert.deepEqual([...new Set(material.match(/--alto-\d(?=:)/g))].sort(), ['--alto-1', '--alto-2', '--alto-3']);
  const comDesfoque = [...material.matchAll(/([^{}]+)\{[^{}]*?backdrop-filter:[^{}]*\}/g)].map((m) => m[1].trim());
  assert.ok(comDesfoque.length >= 1 && comDesfoque.every((s) => /^dialog\.janela::backdrop$/.test(s)), comDesfoque.join(' | '));
});

test('espaço: o tamanho da letra é decidido em 1 linha, e a medida segue a letra', () => {
  const linhas = FOLHAS.flatMap((f) => semNota(ler(f)).split('\n').filter((l) => /^\s*(html|:root)?[^}]*--letra\s*:/.test(l)));
  assert.equal(linhas.length, 1, linhas.join('\n'));
  // medida fixa só até 5 px (traço e ajuste fino). Ponto de quebra de @media não aceita variável
  for (const f of FOLHAS.filter((x) => x !== 'css/tokens.css')) {
    const fixas = semNota(ler(f)).split('\n').filter((l) => [...l.replace(/@(media|container)[^{]*/g, '').matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g)].some((m) => Number(m[1]) > 5));
    assert.deepEqual(fixas, [], `${f} tem medida fixa em px`);
  }
});

test('tempo: todo efeito dura de 120 a 320 ms; só o fundo é lento, com volta de 40 s ou mais', () => {
  const tempos = Object.fromEntries([...ler('css/tokens.css').matchAll(/--t-(rapido|troca|entrada|contagem|barra|pulso|luz):\s*(\d+)ms/g)].map((m) => [m[1], Number(m[2])]));
  assert.equal(Object.keys(tempos).length, 7);
  for (const [nome, ms] of Object.entries(tempos)) assert.ok(nome === 'luz' ? ms >= 40000 : ms >= 120 && ms <= 320, `--t-${nome}: ${ms} ms`);
});

test('nada rola de lado: nenhuma folha cria faixa que desliza', () => {
  for (const f of FOLHAS) assert.doesNotMatch(semNota(ler(f)), /overflow-x:\s*(auto|scroll)|scroll-snap/, f);
});
