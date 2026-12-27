// web/testes/onda-b5.test.mjs
// Autorização de mensagens num lugar só, ritmo da meta até o prazo, marca da prestação de contas e fonte do cenário.
// Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { podeMensagem, ritmoDaMeta, REDES_DE_CONVERSA } from '../js/regras.js';
import { AJUDAS } from '../js/telas/ajudas.js';
import { AUTORIZACOES, rotulo, paraEndereco, doEndereco } from '../js/telas/filtros.js';
import { PESSOAS, LIDERANCAS } from '../js/telas/planilha-pessoas.js';

const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
const { chamar } = await import('../js/exemplo/servidor.js');
const { fraseDoRitmo } = await import('../js/telas/ritmo.js');
const JS = new URL('../js/', import.meta.url), MIGRACOES = new URL('../../banco/migracoes/', import.meta.url);
const codigo = readdirSync(JS, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(new URL(f, JS), 'utf8')]);
const c = (nome, args, conta = 'total@exemplo.com.br') => chamar(nome, args, `exemplo:${conta}`);
const A = 'm-total-c1', total = async (f, acesso = A, conta = undefined) => (await c('pessoas_listar', { p_acesso: acesso, p_filtro: f }, conta)).total;

test('podeMensagem: a resposta do banco vale primeiro; sem ela, a autorização dada e não retirada; sem nada, não se sabe', () => {
  const dada = { tipo: 'mensagens', revogado_em: null }, retirada = { tipo: 'mensagens', revogado_em: '2026-12-01' };
  for (const [p, r] of [[{ mensagens: true }, true], [{ mensagens: false, consentimentos: [dada] }, false], [{ consentimentos: [dada] }, true], [{ consentimentos: [retirada] }, false],
    [{ consentimentos: [retirada, dada] }, true], [{ consentimentos: [{ tipo: 'cadastro', revogado_em: null }] }, false], [{}, null], [null, null]]) assert.equal(podeMensagem(p), r, JSON.stringify(p));
});

