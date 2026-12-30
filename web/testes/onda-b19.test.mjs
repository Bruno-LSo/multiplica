// web/testes/onda-b19.test.mjs
// Onda B19, sem navegador: a troca do ano da eleição no modo exemplo, com a mesma regra do banco (prova 66), quem é recusado e a frase do Histórico.
// O que a tela mostra fica em navegador.py (teste_mudar_ano, teste_etiquetas_em_linha e teste_hoje_inteira).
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
const { mensagemDe } = await import('../js/erros.js');
const { fraseHistorico } = await import('../js/telas/historico.js');

const entrar = async (email) => { const { token } = await chamar('entrar', { p_email: email, p_senha: 'exemplo-2026' }); return { token, acessos: await chamar('meus_acessos', {}, token) }; };
const erroDe = async (p) => { try { await p; return null; } catch (e) { return e; } };
const frente = await entrar('frente@exemplo.com.br'), plataforma = await entrar('plataforma@exemplo.com.br');
const daFrente = frente.acessos.find((a) => a.tipo === 'organizacao'), idFrente = daFrente.acesso || daFrente.id || daFrente.membro_id;
const ajustar = (d, acesso = idFrente, token = frente.token) => chamar('organizacao_candidatura_ajustar', { p_acesso: acesso, p_campanha: 'c-caio', p_dados: d }, token);
const mudar = (d, token = plataforma.token) => chamar('plataforma_candidatura_mudar', { p_campanha: 'c-caio', p_dados: d }, token);
const anoNoResumo = async () => (await chamar('plataforma_resumo', {}, plataforma.token)).organizacoes.flatMap((o) => o.candidaturas).find((c) => c.campanha_id === 'c-caio').eleicao_ano;
const erroForaDaFaixa = await erroDe(ajustar({ eleicao_ano: 1999 }));
const hoje = Number(erroForaDaFaixa.message.match(/vai de (\d{4}) a/)?.[1]);

test('trocar o ano: do ano de hoje a 8 anos à frente, pela organização e pela plataforma', async () => {
  assert.equal(erroForaDaFaixa.codigo, 'ano_invalido');
  assert.match(erroForaDaFaixa.message, new RegExp(`O ano da eleição vai de ${hoje} a ${hoje + 8}\\.`));
  for (const fazer of [ajustar, mudar]) {
    for (const ano of [hoje, hoje + 8]) { await fazer({ eleicao_ano: ano }); assert.equal(await anoNoResumo(), ano); }
    for (const ruim of [hoje - 1, hoje + 9, 0, 2028.5, '', 'abc', null]) assert.equal((await erroDe(fazer({ eleicao_ano: ruim })))?.codigo, 'ano_invalido', String(ruim));
  }
  assert.equal(await anoNoResumo(), hoje + 8);
});

test('trocar só o cargo não troca o ano: a tela sugere, e a pessoa decide', async () => {
  await ajustar({ eleicao_ano: hoje + 3 });
  const r = await ajustar({ cargo: 'prefeito' });
  assert.equal(r.dados.eleicao_ano, hoje + 3);
  await ajustar({ cargo: 'vereador' });
});

test('quem não muda o cargo é recusado ao mandar o ano', async () => {
  for (const email of ['total@exemplo.com.br', 'lideranca@exemplo.com.br', 'regiao@exemplo.com.br']) {
    const c = await entrar(email);
    const a = c.acessos[0], id = a.acesso || a.id || a.membro_id;
    for (const d of [{ eleicao_ano: hoje }, { cargo: 'prefeito' }]) assert.equal((await erroDe(ajustar(d, id, c.token)))?.codigo, 'sem_permissao', `${email} ${JSON.stringify(d)}`);
    assert.equal((await erroDe(mudar({ eleicao_ano: hoje }, c.token)))?.codigo, 'sem_permissao', email);
  }
});

test('o Histórico diz que o ano mudou, e o erro sem texto do banco tem mensagem', () => {
  assert.equal(fraseHistorico({ nome: 'Lia Martins', acao: 'organizacao_candidatura_ajustar', detalhe: { antes: { eleicao_ano: 2026 }, depois: { eleicao_ano: 2030 } } }), 'Lia Martins mudou os dados de uma candidatura: ano da eleição.');
  assert.match(mensagemDe('ano_invalido'), /8 anos à frente/);
});
