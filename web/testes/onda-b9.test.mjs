// web/testes/onda-b9.test.mjs
// Onda B9, sem navegador: gastos só para quem tem a permissão (varredura de todas as respostas e do código comum),
// "Pediu para sair", campos do convite, área de atuação, entradas por link e por QR, população e valor de partida.
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
const { chamar } = await import('../js/exemplo/servidor.js');
const { podeMensagem } = await import('../js/regras.js');
const { linhasCenario } = await import('../js/telas/simular.js');
const { comExtras, EXTRAS } = await import('../js/extras.js');
const { modulosDe, daCasca } = await import('../../publicacao/montar.mjs');

const WEB = new URL('../', import.meta.url);
const ler = (p) => readFileSync(new URL(p, WEB), 'utf8');
const tk = (email) => `exemplo:${email}@exemplo.com.br`;
const TOTAL = tk('total');
const total = (f, x = {}) => chamar(f, { p_acesso: 'm-total-c1', ...x }, TOTAL);
const recusa = (codigo) => (e) => e.codigo === codigo;
const PALAVRA = /gasto|pagament|financ|spce|comprovante|contrato_arq/i;

/* ---------- gastos só para quem tem a permissão ---------- */
const { conta: _, ...SEM } = { conta: 0, lideranca: ['m-lider-c1', 'lideranca'], regiao: ['m-reg', 'regiao'], semnomes: ['m-caio-sem', 'semnomes'], numeros: ['m-partido-num', 'numeros'] };
const LEITURAS = ['inicio', 'gestao_resumo', 'planilhas_contar', 'perfil_listar', 'equipe_listar', 'equipe_pedido_listar', 'link_listar', 'historico_listar', 'campanha_abrir', 'meta_listar', 'cenario_listar', 'aliado_listar', 'regiao_listar', 'pessoas_listar', 'rede_abrir', 'mapa_dados'];
const varrer = async (acesso, token) => {
  const achados = []; let lidas = 0;
  const olhar = async (nome, args) => {
    let r;
    try { r = await chamar(nome, args, token); } catch (e) { r = { erro: e.message }; }
    lidas++;
    if (PALAVRA.test(JSON.stringify(r))) achados.push(`${nome} ${JSON.stringify(args)}`);
  };
  await olhar('meus_acessos', {});
  await olhar('conta_minha', {});
  for (const f of LEITURAS) await olhar(f, { p_acesso: acesso });
  for (const q of ['pessoas', 'liderancas', 'numeros', 'links', 'equipe', 'perfis', 'metas', 'cenarios', 'aliados', 'historico', 'gastos', 'nada']) await olhar('planilha', { p_acesso: acesso, p_qual: q });
  for (const [f, x] of [['gasto_listar', {}], ['gasto_incluir', { p_dados: {} }], ['gasto_mudar', { p_gasto: 'g-1' }], ['gasto_aprovar', { p_gasto: 'g-1' }], ['pagamento_incluir', { p_gasto: 'g-1' }]]) await olhar(f, { p_acesso: acesso, ...x });
  return { achados, lidas };
};
// um perfil criado sem a permissão, com todas as outras telas: é quem mais lê
const criado = await total('perfil_criar', { p_dados: { nome: 'Braço direito', ver_dados_pessoais: true, editar: true, destinos: ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'simular', 'planilhas', 'historico', 'ajustes'] } });
const conta = await total('equipe_incluir', { p_nome: 'Braço Direito', p_email: 'braco@exemplo.com.br', p_perfil: criado });
await total('perfil_mudar', { p_perfil: criado, p_dados: { destinos: ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'simular', 'planilhas', 'historico', 'ajustes', 'gastos'] } });
SEM.criado = [conta.acesso, 'braco'];

