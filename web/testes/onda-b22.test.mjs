// web/testes/onda-b22.test.mjs
// Onda B22, sem navegador: a regra das sobras pelo texto oficial, com os casos montados à mão, e a fase de cada cadeira na tela e na
// planilha. A mesma conta no banco: prova 70. O que a tela mostra fica em navegador.py (teste_sobras).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CASOS, diferencas } from './casos-sobras.mjs';

const loja = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.location = { origin: 'https://multipliqueai.com.br', search: '' };
globalThis.sessionStorage = loja();
globalThis.localStorage = loja();
globalThis.fetch = async (u) => new Response(readFileSync(fileURLToPath(u)));
const { chamar } = await import('../js/exemplo/servidor.js');
const { linhasPorCadeira, linhasCenario } = await import('../js/telas/simular.js');
const { AJUDAS } = await import('../js/telas/ajudas.js');
const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const calcular = (p_dados) => chamar('cenario_calcular', { p_acesso: 'm-total-c1', p_dados }, 'exemplo:total@exemplo.com.br');
const quociente = (parametros) => calcular({ tipo: 'quociente', parametros });

for (const c of CASOS) test(`sobras: ${c.nome}`, async () => assert.deepEqual(diferencas(await quociente(c.par), c), []));

test('sobras: o cenário de exemplo passa pelas 3 fases, e a tela junta as cadeiras do quociente', async () => {
  const r = await calcular({ cenario: 'cn-2' }), linhas = linhasPorCadeira(r, true);
  assert.deepEqual(new Set(r.por_cadeira.map((x) => x.fase)), new Set(['quociente', 'exigencias', 'final']));
  assert.deepEqual(linhas[0], ['1 a 38', 'Partido A', 'Quociente partidário', '-', '96.000 a 24.000']);
  assert.deepEqual(linhas.slice(-3).map((l) => [l[0], l[1], l[2]]), [['92', 'Partido C', 'Sobras, com exigências'], ['93', 'Partido B', 'Sobras, com exigências'], ['94', 'Partido A', 'Sobras, fase final']]);
  assert.equal(linhasPorCadeira(r, false)[0].length, 4);
});

test('sobras: candidato inválido é recusado, e a planilha traz os votos dos candidatos', async () => {
  for (const candidatos of [[60, 41], [-1], [1.5], ['5'], 'x', Array(201).fill(0)]) await assert.rejects(quociente({ vagas: 2, listas: [{ nome: 'A', votos: 100, candidatos }] }), (e) => e.codigo === 'cenario_invalido');
  const l = await linhasCenario([{ nome: 'X', tipo: 'quociente', parametros: { vagas: 1, nossa: 0, listas: [{ nome: 'A', votos: 100, candidatos: [60, 40] }, { nome: 'B', votos: 5 }] } }]);
  assert.deepEqual(l.map((x) => [x.informado, x.onde, x.valor]), [['Vagas em disputa', undefined, 1], ['Votos da sua lista', 'A', 100], ['Votos do candidato', 'A', 60], ['Votos do candidato', 'A', 40], ['Votos da lista', 'B', 5]]);
});

test('sobras: a ajuda cita a fonte, não promete resultado oficial e não traz mais o aviso antigo', () => {
  const t = JSON.stringify([AJUDAS.sobras, AJUDAS.cenarios, AJUDAS.votosCandidatos]);
  for (const x of ['Resolução TSE 23.677/2021, art. 11 e art. 12-A', 'Código Eleitoral, art. 109', 'resultado oficial é o da Justiça Eleitoral', 'simulação']) assert.ok(t.includes(x), x);
  assert.doesNotMatch(t, /não tem os votos de cada candidato|não confere o mínimo/);
});

test('sobras: os percentuais ficam na tabela da regra, fora da conta e da tela', () => {
  const semRegra = ler('js/exemplo/cadeiras.js').replace(/export const REGRAS[\s\S]*?\}\];/, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(semRegra, /0\.[128]\b|\b[128]0\b/);
  assert.doesNotMatch(ler('js/telas/simular.js'), /80%/);
});
