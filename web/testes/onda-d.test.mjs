// web/testes/onda-d.test.mjs
// Regras das telas da onda D sem navegador: listas de referência iguais às cargas do banco, planilha CSV,
// frase do histórico, máscara de reais e escolha do acesso. Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARGOS, PARTIDOS, buscarPartido } from '../js/referencias.js';
import { TIPOS_GASTO, FORMAS_PAGAMENTO, ligar } from '../js/total/partes.js';
import { celula, cabecalhoCsv, linhasCsv } from '../js/csv.js';
import { mascaraReais, normReais, mascaraInteiro, lerInteiro } from '../js/formato.js';
import { fReais } from '../js/formato.js';

ligar();
const carga = (arquivo) => readFileSync(new URL(`../../banco/cargas/${arquivo}`, import.meta.url), 'utf8');
// linhas de um insert: ('a', 'b', 'c'), uma por linha, até o ponto e vírgula
function valoresDe(sql, tabela) {
  const ini = sql.indexOf(`insert into multiplica.${tabela} `);
  assert.ok(ini >= 0, `carga sem a tabela ${tabela}`);
  const bloco = sql.slice(ini, sql.indexOf(';', ini));
  return [...bloco.matchAll(/^\s*\((.*)\),?\s*$/gm)].map((m) => [...m[1].matchAll(/'((?:[^']|'')*)'|(\d+)/g)].map((v) => (v[1] ?? v[2]).replace(/''/g, "'")));
}

test('referências: cargos iguais à carga do banco, na ordem', () => {
  const banco = valoresDe(carga('0200_referencia.sql'), 'cargo').map(([chave, nome, abrangencia]) => [chave, nome, abrangencia]);
  assert.deepEqual(CARGOS, banco);
});

test('referências: tipos de gasto iguais à carga do banco, na ordem', () => {
  const banco = valoresDe(carga('0200_referencia.sql'), 'tipo_gasto').map(([chave, nome]) => [chave, nome]);
  assert.deepEqual(TIPOS_GASTO, banco);
});

test('referências: partidos com candidatura em 2026 iguais à carga do TSE', () => {
  const banco = valoresDe(carga('0300_partido.sql'), 'partido');
  assert.equal(PARTIDOS.length, banco.length);
  assert.deepEqual(PARTIDOS.map(([s, n, num]) => [s, n, String(num)]), banco);
});

test('referências: formas de pagamento iguais à regra do banco', () => {
  const sql = readFileSync(new URL('../../banco/migracoes/202612061306_operacao.sql', import.meta.url), 'utf8');
  const regra = sql.match(/forma in \(([^)]*)\)/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual(FORMAS_PAGAMENTO.map(([k]) => k), regra);
});

test('csv: BOM, ponto e vírgula, CRLF e só as colunas pedidas', () => {
  const colunas = [{ campo: 'nome', nome: 'Nome' }, { campo: 'cel', nome: 'Celular', tipo: 'id' }];
  const t = cabecalhoCsv(colunas) + linhasCsv(colunas, [{ nome: 'Ana', cel: '11987654321', senha: 'x' }]);
  assert.ok(t.startsWith('﻿'));
  assert.equal(t.slice(1), 'Nome;Celular\r\nAna;="11987654321"\r\n');
  assert.ok(!t.includes('senha') && !t.includes(';x'));
});

test('csv: identificador como texto mantém o zero à esquerda', () => {
  assert.equal(celula('01310100', 'id'), '="01310100"');
  assert.equal(celula('3509502', 'id'), '="3509502"');
});

test('csv: reais e números com vírgula, data no padrão brasileiro, sim e não', () => {
  assert.equal(celula(1250.5, 'reais'), '1250,50');
  assert.equal(celula(2.5, 'numero'), '2,5');
  assert.equal(celula('2026-12-06T10:00:00-03:00', 'data'), '06/12/2026');
  assert.equal(celula(true), 'Sim');
  assert.equal(celula(null), '');
});

test('csv: texto que começa com = + - @ não vira fórmula; ; e aspas ficam entre aspas', () => {
  assert.equal(celula('=1+1'), "'=1+1");
  assert.equal(celula('@soma'), "'@soma");
  assert.equal(celula('a;b'), '"a;b"');
  assert.equal(celula('diz "oi"'), '"diz ""oi"""');
});

test('reais: máscara com centavos, valor gravado em número', () => {
  assert.equal(mascaraReais('150050'), '1.500,50');
  assert.equal(mascaraReais('5'), '0,05');
  assert.equal(mascaraReais(''), '');
  assert.deepEqual(normReais('1.500,50'), { valor: 1500.5, rotulo: 'R$\u00a01.500,50' });
  assert.ok(normReais('0').erro);
  assert.equal(normReais('0', { zero: true }).valor, 0);
  assert.equal(fReais(1500.5).replace(/\s/g, ' '), 'R$ 1.500,50');
});

test('inteiro: ponto de milhar enquanto digita', () => {
  assert.equal(mascaraInteiro('2400000'), '2.400.000');
  assert.equal(lerInteiro('2.400.000'), 2400000);
  assert.equal(lerInteiro(''), null);
});

