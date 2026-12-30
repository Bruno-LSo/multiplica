// web/testes/onda-b17.test.mjs
// Onda B17, sem navegador: o ano da eleição pelo cargo, a mudança do final do link e o aviso do acesso novo, no exemplo e
// nos textos da tela. A conta do ano no exemplo é comparada com a do banco na prova 62 do banco.
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const loja = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.location = { origin: 'https://multipliqueai.com.br', search: '' };
globalThis.sessionStorage = loja();
globalThis.localStorage = loja();
const WEB = fileURLToPath(new URL('../', import.meta.url));
const ler = (f) => readFileSync(join(WEB, f), 'utf8').replaceAll('\r\n', '\n');
globalThis.fetch = async (u) => new Response(readFileSync(fileURLToPath(u)));
const { chamar } = await import('../js/exemplo/servidor.js');
const { eleicaoProxima } = await import('../js/exemplo/eleicao.js');
const { CARGOS } = await import('../js/referencias.js');
const { mensagemDe } = await import('../js/erros.js');
const { grava } = await import('../js/gravacao.js');
const { PARAMS } = await import('../js/dados.js');
const { fraseHistorico } = await import('../js/telas/historico.js');

const erroDe = async (p) => { try { await p; return ''; } catch (e) { return e.codigo; } };
const entrar = async (email) => { const { token } = await chamar('entrar', { p_email: email, p_senha: 'exemplo-2026' }); return { token, acesso: (await chamar('meus_acessos', {}, token))[0] }; };
const idDe = (a) => a.acesso.acesso || a.acesso.id || a.acesso.membro_id;

test('ano da eleição: município em 2028 e 2032, os outros em 2026 e 2030, conselho e eleição interna no ano do dia', () => {
  for (const [abr, dia, ano] of [['municipio', '2026-12-30', 2028], ['municipio', '2028-10-01', 2028], ['municipio', '2028-10-02', 2032], ['uf', '2026-10-04', 2026], ['uf', '2026-10-05', 2030], ['pais', '2027-02-01', 2030], ['entidade', '2027-02-01', 2027]]) assert.equal(eleicaoProxima(abr, dia), ano, `${abr} em ${dia}`);
});

