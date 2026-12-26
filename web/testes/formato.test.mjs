/* web/testes/formato.test.mjs
   As funções únicas de formato e a regra que as mantém únicas: nenhuma outra parte da web formata por conta própria.
   Uso: node --test web/testes/ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as F from '../js/formato.js';
import { celula } from '../js/csv.js';
import { paraBusca } from '../js/regras.js';

const JS = fileURLToPath(new URL('../js/', import.meta.url));
const arquivos = readdirSync(JS, { recursive: true, withFileTypes: true }).filter((x) => x.isFile() && x.name.endsWith('.js'))
  .map((x) => relative(JS, join(x.parentPath, x.name)).replaceAll('\\', '/'));

test('número, data e moeda só são formatados em formato.js', () => {
  // js/exemplo faz o papel do banco, que manda alguns textos prontos
  const proibido = /toLocale\w*String|\.toFixed\(|\.toPrecision\(|\bIntl\.|\.localeCompare\(|normalize\(\s*'NFD'/;
  // semAcento, base de paraBusca, mora em regras.js, que o convite também usa
  const permitido = { 'regras.js': /^export const semAcento = / };
  const fora = [];
  for (const f of arquivos) {
    if (f === 'formato.js' || f.startsWith('exemplo/')) continue;
    readFileSync(`${JS}/${f}`, 'utf8').split('\n').forEach((l, i) => { if (proibido.test(l) && !permitido[f]?.test(l)) fora.push(`${f}:${i + 1}: ${l.trim().slice(0, 120)}`); });
  }
  assert.ok(arquivos.length > 50);
  assert.deepEqual(fora, []);
});

test('número, decimal, taxa e contagem', () => {
  assert.equal(F.fNum(1234567), '1.234.567');
  assert.equal(F.plural(1, 'pessoa', 'pessoas'), '1 pessoa');
  assert.equal(F.plural(1200, 'pessoa', 'pessoas'), '1.200 pessoas');
  assert.equal(F.fDecimal(12.25), '12,25');
  assert.equal(F.fDecimal(3), '3');
  assert.equal(F.fIndice(0.5), '0,50');
  assert.equal(F.fTaxa(0.0174), '0,017');
  assert.equal(F.fTaxa(12.34), '12,3');
  assert.equal(F.fTaxa(0), '0,0');
});

test('percentual não chega a 100,0% sem o todo nem a 0,0% com alguém', () => {
  for (const [v, texto] of [[0, '0,0%'], [0.01, 'menos de 0,1%'], [0.05, '0,1%'], [66.66, '66,7%'], [99.94, '99,9%'], [99.96, '99,9%'], [100, '100,0%'], [100.0000000001, '100,0%'], [112.5, '112,5%']]) assert.equal(F.fPercentual(v), texto, String(v));
});

test('a data do instante é a do dia em Brasília, igual na tela e na planilha', () => {
  const noite = '2026-12-24T01:30:00+00:00'; // 23/12 às 22h30 em Brasília
  assert.equal(F.fData(noite), '23/12/2026');
  assert.equal(celula(noite, 'data'), '23/12/2026');
  assert.equal(F.fDataHora(noite), '23/12, 22:30');
  assert.equal(F.fDataHoraFrase(noite), '23/12 às 22:30');
  assert.equal(F.fDataHoraPlanilha(noite), '23/12/2026 22:30');
  assert.equal(F.diaDe(noite), '2026-12-23');
  assert.equal(F.fData('2026-12-24'), '24/12/2026');
  assert.equal(F.fDia('2026-12-24'), '24/12');
  assert.equal(F.fData(null), '');
  assert.match(F.hoje(), /^\d{4}-\d{2}-\d{2}$/);
});

test('reais na tela, na planilha e no campo', () => {
  assert.equal(F.fReais(1250.5), 'R$\u00a01.250,50'); // o valor nunca quebra entre R$ e o número
  assert.equal(F.fReais(null), 'R$\u00a00,00');
  assert.equal(celula(1250.5, 'reais'), '1250,50');
  assert.equal(F.centavos(0.1 + 0.2), 0.3);
  for (const d of ['1', '99', '100', '12345678901', '000150050']) assert.equal(F.mascaraReais(d), F.fReais(F.normReais(d, { zero: true }).valor).slice(3), d);
});

test('leitura do número digitado', () => {
  assert.equal(F.lerDecimal('0,5'), 0.5);
  assert.equal(F.lerDecimal('1.000'), 1000);
  assert.equal(F.lerDecimal(''), null);
  assert.ok(Number.isNaN(F.lerDecimal('abc')));
});

test('ordem e busca ignoram acento', () => {
  assert.deepEqual(['Zeca', 'Ângela', 'Bia', null].sort(F.compararNomes), [null, 'Ângela', 'Bia', 'Zeca']);
  assert.equal(paraBusca('São João'), 'sao joao');
  assert.equal(paraBusca(null), '');
  assert.equal(F.fLista(['Equipe', 'Gastos', 'Perfis']), 'Equipe, Gastos e Perfis');
});
