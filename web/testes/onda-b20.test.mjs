// web/testes/onda-b20.test.mjs
// Onda B20, sem navegador: a mesma faixa de ano na criação e em Mudar dados, em 1 lugar só, e os totais de Gastos tirados das
// linhas que a lista mostra. O que a tela mostra fica em navegador.py (teste_totais_de_gastos, teste_cenarios_celular,
// teste_faixa_com_nome_longo e teste_hoje_baixa).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const loja = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.location = { origin: 'https://multipliqueai.com.br', search: '' };
globalThis.sessionStorage = loja();
globalThis.localStorage = loja();
globalThis.fetch = async (u) => new Response(readFileSync(fileURLToPath(u)));
const { chamar } = await import('../js/exemplo/servidor.js');
const { eleicaoFaixa } = await import('../js/exemplo/eleicao.js');
const { fonteLocal } = await import('../js/componentes/lista.js');
const ler = (p) => readFileSync(new URL(`../js/${p}`, import.meta.url), 'utf8');

const entrar = async (email) => { const { token } = await chamar('entrar', { p_email: email, p_senha: 'exemplo-2026' }); const [a] = await chamar('meus_acessos', {}, token); return { token, id: a.acesso || a.id || a.membro_id }; };
const erroDe = async (p) => { try { await p; return null; } catch (e) { return [e.codigo, e.message]; } };
const partido = await entrar('partido@exemplo.com.br');
const { eleicao_faixa: faixa, eleicoes } = await chamar('listas_cadastro', {});
let n = 0;
const criar = (d) => chamar('organizacao_candidatura_criar', { p_acesso: partido.id, p_dados: { nome: 'Pessoa de Prova', nome_urna: 'Prova', cargo: 'governador', ufs: ['SP'], slug: `faixa-${++n}`, ...d }, p_admin_nome: 'Bia Prova', p_admin_email: `faixa${n}@exemplo.com.br` }, partido.token);

test('a tela recebe a faixa, do ano de hoje a 8 anos à frente, e todo ano sugerido cabe nela', () => {
  assert.equal(faixa.ate - faixa.de, 8);
  assert.deepEqual(eleicaoFaixa('2026-12-31'), { de: 2026, ate: 2034 });
  assert.deepEqual(eleicaoFaixa('2027-01-01'), { de: 2027, ate: 2035 });
  for (const a of Object.values(eleicoes)) assert.ok(a >= faixa.de && a <= faixa.ate, String(a));
});

test('a criação e Mudar dados recusam o mesmo ano, com a mesma resposta', async () => {
  const { candidaturas } = await chamar('organizacao_resumo', { p_acesso: partido.id }, partido.token);
  const mudar = (d) => chamar('organizacao_candidatura_ajustar', { p_acesso: partido.id, p_campanha: candidaturas[0].campanha_id, p_dados: d }, partido.token);
  for (const eleicao_ano of [faixa.de - 1, faixa.ate + 1, 2024, 2100, 0, '', 'abc', 2028.5]) {
    const a = await erroDe(criar({ eleicao_ano })), b = await erroDe(mudar({ eleicao_ano }));
    assert.deepEqual(a, b, String(eleicao_ano));
    assert.deepEqual(a, ['ano_invalido', `O ano da eleição vai de ${faixa.de} a ${faixa.ate}.`]);
  }
  for (const eleicao_ano of [faixa.de, faixa.ate]) { assert.equal(await erroDe(criar({ eleicao_ano })), null); assert.equal((await mudar({ eleicao_ano })).dados.eleicao_ano, eleicao_ano); }
  assert.equal(await erroDe(criar({})), null);
});

test('a faixa fica em 1 lugar só: nenhuma tela tem ano fixo nem faz a conta dela', () => {
  for (const f of ['campos/candidatura.js', 'telas/mudar-dados.js', 'telas/organizacao.js', 'telas/plataforma.js']) assert.doesNotMatch(ler(f), /\b2024\b|\b2100\b|\+ 8\b/, f);
  assert.equal(ler('exemplo/gestao.js').match(/ano_invalido/g).length, 1);
});

test('a fonte da lista devolve todas as linhas do filtro, de todas as páginas', async () => {
  const linhas = Array.from({ length: 45 }, (_, i) => ({ id: i, nome: `Pessoa ${i}`, tipo: i % 2 ? 'a' : 'b' }));
  const r = await fonteLocal(linhas)({ tipo: 'a' }, 1);
  assert.equal(r.linhas.length, 20);
  assert.equal(r.achadas.length, r.total);
  assert.ok(r.achadas.every((l) => l.tipo === 'a'));
});

test('Gastos: 1 soma só na tela, e os totais não vêm de outro lugar', () => {
  const s = ler('total/gastos.js');
  assert.equal(s.match(/\.reduce\(/g).length, 1);
  assert.doesNotMatch(s, /r\.totais/);
});