for (const [nome, [acesso, email]] of Object.entries(SEM)) {
  test(`gastos, ${nome}: nenhuma resposta traz dado, contagem nem palavra de gasto`, async () => {
    const { achados, lidas } = await varrer(acesso, tk(email));
    assert.deepEqual(achados, []);
    assert.equal(lidas, 35);
  });
}
test('gastos: a varredura acha. Quem tem a permissão recebe a tela, a planilha, o Histórico e os perfis inteiros', async () => {
  assert.ok((await varrer('m-total-c1', TOTAL)).achados.length >= 8);
  const h = await total('historico_listar', { p_filtro: { alvo_tipo: 'gasto' } });
  assert.ok(h.total > 0);
  assert.ok((await total('gasto_listar')).gastos.length === (await total('planilhas_contar')).gastos);
});
test('gastos: a planilha pedida pelo nome responde como a que não existe, e a função, como qualquer tela fechada', async () => {
  const de = (q) => chamar('planilha', { p_acesso: conta.acesso, p_qual: q }, tk('braco')).then(() => null, (e) => [e.codigo, e.message]);
  assert.deepEqual(await de('gastos'), await de('nada'));
  const fechada = (f, a, t) => chamar(f, { p_acesso: a }, t).then(() => null, (e) => [e.codigo, e.message]);
  assert.deepEqual(await fechada('gasto_listar', conta.acesso, tk('braco')), await fechada('titular_listar', 'm-lider-c1', tk('lideranca')));
});
test('gastos: só o Acesso total dá a permissão, e ela não combina com área restrita', async () => {
  const criar = (d, a = conta.acesso, t = tk('braco')) => chamar('perfil_criar', { p_acesso: a, p_dados: { destinos: ['inicio'], editar: true, ...d } }, t);
  await assert.rejects(criar({ nome: 'Caixa um', financeiro: true }), recusa('perfil_acima_do_seu'));
  await assert.rejects(criar({ nome: 'Caixa dois', destinos: ['gastos'] }), recusa('perfil_telas_invalidas'));
  for (const area of ['so_propria_rede', 'preso_a_regiao']) await assert.rejects(criar({ nome: 'Caixa três', financeiro: true, [area]: true }, 'm-total-c1', TOTAL), recusa('perfil_financeiro_restrito'));
  // quem tem a permissão por perfil criado também não a repassa
  await assert.rejects(criar({ nome: 'Caixa quatro', financeiro: true }, 'm-caio-ler', tk('consulta')), (e) => ['sem_permissao', 'perfil_acima_do_seu'].includes(e.codigo));
  const visto = (await chamar('equipe_listar', { p_acesso: conta.acesso }, tk('braco'))).find((m) => m.id === 'm-fin');
  assert.deepEqual([visto.perfil, visto.perfil_id], ['Outro perfil', null]);
  assert.equal((await chamar('perfil_listar', { p_acesso: conta.acesso }, tk('braco'))).length + 1, (await total('perfil_listar')).length);
});
test('gastos: o código comum não cita o assunto, não pede a pasta total/ e o aplicativo não a guarda', () => {
  const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/ .*$/gm, '');
  const olhar = (pasta) => readdirSync(new URL(pasta, WEB), { withFileTypes: true }).flatMap((n) => (n.isDirectory() ? (['exemplo', 'total'].includes(n.name) ? [] : olhar(`${pasta}${n.name}/`)) : [`${pasta}${n.name}`]));
  const citam = [...olhar('js/'), 'app/app.html', 'app/entrar.html', 'convite.html', 'sw.js', 'manifest.webmanifest', ...olhar('css/')].filter((f) => PALAVRA.test(semComentario(ler(f))));
  // só a chave lida de meus_acessos, que o banco não manda a quem não tem
  assert.deepEqual(citam.sort(), ['js/app.js', 'js/permissoes.js']);
  const mods = modulosDe('/js/app.js', (f) => ler(f.slice(1)));
  assert.ok(mods.length > 10 && !mods.some((f) => f.startsWith('/js/total/')));
  assert.deepEqual(daCasca(['/js/app.js', '/js/total/gastos.js', '/js/total/partes.js', '/js/exemplo/servidor.js']), ['/js/app.js']);
});
test('gastos: as listas do servidor de exemplo são as da tela', async () => {
  const [tela, exemplo] = [await import('../js/total/partes.js'), await import('../js/exemplo/gestao.js')];
  assert.deepEqual([exemplo.TIPOS_GASTO, exemplo.FORMAS_PAGAMENTO], [tela.TIPOS_GASTO, tela.FORMAS_PAGAMENTO]);
});
test('extras: cada item entra depois do vizinho; sem a permissão, a lista comum fica como está', () => {
  assert.deepEqual(comExtras([['a'], ['b'], ['c']], []), [['a'], ['b'], ['c']]);
  assert.deepEqual(comExtras([['a'], ['b'], ['c']], [{ depois: 'a', item: ['x'] }]), [['a'], ['x'], ['b'], ['c']]);
  assert.ok(EXTRAS.destinos.length === 0 && EXTRAS.planilhas.length === 0);
});