test('contato: só a ficha abre conversa com uma pessoa, e ela confere a autorização', () => {
  // wa.me/?text= é o link de convite, que a pessoa manda a quem ela escolher; wa.me/${...} é conversa com um cadastro
  assert.deepEqual(codigo.filter(([, t]) => /wa\.me\/\$\{|whatsapp:\/\/|href="(tel|sms|mailto):/.test(t)).map(([f]) => f), ['telas/ficha.js']);
  const ficha = codigo.find(([f]) => f === 'telas/ficha.js')[1];
  assert.match(ficha, /if \(celular && conversa\) acoes\.append\(html\(`<a class="bt" href="https:\/\/wa\.me/);
  assert.ok(REDES_DE_CONVERSA.includes('telegram') && /REDES_DE_CONVERSA/.test(ficha));
  // o registro de contato tem 1 formulário só
  assert.deepEqual(codigo.filter(([, t]) => /opcoes: .*TIPOS_CONTATO/.test(t)).map(([f]) => f), ['telas/lista-pessoas.js']);
});

test('filtro: os valores da tela são os do banco, com etiqueta e endereço', async () => {
  const sql = readFileSync(new URL('202612280900_autorizacao_de_mensagens.sql', MIGRACOES), 'utf8');
  const doBanco = [...sql.matchAll(/'chave', '(\w+)', 'nome', '([^']+)'/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(AUTORIZACOES, doBanco);
  assert.deepEqual((await c('listas_cadastro', {})).autorizacoes.map((x) => [x.chave, x.nome]), doBanco);
  assert.equal(rotulo('consentimento', 'sem_mensagens'), 'Autorização de mensagens: Não autorizou');
  assert.deepEqual(doEndereco(paraEndereco({ consentimento: 'mensagens' })), { consentimento: 'mensagens' });
  for (const [acesso, conta] of [[A], ['m-lider-c1', 'lideranca@exemplo.com.br']]) {
    const [sim, nao, todos] = [await total({ consentimento: 'mensagens' }, acesso, conta), await total({ consentimento: 'sem_mensagens' }, acesso, conta), await total({}, acesso, conta)];
    assert.ok(sim > 0 && nao > 0 && sim + nao === todos, `${acesso}: ${sim} + ${nao} = ${todos}`);
  }
  await assert.rejects(total({ consentimento: 'x' }), (e) => e.codigo === 'filtro_invalido');
});

test('Hoje: chamar e dar boas-vindas contam só quem autorizou, com o mesmo total da lista', async () => {
  const h = await c('inicio', { p_acesso: 'm-total-c2' }), acoes = h.acoes.filter((a) => ['sem_contato', 'novos_7d'].includes(a.chave));
  assert.ok(acoes.length);
  for (const a of acoes) {
    const r = await c('pessoas_listar', { p_acesso: 'm-total-c2', p_filtro: a.filtro });
    assert.equal(r.total, a.valor);
    assert.ok(r.linhas.every((l) => l.mensagens === true));
    assert.match(a.texto, /autoriz(ou|aram) mensagens\.$/);
  }
});

test('Meus dados: parar as mensagens tira a autorização na hora, e o contato por mensagem é recusado', async () => {
  const { linhas } = await c('pessoas_listar', { p_acesso: A, p_filtro: { consentimento: 'mensagens' } }), l = linhas[0];
  const antes = await total({ consentimento: 'mensagens' }), slug = (await c('pessoa_abrir', { p_acesso: A, p_pessoa: l.id })).meu_link;
  const contato = (tipo) => c('pessoa_acao', { p_acesso: A, p_ids: [l.id], p_acao: 'registrar_contato', p_valor: { tipo, resultado: 'respondeu' } });
  await contato('mensagem');
  await chamar('titular_pedir', { p_slug: slug, p_pais: 'BR', p_celular: l.celular.replace('+55', ''), p_tipo: 'parar_mensagens' }, null);
  assert.equal(await total({ consentimento: 'mensagens' }), antes - 1);
  assert.equal(podeMensagem(await c('pessoa_abrir', { p_acesso: A, p_pessoa: l.id })), false);
  await assert.rejects(contato('mensagem'), (e) => e.codigo === 'mensagem_sem_autorizacao');
  assert.equal((await contato('ligacao')).afetadas, 1);
});

test('planilhas: a coluna da autorização, também quando o banco não diz', () => {
  for (const colunas of [PESSOAS, LIDERANCAS]) {
    const col = colunas.find((x) => x.nome === 'Autorizou mensagens');
    assert.deepEqual([{ mensagens: true }, { mensagens: false }, {}].map(col.valor), ['Sim', 'Não', 'Não informado']);
  }
});

test('ritmo da meta: pessoas por dia que faltam e que entram, até o prazo', () => {
  assert.deepEqual(ritmoDaMeta({ total: 40, meta: 100, entradas7: 21, dias: 30 }), { precisa: 2, entra: 3, chega: true });
  assert.equal(ritmoDaMeta({ total: 40, meta: 100, entradas7: 13, dias: 30 }).chega, false);
  assert.equal(ritmoDaMeta({ total: 40, meta: 100, entradas7: 14, dias: 30 }).chega, true); // exato no prazo
  assert.deepEqual(ritmoDaMeta({ total: 99, meta: 100, entradas7: 7, dias: 0 }), { precisa: 1, entra: 1, chega: true }); // o próprio dia conta 1
  assert.deepEqual(ritmoDaMeta({ total: 1, meta: 100, entradas7: 7, dias: -1 }), { passou: true });
  // sem prazo, batida, sem meta, ou banco que não manda o dado: a tela fica como antes
  for (const x of [{ total: 1, meta: 9, entradas7: 7, dias: null }, { total: 9, meta: 9, entradas7: 7, dias: 3 }, { total: 1, meta: null, entradas7: 7, dias: 3 }, { total: 1, meta: 9, dias: 3 }, { total: 1, meta: 9, entradas7: 7 }]) {
    assert.equal(ritmoDaMeta(x), null);
    assert.equal(fraseDoRitmo(x), '');
  }
  assert.equal(fraseDoRitmo({ total: 40, meta: 100, entradas7: 21, dias: 30 }), 'Até o prazo, precisam entrar 2,0 pessoas por dia. Entram 3,0 por dia. Neste ritmo, a rede chega à meta no prazo.');
  assert.equal(fraseDoRitmo({ total: 0, meta: 1000, entradas7: 0, dias: 10 }), 'Até o prazo, precisam entrar 100,0 pessoas por dia. Entram 0,0 por dia. Neste ritmo, a rede não chega à meta no prazo.');
  assert.equal(fraseDoRitmo({ total: 1, meta: 2, ate: '2026-12-01', entradas7: 1, dias: -25 }), 'O prazo passou em 01/12/2026.');
  // "não chega" nunca vem com 2 números iguais; "chega" nunca vem com o que falta maior que o que entra
  const ler = (t) => Number(t.replace('.', '').replace(',', '.'));
  for (let meta = 101; meta < 400; meta += 7) for (let dias = 1; dias < 60; dias += 3) for (let entradas7 = 0; entradas7 < 80; entradas7 += 3) {
    const f = fraseDoRitmo({ total: 100, meta, entradas7, dias }), [, a, b] = f.match(/entrar ([\d.,]+) .*Entram ([\d.,]+) /);
    if (/não chega/.test(f)) assert.ok(ler(a) > ler(b), f); else assert.ok(ler(a) <= ler(b), f);
  }
});

test('metas e Hoje: o mesmo número, e as entradas batem com a lista da meta', async () => {
  const metas = await c('meta_listar', { p_acesso: A }), h = await c('inicio', { p_acesso: A }), m = metas.find((x) => x.alvo_tipo === 'campanha');
  assert.deepEqual([h.meta.valor, h.meta.pessoas, h.meta.ate, h.meta.entradas_7d, h.meta.dias_restantes], [m.atual, m.pessoas, m.ate, m.entradas_7d, m.dias_restantes]);
  for (const x of metas) assert.equal(x.entradas_7d, await total({ ...x.filtro, chave: 'novos_7d' }), x.alvo_nome);
});

test('gasto aprovado: só a marca da prestação de contas muda, e volta', async () => {
  const g = (await c('gasto_listar', { p_acesso: A })).gastos.find((x) => x.aprovado_em), muda = (p_dados) => c('gasto_mudar', { p_acesso: A, p_gasto: g.id, p_dados });
  assert.equal((await muda({ lancado_spce: !g.lancado_spce })).lancado_spce, !g.lancado_spce);
  assert.equal((await muda({ lancado_spce: g.lancado_spce })).lancado_spce, g.lancado_spce);
  await assert.rejects(muda({ lancado_spce: true, valor_combinado: 1 }), (e) => e.codigo === 'gasto_ja_aprovado');
  await assert.rejects(muda({ lancado_spce: 'sim' }), (e) => e.codigo === 'dados_invalidos');
});

test('cenários: valor de partida dito nas 4 ajudas, e a regra dos 80% com a lei e o link', () => {
  for (const k of ['taxaApoio', 'transferencia', 'votosPorContato', 'contatosPorLideranca']) assert.match(AJUDAS[k].oque, /Valor de partida; troque pelo da sua campanha\. Não é dado oficial\.$/, k);
  const t = JSON.stringify(AJUDAS.sobras);
  for (const x of ['80%', 'art. 109', 'Lei 14.211, de 2021', 'planalto.gov.br', 'stf.jus.br']) assert.ok(t.includes(x), x);
});