test('histórico: frase humana com quem e a ação; sem detalhe, só a ação', async () => {
  const { fraseHistorico } = await import('../js/telas/historico.js');
  assert.equal(fraseHistorico({ quem: 'Lia Martins', acao: 'equipe_incluir', alvo_tipo: 'membro', detalhe: { perfil: 'p1', conta_nova: true } }), 'Lia Martins incluiu um acesso na equipe.');
  assert.equal(fraseHistorico({ quem: 'Lia Martins', acao: 'gasto_incluir', alvo_tipo: 'gasto', detalhe: null }), 'Lia Martins incluiu um gasto.');
  assert.match(fraseHistorico({ quem: 'Lia Martins', acao: 'gasto_incluir', alvo_tipo: 'gasto', detalhe: { valor_combinado: 1500.5 } }), /^Lia Martins incluiu um gasto de R\$\s1\.500,50\.$/);
  assert.equal(fraseHistorico({ quem: 'Lia Martins', acao: 'planilha', alvo_id: 'pessoas', detalhe: { linhas: 160 } }), 'Lia Martins baixou a planilha de pessoas, com 160 linhas.');
});

test('histórico: toda ação que o banco grava tem frase própria', async () => {
  const { EXTRAS } = await import('../js/extras.js');
  const ACOES = { ...(await import('../js/telas/historico.js')).ACOES, ...EXTRAS.historico.acoes };
  const { readdirSync } = await import('node:fs');
  const pasta = new URL('../../banco/migracoes/', import.meta.url);
  const acoes = new Set();
  for (const f of readdirSync(pasta).filter((x) => x.endsWith('.sql'))) {
    const sql = readFileSync(new URL(f, pasta), 'utf8');
    for (const m of sql.matchAll(/auditar\([^']*'([a-z_]+)'(\s*\|\|\s*p_acao)?/g)) {
      if (!m[2]) { acoes.add(m[1]); continue; }
      // 'pessoa_' || p_acao: uma ação por caso do pessoa_acao
      const corpo = sql.slice(sql.lastIndexOf('function multiplica.pessoa_acao', m.index), m.index);
      for (const w of corpo.matchAll(/when '([a-z_]+)' then/g)) acoes.add(m[1] + w[1]);
    }
  }
  assert.ok(acoes.size > 10, `poucas ações achadas: ${acoes.size}`);
  const sem = [...acoes].filter((a) => !ACOES[a]);
  assert.deepEqual(sem, []);
});

test('escolha do acesso: só os acessos diretos; a plataforma entra para quem administra', async () => {
  const { acessosDaConta, ACESSO_PLATAFORMA } = await import('../js/componentes/escolha-acesso.js');
  const acessos = [{ acesso: 'm1', tipo: 'organizacao' }, { acesso: 'c1', tipo: 'campanha', via_organizacao: 'o1' }];
  assert.deepEqual(acessosDaConta({ plataforma: false }, acessos).map((a) => a.acesso), ['m1']);
  assert.deepEqual(acessosDaConta({ plataforma: true }, acessos).map((a) => a.acesso), ['m1', ACESSO_PLATAFORMA]);
});

test('busca de partido: a sigla digitada inteira vem antes da sigla que só começa igual', async () => {
  assert.deepEqual((await buscarPartido('psd')).map((x) => x.valor), ['PSD', 'PSDB']);
  assert.equal((await buscarPartido('pt'))[0].valor, 'PT');
  assert.equal((await buscarPartido('social democ'))[0].valor, 'PSDB');
});

test('planilha em páginas: vai até proxima vir nula, mostra o progresso e soma as linhas', async () => {
  const { juntarPaginas } = await import('../js/telas/baixar-lista.js');
  const todas = Array.from({ length: 23410 }, (_, i) => ({ n: i })), pedidas = [], andou = [];
  const pedir = async (depois) => { pedidas.push(depois); const i = Number(depois || 0), linhas = todas.slice(i, i + 10000); return { linhas, ...(depois ? {} : { total: todas.length }), proxima: i + 10000 < todas.length ? String(i + 10000) : null }; };
  const colunas = [{ campo: 'n', nome: 'N' }];
  const r = await juntarPaginas({ pedir, colunas, aoAndar: (...x) => andou.push(x), parar: () => false });
  assert.deepEqual(pedidas, [null, '10000', '20000']);
  assert.deepEqual(andou, [[10000, 23410, false], [20000, 23410, false], [23410, 23410, true]]);
  assert.equal(r.lidas, r.total);
  const linhas = (await new Blob(r.partes).text()).split('\r\n');
  assert.equal(linhas.length, 23410 + 2); // o nome da coluna e o fim da última linha
  assert.equal(linhas[23410], '23409');
  // cancelar para na página seguinte e não entrega nada
  let n = 0;
  assert.equal(await juntarPaginas({ pedir, colunas, aoAndar: () => { n++; }, parar: () => n === 1 }), null);
  assert.equal(n, 1);
  // página que falta aparece na soma: quem chama não grava
  const curta = await juntarPaginas({ pedir: async () => ({ linhas: [{ n: 1 }], total: 2, proxima: null }), colunas, aoAndar() {}, parar: () => false });
  assert.notEqual(curta.lidas, curta.total);
});
