// web/testes/onda-b16.test.mjs
// Onda B16, sem navegador: a candidatura criada no exemplo, as entradas do link da campanha, a célula de data e os passos do convite.
// O que a tela mostra fica em navegador.py (teste_gastos_equipe_celular, teste_entrada_baixa, teste_tabela_de_datas, teste_hoje_inteira, teste_exemplo_b16).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ler = (f) => readFileSync(fileURLToPath(new URL(`../${f}`, import.meta.url)), 'utf8').replaceAll('\r\n', '\n');

test('exemplo: o link da campanha tem entrada nos últimos 30 dias, e a soma dos dias é o total', () => {
  const b = JSON.parse(ler('exemplo/base.json')), de = '2026-11-07';
  for (const slug of ['renata-lobo', 'caio-prado']) {
    const dele = b.pessoas.filter((p) => p.link_slug === slug && !p.removido_em), dias = b.link_dia.filter((d) => d.slug === slug);
    assert.ok(dele.filter((p) => p.entrada_em.slice(0, 10) >= de).length > 0, slug);
    assert.equal(dias.reduce((s, d) => s + d.cadastros, 0), dele.length, slug);
    assert.ok(dias.every((d) => d.visitas >= d.cadastros), slug);
  }
});

test('tabela: toda coluna de data marca a célula, e a célula de data não quebra', () => {
  for (const f of ['js/telas/lista-pessoas.js', 'js/telas/historico.js']) assert.match(ler(f), /campo: '(entrada_em|quando)', nome: '\w+', data: true/, f);
  for (const [f, rotulo] of [['js/telas/convites.js', 'Dia'], ['js/total/gastos.js', 'Data']]) assert.ok(ler(f).includes(`<td class="data" data-rotulo="${rotulo}">`), f);
  assert.match(ler('css/app.css'), /\.tabela td\.data \{ white-space: nowrap; \}/);
});

test('convite: os passos só são baixados em tela baixa, e a falha volta ao cadastro inteiro', () => {
  const t = ler('js/convite.js');
  assert.doesNotMatch(t, /^import .*passos/m);
  assert.match(t, /if \(baixa\.matches\) Passos \|\|= \(await import\('\.\/componentes\/passos\.js'\)\.catch/);
});

test('filtros: Gastos e Equipe recolhem todo filtro no celular', () => {
  for (const f of ['js/total/gastos.js', 'js/telas/equipe.js']) assert.match(ler(f), /recolher: true/, f);
});