test('ano da eleição: o banco e o exemplo mandam o ano de cada cargo, e nenhuma tela faz a conta', async () => {
  const { eleicoes } = await chamar('listas_cadastro', {});
  assert.deepEqual(Object.keys(eleicoes).sort(), CARGOS.map(([k]) => k).sort());
  assert.equal(eleicoes.vereador % 4, 0);
  assert.equal(eleicoes.depfed % 4, 2);
  const telas = readdirSync(join(WEB, 'js'), { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.js') && !f.startsWith('exemplo/'));
  for (const f of telas) assert.doesNotMatch(ler(`js/${f}`), /% 4\b|eleicaoProxima|eleicao_ano: 20\d\d/, f);
});

test('ano da eleição: candidatura nova sem ano recebe o do cargo; com ano, fica o informado', async () => {
  const a = await entrar('partido@exemplo.com.br'), { eleicoes } = await chamar('listas_cadastro', {});
  const criar = async (d) => { const r = await chamar('organizacao_candidatura_criar', { p_acesso: idDe(a), p_dados: { nome: 'Pessoa de Prova', nome_urna: d.slug, ufs: ['SP'], ...d }, p_admin_nome: 'Bia Prova', p_admin_email: `${d.slug}@exemplo.com.br` }, a.token);
    return (await chamar('organizacao_resumo', { p_acesso: idDe(a) }, a.token)).candidaturas.find((c) => c.campanha_id === r.campanha_id).apresentacao.eleicao_ano; };
  assert.equal(await criar({ slug: 'ano-geral', cargo: 'depest' }), eleicoes.depest);
  assert.equal(await criar({ slug: 'ano-municipal', cargo: 'vereador', municipio: '3509502' }), eleicoes.vereador);
  assert.equal(await criar({ slug: 'ano-escolhido', cargo: 'vereador', municipio: '3509502', eleicao_ano: 2032 }), 2032);
});

test('final do link: o antigo abre o mesmo convite, ninguém mais usa, e quem não administra é recusado', async () => {
  const a = await entrar('total@exemplo.com.br'), acesso = idDe(a);
  const antes = (await chamar('campanha_abrir', { p_acesso: acesso }, a.token)).slug;
  const pessoas = (await chamar('pessoas_listar', { p_acesso: acesso, p_filtro: { link: antes }, p_pagina: 1 }, a.token)).total;
  assert.deepEqual(await chamar('link_final_mudar', { p_acesso: acesso, p_final: 'Final-Novo' }, a.token), { slug: 'final-novo', antes });
  assert.equal((await chamar('campanha_abrir', { p_acesso: acesso }, a.token)).slug, 'final-novo');
  for (const s of [antes, 'final-novo']) assert.equal((await chamar('convite_abrir', { p_slug: s })).slug, 'final-novo', s);
  assert.equal((await chamar('pessoas_listar', { p_acesso: acesso, p_filtro: { link: 'final-novo' }, p_pagina: 1 }, a.token)).total, pessoas);
  assert.ok(!(await chamar('link_listar', { p_acesso: acesso }, a.token)).some((l) => l.slug === antes));
  assert.equal((await chamar('slug_livre', { p_slug: antes }, a.token)).livre, false);
  const o = await entrar('partido@exemplo.com.br');
  for (const s of [antes, 'final-novo']) assert.equal(await erroDe(chamar('link_final_mudar', { p_acesso: idDe(o), p_final: s }, o.token)), 'slug_ja_usado', s);
  assert.equal(await erroDe(chamar('link_final_mudar', { p_acesso: acesso, p_final: 'ab' }, a.token)), 'slug_invalido');
  const l = await entrar('lideranca@exemplo.com.br');
  assert.equal(await erroDe(chamar('link_final_mudar', { p_acesso: idDe(l), p_final: 'da-lideranca' }, l.token)), 'sem_permissao');
  await chamar('link_final_mudar', { p_acesso: acesso, p_final: antes }, a.token);
  assert.equal((await chamar('convite_abrir', { p_slug: 'final-novo' })).slug, antes); // voltar ao próprio
});

test('final do link: o contrato, a mensagem igual à do banco e a frase do Histórico', () => {
  assert.deepEqual(PARAMS.link_final_mudar, ['p_acesso', 'p_final']);
  assert.equal(grava('link_final_mudar'), true);
  const sql = readFileSync(join(WEB, '../banco/migracoes/202701050930_mudar_final_do_link.sql'), 'utf8');
  assert.match(sql, /function multiplica\.link_final_mudar\(p_acesso uuid, p_final text\)/);
  for (const [, m] of sql.matchAll(/erro\('slug_ja_usado', '([^']+)'\)/g)) assert.equal(m, mensagemDe('slug_ja_usado'));
  assert.equal(fraseHistorico({ nome: 'Bia', acao: 'link_final_mudar', alvo_tipo: 'link', alvo_id: 'b', detalhe: { antes: 'a', depois: 'b' } }), 'Bia mudou o final do link do convite: de a para b.');
  for (const f of ['ajustes', 'organizacao']) assert.match(ler(`js/telas/${f}.js`), /botaoMudarLink\(\{/, f);
});

test('acesso novo: quem já tem login também recebe e-mail, e a janela diz o que houve', async () => {
  const a = await entrar('total@exemplo.com.br'), acesso = idDe(a);
  const pf = (await chamar('perfil_listar', { p_acesso: acesso }, a.token))[0].id;
  const r = await chamar('equipe_incluir', { p_acesso: acesso, p_nome: 'Conta Que Existe', p_email: 'partido@exemplo.com.br', p_perfil: pf }, a.token);
  assert.deepEqual([r.conta_nova, r.senha_inicial, r.aviso_email], [false, undefined, 'pedido']);
  const janela = ler('js/componentes/senha-inicial.js');
  assert.match(janela, /AVISOS_JA_TEM = \{\n {2}pedido: '[^\n]+acesso novo\.'/);
  assert.match(janela, /AVISOS_JA_TEM\[aviso\]/);
});
