// web/testes/exemplo.test.mjs
// Servidor de exemplo das telas de Mais, Organização e Plataforma, sem navegador: a base fictícia sai do disco.
// Prova as regras que a tela usa: senha inicial 1 vez só (fora de lista, histórico e planilha), número igual à lista,
// Frente sem partido nem número, gastos que somam, organização que abre a candidatura. Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// o servidor lê a base com fetch e guarda a troca de senha na aba: aqui os 2 vêm do disco e da memória
const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
const { chamar } = await import('../js/exemplo/servidor.js');

const tk = (email) => `exemplo:${email}`;
const TOTAL = tk('total@exemplo.com.br'), FRENTE = tk('frente@exemplo.com.br'), PARTIDO = tk('partido@exemplo.com.br'), PLAT = tk('plataforma@exemplo.com.br');
const c = (nome, args, token = TOTAL) => chamar(nome, args, token);
const temSenha = (x) => JSON.stringify(x).includes('senha_inicial') || /[a-z]+-[a-z]+-\d{4}/.test(JSON.stringify(x));

test('equipe: a senha inicial sai 1 vez, na resposta de quem inclui, e some da lista, do histórico e da planilha', async () => {
  const perfis = await c('perfil_listar', { p_acesso: 'm-total-c1' });
  const r = await c('equipe_incluir', { p_acesso: 'm-total-c1', p_nome: 'Teo Carvalho', p_email: 'teo@exemplo.com.br', p_perfil: perfis.find((p) => p.nome === 'Financeiro').id });
  assert.equal(r.conta_nova, true);
  assert.match(r.senha_inicial, /^[a-z]+-[a-z]+-\d{4}$/);
  const lista = await c('equipe_listar', { p_acesso: 'm-total-c1' });
  assert.ok(lista.some((m) => m.email === 'teo@exemplo.com.br'));
  assert.equal(JSON.stringify(lista).includes(r.senha_inicial), false);
  const h = await c('historico_listar', { p_acesso: 'm-total-c1', p_filtro: {}, p_pagina: 1 });
  assert.equal(JSON.stringify(h).includes(r.senha_inicial), false);
  for (const qual of ['equipe', 'historico', 'pessoas', 'links', 'gastos']) {
    const p = await c('planilha', { p_acesso: 'm-total-c1', p_qual: qual, p_filtro: {} });
    assert.equal(JSON.stringify(p).includes(r.senha_inicial), false, qual);
    assert.equal(/senha|hash|token/i.test(Object.keys(p.linhas[0] || {}).join(' ')), false, qual);
  }
  // conta que já existe não ganha senha nova
  const de_novo = await c('equipe_incluir', { p_acesso: 'm-total-c2', p_nome: 'Teo Carvalho', p_email: 'teo@exemplo.com.br', p_perfil: (await c('perfil_listar', { p_acesso: 'm-total-c2' }))[0].id });
  assert.equal(de_novo.conta_nova, false);
  assert.equal('senha_inicial' in de_novo, false);
});

test('equipe: senha nova só para conta que está só nesta equipe; o próprio acesso não muda', async () => {
  const lista = await c('equipe_listar', { p_acesso: 'm-total-c1' });
  const fin = lista.find((m) => m.email === 'financeiro@exemplo.com.br');
  const r = await c('equipe_senha_nova', { p_acesso: 'm-total-c1', p_membro: fin.id });
  assert.match(r.senha_inicial, /^[a-z]+-[a-z]+-\d{4}$/);
  const eu = lista.find((m) => m.email === 'total@exemplo.com.br');
  await assert.rejects(c('equipe_mudar', { p_acesso: 'm-total-c1', p_membro: eu.id, p_dados: { ativo: false } }), (e) => e.codigo === 'nao_pode_a_si');
  const teo = (await c('equipe_listar', { p_acesso: 'm-total-c1' })).find((m) => m.email === 'teo@exemplo.com.br');
  await assert.rejects(c('equipe_senha_nova', { p_acesso: 'm-total-c1', p_membro: teo.id }), (e) => e.codigo === 'conta_em_outro_lugar');
});

test('gastos: combinado, pago e a pagar somam as linhas; quem registra não aprova; pagamento não passa do combinado', async () => {
  const g = await c('gasto_listar', { p_acesso: 'm-total-c1' });
  const combinado = g.reduce((s, x) => s + x.valor_combinado, 0), pago = g.reduce((s, x) => s + x.pago, 0);
  assert.equal(combinado, 3000 + 1800 + 1250.5 + 600);
  assert.equal(pago, 1500 + 750 + 1800 + 200);
  for (const x of g) assert.equal(x.pago, x.pagamentos.reduce((s, p) => s + p.valor, 0));
  const meu = await c('gasto_incluir', { p_acesso: 'm-total-c1', p_dados: { tipo_gasto: 'evento', valor_combinado: 500 } });
  await assert.rejects(c('gasto_aprovar', { p_acesso: 'm-total-c1', p_gasto: meu }), (e) => e.codigo === 'quem_registra_nao_aprova');
  await assert.rejects(c('pagamento_incluir', { p_acesso: 'm-total-c1', p_gasto: meu, p_dados: { data: '2026-12-06', valor: 600, forma: 'pix' } }), (e) => e.codigo === 'pagamento_acima_do_combinado');
  await assert.rejects(c('gasto_listar', { p_acesso: 'm-lider-c1' }, tk('lideranca@exemplo.com.br')), (e) => e.codigo === 'sem_permissao');
});

