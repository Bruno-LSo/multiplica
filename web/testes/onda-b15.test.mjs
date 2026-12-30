// web/testes/onda-b15.test.mjs
// Onda B15, sem navegador: a janela de filtros do celular, o relógio único dos números e o crescimento da tela larga.
// O que a tela mostra fica em navegador.py (teste_janela_de_filtros, teste_tela_larga) e em larguras.py (VAZIO).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ler = (f) => readFileSync(fileURLToPath(new URL(`../${f}`, import.meta.url)), 'utf8').replaceAll('\r\n', '\n');

test('filtros: a faixa decide sozinha, em 1 lugar, com 4 controles ou mais e abaixo de 600 px', () => {
  const t = ler('js/componentes/faixa-filtros.js');
  assert.match(t, /const MUITOS = 4;/);
  assert.match(t, /matchMedia\('\(max-width: 599\.98px\)'\)/);
  for (const f of ['js/telas/rede.js', 'js/componentes/cabecalho.js']) assert.match(ler(f), /FaixaFiltros\(\{ (\.\.\.\(recolher \? \{ minimo: 1 \} : \{\}\), )?aoAbrir:/, f);
});

test('abertura: os números e o anel andam no mesmo relógio, em passos de 40 ms ou mais', () => {
  const t = ler('js/efeitos.js');
  assert.ok(Number(t.match(/t - batida < (\d+)/)?.[1]) >= 40);
  assert.equal((t.match(/requestAnimationFrame\(bater\)/g) || []).length, 2);
  assert.doesNotMatch(t, /animar\(arco/, 'o anel voltou a ter animação própria');
});

test('tela larga: só carrega em 1366 px ou mais e aumenta no máximo 1,6 vez', () => {
  assert.doesNotMatch(ler('js/app.js'), /^import .*encher/m);
  const t = ler('js/componentes/encher.js');
  const passos = Number(t.match(/PASSOS = (\d+)/)[1]), passo = Number(t.match(/1 \+ n \* (0\.\d+)/)[1]);
  assert.ok(1 + passos * passo <= 1.6 + 1e-9);
  for (const f of ['css/app.css', 'css/telas.css']) for (const parte of ler(f).split('@media').filter((x) => /zoom:/.test(x))) assert.match(parte, f === 'css/app.css' ? /^ \(min-width: 1366px\)/ : /^ \(min-width: 1(366|700|920)px\)/, f);
});