/* ---------- "Pediu para sair" ---------- */
test('pediu para sair: a mesma gravação retira a autorização; a pessoa volta só pelo convite', async () => {
  const lista = await total('pessoas_listar', { p_filtro: { consentimento: 'mensagens' } }), alvo = lista.linhas[0];
  const sem = async () => (await total('pessoas_listar', { p_filtro: { consentimento: 'sem_mensagens' } })).total;
  const antes = await sem(), hoje = async () => (await total('inicio')).numeros.find((n) => n.chave === 'novos_7d').autorizaram;
  const saudar = await hoje();
  const r = await total('pessoa_acao', { p_ids: [alvo.id], p_acao: 'registrar_contato', p_valor: { tipo: 'ligacao', resultado: 'pediu_para_sair' } });
  assert.deepEqual([r.afetadas, r.mensagens_retiradas], [1, 1]);
  const ficha = await total('pessoa_abrir', { p_pessoa: alvo.id });
  assert.equal(podeMensagem(ficha), false);
  assert.ok(ficha.consentimentos.find((k) => k.tipo === 'mensagens').revogado_em);
  assert.equal(await sem(), antes + 1);
  assert.equal(await hoje(), saudar - 1);
  await assert.rejects(total('pessoa_acao', { p_ids: [alvo.id], p_acao: 'registrar_contato', p_valor: { tipo: 'mensagem', resultado: 'respondeu' } }), recusa('mensagem_sem_autorizacao'));
  // outro contato da equipe não devolve; o convite, com a caixa marcada pela pessoa, sim
  await total('pessoa_acao', { p_ids: [alvo.id], p_acao: 'registrar_contato', p_valor: { tipo: 'ligacao', resultado: 'confirmou_apoio' } });
  assert.equal(podeMensagem(await total('pessoa_abrir', { p_pessoa: alvo.id })), false);
  const dados = { nome: ficha.nome_completo, pais: 'BR', celular: ficha.celular.slice(3), municipio: ficha.municipio_cod, tem_16_anos: true, consentimentos: { cadastro: true, mensagens: true } };
  await assert.rejects(chamar('convite_cadastrar', { p_slug: 'renata-lobo', p_dados: dados }), recusa('celular_ja_na_rede'));
  assert.equal(podeMensagem(await total('pessoa_abrir', { p_pessoa: alvo.id })), true);
});

/* ---------- campos do convite ---------- */
test('convite: a idade é declarada, o CEP é o único dado do endereço, e o campo antigo é ignorado', async () => {
  const d = { nome: 'Nilo Teste Convite', pais: 'BR', celular: '19 90000-1234', municipio: '3509502', cep: '13010000', logradouro: 'Rua Um', numero: '10', bairro: 'Centro', nascimento: '1990-01-01', titulo_eleitor: '123', segmento: 'educacao', consentimentos: { cadastro: true } };
  await assert.rejects(chamar('convite_cadastrar', { p_slug: 'renata-lobo', p_dados: d }), recusa('idade_nao_declarada'));
  const r = await chamar('convite_cadastrar', { p_slug: 'renata-lobo', p_dados: { ...d, tem_16_anos: true } });
  const p = (await total('pessoas_listar', { p_filtro: { texto: 'Nilo Teste' } })).linhas[0];
  const ficha = await total('pessoa_abrir', { p_pessoa: p.id });
  assert.ok(r.ok);
  assert.deepEqual(ficha.endereco, { cep: '13010000' });
  assert.ok(!('nascimento' in ficha) && !('titulo' in ficha) && !/Rua Um|1990-01-01/.test(JSON.stringify(ficha)));
  assert.equal(ficha.segmento, 'Educação');
});
test('convite: diz o ano da eleição e, em quem guarda o cadastro, o nome completo de quem concorre', async () => {
  const { linhaCandidatura, textoQuemVe } = await import('../js/apresentacao.js');
  const conv = await chamar('convite_abrir', { p_slug: 'paula-souza' });
  assert.equal(conv.apresentacao.candidatura.eleicao_ano, 2026);
  assert.match(linhaCandidatura(conv.apresentacao.candidatura), /^Deputada Estadual · 2026 · /);
  assert.equal(textoQuemVe({ apresentacao: { candidatura: { nome: 'Ana Solano Ribeiro', nome_urna: 'Ana Solano' } } }), 'Quem guarda e quem vê o seu cadastro: a candidatura de Ana Solano Ribeiro (Ana Solano).');
  assert.equal(conv.termos.find((t) => t.tipo === 'cadastro').versao, 2);
});