test('simular: quociente, cadeiras e a aliança pela regra do protótipo', async () => {
  const [cn] = await c('cenario_listar', { p_acesso: 'm-total-c1' });
  const r = await c('cenario_calcular', { p_acesso: 'm-total-c1', p_dados: cn });
  assert.equal(r.validos, 5670000);
  assert.equal(r.quociente, Math.round(5670000 / 94));
  assert.equal(r.partidos.reduce((s, p) => s + p.cadeiras, 0), 94);
  assert.equal(r.alianca.votos_esperados, 1000 + 375 + 60);
  assert.equal(r.meta.contatos, 20000);
  assert.equal(r.meta.liderancas, 800);
  assert.ok(r.meu_partido.falta_proxima > 0);
});

test('metas: o atual de cada meta é o total da lista que o filtro abre', async () => {
  const metas = await c('meta_listar', { p_acesso: 'm-total-c1' });
  assert.ok(metas.length >= 4);
  for (const m of metas) {
    const l = await c('pessoas_listar', { p_acesso: 'm-total-c1', p_filtro: m.filtro, p_pagina: 1 });
    assert.equal(l.total, m.atual, m.alvo_tipo);
  }
});

test('organização: abre a candidatura dela como Acesso total, pelo id da campanha', async () => {
  const acessos = await c('meus_acessos', {}, FRENTE);
  const via = acessos.filter((a) => a.via_organizacao);
  assert.deepEqual(via.map((a) => a.acesso).sort(), ['c-caio', 'c-renata']);
  const i = await c('inicio', { p_acesso: 'c-caio' }, FRENTE);
  assert.equal(i.contexto, 'campanha');
  const l = await c('pessoas_listar', { p_acesso: 'c-caio', p_filtro: {}, p_pagina: 1 }, FRENTE);
  assert.ok(l.linhas[0].nome);
  await assert.rejects(c('inicio', { p_acesso: 'c-solo' }, FRENTE), (e) => e.codigo === 'sem_permissao');
});

test('Frente: nem a candidatura aberta pela organização mostra partido ou número de urna', async () => {
  const a = await c('campanha_abrir', { p_acesso: 'c-caio' }, FRENTE);
  assert.equal('numero' in a || 'partido' in a, false);
  const r = await c('organizacao_resumo', { p_acesso: 'm-frente' }, FRENTE);
  assert.equal(/"numero"|"partido"|PNX|PEX|99456|99123/.test(JSON.stringify(r)), false);
});

test('organização: candidatura nova traz o primeiro acesso com a senha 1 vez', async () => {
  const r = await c('organizacao_candidatura_criar', { p_acesso: 'm-partido', p_dados: { nome: 'Leda Pires', nome_urna: 'Leda Pires', cargo: 'vereador', ufs: ['SP'], municipio: '3509502', slug: 'leda-pires' },
    p_admin_nome: 'Equipe Leda', p_admin_email: 'leda@exemplo.com.br' }, PARTIDO);
  assert.match(r.senha_inicial, /^[a-z]+-[a-z]+-\d{4}$/);
  const resumo = await c('organizacao_resumo', { p_acesso: 'm-partido' }, PARTIDO);
  assert.ok(resumo.candidaturas.some((x) => x.campanha_id === r.campanha_id));
  assert.equal(JSON.stringify(resumo).includes(r.senha_inicial), false);
});

test('plataforma: só administrador; o último administrador não sai; histórico sem detalhe onde não é membro', async () => {
  await assert.rejects(c('plataforma_resumo', {}, TOTAL), (e) => e.codigo === 'sem_permissao');
  const r = await c('plataforma_resumo', {}, PLAT);
  assert.equal(r.organizacoes.length, 2);
  assert.ok(r.avulsas.some((x) => x.campanha_id === 'c-solo'));
  await assert.rejects(c('plataforma_admin_tirar', { p_conta: 'plataforma@exemplo.com.br' }, PLAT), (e) => e.codigo === 'ultimo_administrador');
  const h = await c('plataforma_historico', { p_filtro: {}, p_pagina: 1 }, PLAT);
  const daRenata = h.linhas.find((x) => x.campanha_id === 'c-renata');
  const daFrente = h.linhas.find((x) => x.organizacao_id === 'o-frente');
  assert.equal('detalhe' in daRenata, false);
  assert.equal('detalhe' in daFrente, true);
  const conta = await c('conta_minha', {}, PLAT);
  assert.equal(conta.plataforma, true);
});

test('planilhas: cada planilha tem o mesmo número de linhas da lista da tela', async () => {
  const p = await c('planilha', { p_acesso: 'm-total-c1', p_qual: 'pessoas', p_filtro: {} });
  const l = await c('pessoas_listar', { p_acesso: 'm-total-c1', p_filtro: {}, p_pagina: 1 });
  assert.equal(p.linhas.length, l.total);
  const lid = await c('planilha', { p_acesso: 'm-total-c1', p_qual: 'liderancas', p_filtro: {} });
  const ll = await c('pessoas_listar', { p_acesso: 'm-total-c1', p_filtro: { chave: 'liderancas' }, p_pagina: 1 });
  assert.equal(lid.linhas.length, ll.total);
  assert.equal(temSenha(lid), false);
});
