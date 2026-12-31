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

test('banco com 85 migrações: a tela mostra as cadeiras sem a fase, e o cartão dos e-mails não aparece', () => {
  assert.match(ler('js/telas/simular.js'), /if \(!r\.por_cadeira\) return \[cadeiras\]/);
  assert.match(ler('js/telas/gestao.js'), /e\.codigo === 'funcao_ausente'\) return null/);
});

const plataforma = (p_filtro, p_pagina) => chamar('plataforma_emails', { p_filtro, p_pagina }, 'exemplo:plataforma@exemplo.com.br');

test('e-mails enviados: 50 por página, filtro por tipo e situação, endereço mascarado, sem corpo nem código', async () => {
  const [a, b] = [await plataforma({}, 1), await plataforma({}, 2)], todas = [...a.linhas, ...b.linhas];
  assert.deepEqual([a.total, a.paginas, a.linhas.length, b.linhas.length], [64, 2, 50, 14]);
  assert.deepEqual([...new Set(todas.flatMap(Object.keys))].sort(), ['id', 'motivo', 'para', 'quando', 'situacao', 'tipo']);
  assert.ok(todas.every((x) => /^.\*\*\*@exemplo\.com\.br$/.test(x.para)));
  assert.deepEqual(todas.map((x) => x.quando), todas.map((x) => x.quando).sort().reverse());
  for (const campo of ['tipo', 'situacao']) {
    let soma = 0;
    for (const v of new Set(todas.map((x) => x[campo]))) {
      const r = await plataforma({ [campo]: v }, 1);
      assert.ok(r.linhas.every((x) => x[campo] === v));
      soma += r.total;
    }
    assert.equal(soma, 64);
  }
  await assert.rejects(plataforma({ corpo: 'x' }, 1), (e) => e.codigo === 'filtro_invalido');
});

test('e-mails enviados: só o dono da plataforma lê, e a tela tem o nome de todo tipo e de toda situação que o banco grava', async () => {
  await assert.rejects(chamar('plataforma_emails', { p_filtro: {}, p_pagina: 1 }, 'exemplo:total@exemplo.com.br'), (e) => e.codigo === 'sem_permissao');
  const { TIPOS_EMAIL, SITUACOES_EMAIL } = await import('../js/telas/emails-enviados.js');
  const lista = (arquivo, campo) => ler(`../banco/migracoes/${arquivo}`).match(new RegExp(`${campo} in \\(([^)]*)\\)`))[1].match(/\w+/g).sort();
  assert.deepEqual(TIPOS_EMAIL.map(([k]) => k).sort(), lista('202701050920_aviso_de_acesso_novo.sql', 'tipo'));
  assert.deepEqual(SITUACOES_EMAIL.map(([k]) => k).sort(), lista('202701020910_email_envio.sql', 'situacao'));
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