/* ---------- área de atuação e entradas por link e por QR ---------- */
test('área de atuação: o filtro, a lista, a contagem e a planilha dão o mesmo total', async () => {
  const listas = await chamar('listas_cadastro', {}, null), base = JSON.parse(ler('exemplo/base.json')).pessoas.filter((p) => p.campanha_id === 'c-renata' && p.papel !== 'candidato');
  assert.ok(listas.filtra_segmento);
  const esperado = base.filter((p) => p.segmento === 'saude').length;
  const r = await total('pessoas_listar', { p_filtro: { segmento: 'saude' } });
  const pl = await total('planilha_pagina', { p_qual: 'pessoas', p_filtro: { segmento: 'saude' } });
  assert.deepEqual([r.total, pl.total, pl.linhas.every((l) => l.segmento === listas.segmentos.find((s) => s.chave === 'saude').nome)], [esperado, esperado, true]);
  await assert.rejects(total('pessoas_listar', { p_filtro: { segmento: 'nada' } }), recusa('filtro_invalido'));
});
test('convites: as entradas por link e por QR somam o total de cada convite', async () => {
  const canal = {};
  for (const p of (await total('planilha', { p_qual: 'pessoas' })).linhas) { const f = await total('pessoa_abrir', { p_pessoa: p.id }); canal[f.canal] = (canal[f.canal] || 0) + 1; }
  const links = await total('link_listar');
  for (const l of links) {
    assert.equal(l.por_link + l.por_qr, l.cadastros, l.slug);
    const d = await total('link_dias', { p_slug: l.slug, p_de: '2026-01-01', p_ate: '2026-12-06' });
    assert.deepEqual([d.por_link, d.por_qr], [l.por_link, l.por_qr], l.slug);
  }
  assert.ok(links.some((l) => l.por_qr > 0) && canal['QR do convite'] > 0);
});

/* ---------- população ---------- */
test('população: o ano e a fonte vêm da resposta, e nenhum está escrito na tela', async () => {
  const p = await total('populacao_listar', { p_uf: 'sp' });
  const soma = Object.values(p.municipios).reduce((s, n) => s + n, 0);
  assert.deepEqual([p.uf, Object.keys(p.municipios).length, soma], ['SP', 645, 46179008]);
  await assert.rejects(total('populacao_listar', { p_uf: 'XX' }), recusa('uf_invalida'));
  for (const f of ['mapa', 'geo', 'ajudas', 'rede-dados', 'planilhas']) assert.doesNotMatch(ler(`js/telas/${f}.js`), /Censo|estimativa do IBGE|população de 20\d\d/i, f);
});

/* ---------- cenários ---------- */
test('cenários: o valor em que ninguém mexeu continua "(valor de partida)" na planilha', async () => {
  const nomes = async (parametros) => (await linhasCenario([{ nome: 'X', tipo: 'aliancas', parametros }])).map((l) => l.informado);
  assert.deepEqual(await nomes({ taxas: {} }), ['Taxa do apoio forte (valor de partida)', 'Taxa do apoio médio (valor de partida)', 'Taxa do apoio fraco (valor de partida)']);
  assert.deepEqual(await nomes({ taxas: { forte: 25 } }), ['Taxa do apoio forte', 'Taxa do apoio médio (valor de partida)', 'Taxa do apoio fraco (valor de partida)']);
});
