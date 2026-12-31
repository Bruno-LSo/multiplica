// web/testes/onda-b21.test.mjs
// Onda B21, sem navegador: o desenho da Hoje sai de 1 lugar só, e a etiqueta de filtro é medida sem a escala da animação.
// O que a tela mostra fica em navegador.py (teste_hoje_baixa e teste_cenarios_celular).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Hoje: só inicio.js escolhe o desenho, e o CSS dos 3 desenhos não olha a altura da janela', () => {
  assert.equal(ler('js/telas/inicio.js').match(/function desenhoDaHoje\(/g).length, 1);
  const css = ler('css/app.css').replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//g, ''), blocos = css.split(/^(?=@media)/m).filter((b) => b.includes('data-hoje'));
  for (const d of ['quadro', 'faixas', 'partes']) assert.ok(blocos.some((b) => b.includes(`[data-hoje~=${d}]`)), d);
  // as medidas de altura são só as do aperto de "partes": o tamanho da letra e, na janela baixa (onda B22), o lugar do botão da rede
  assert.deepEqual(blocos.map((b) => b.slice(0, b.indexOf('{')).trim()), [...Array(3).fill('@media (min-width: 1366px)'), '@media (min-width: 1366px) and (min-height: 650px)', '@media (min-width: 1366px) and (max-height: 599.98px)']);
});

test('Filtros: a largura da etiqueta é a do desenho parado', () => {
  assert.doesNotMatch(ler('js/componentes/faixa-filtros.js').replace(/\/\/.*$/gm, ''), /getBoundingClientRect/);
});
