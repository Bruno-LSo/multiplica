// web/testes/onda-b7.test.mjs
// Onda B7 sem navegador. 1. O modo exemplo do perfil preso à região e do perfil criado que só vê a própria rede: cada leitura
// comparada com a conta refeita aqui, sobre as linhas cruas de base.json, sem usar nada do servidor de exemplo.
// 2. O Histórico do perfil restrito. 3. A planilha de cenários. Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
const { chamar } = await import('../js/exemplo/servidor.js');
const cru = (f) => JSON.parse(readFileSync(new URL(`../exemplo/${f}.json`, import.meta.url), 'utf8'));
const BASE = cru('base'), GESTAO = cru('gestao');
const TOTAL = 'exemplo:total@exemplo.com.br', REGIAO = 'exemplo:regiao@exemplo.com.br';
const TODOS = ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'planilhas', 'historico', 'ajustes', 'simular'];

/* ---------- a conta por outro caminho ---------- */
const gente = BASE.pessoas.filter((p) => p.campanha_id === 'c-renata' && !p.removido_em);
const pai = new Map(gente.map((p) => [p.id, p.indicado_por]));
const acima = (id) => { const l = []; for (let x = pai.get(id); x; x = pai.get(x)) l.push(x); return l; };
const cidades = new Set(BASE.regioes.find((r) => r.id === 'r-campinas').municipios);
const soma = (l) => l.reduce((s, x) => s + x, 0);
const lideranca = (p) => p.papel !== 'candidato' && (p.papel === 'lideranca' || gente.filter((f) => f.indicado_por === p.id).length >= 3);
// eu: a pessoa ligada ao acesso, que entra mesmo fora da região. alcança: quem o filtro da área deixa passar
const AREAS = {
  regiao: { token: REGIAO, acesso: 'm-reg', eu: 'c-renata-2', alcanca: (p) => cidades.has(p.municipio_cod) },
  rede: { token: 'exemplo:rede.b7@exemplo.com.br', eu: 'c-renata-1', alcanca: (p) => acima(p.id).includes('c-renata-1') },
};
const contada = (a) => gente.filter((p) => p.papel !== 'candidato' && a.alcanca(p));
const permitida = (a) => new Set([a.eu, ...gente.filter(a.alcanca).map((p) => p.id)]);

// os 2 perfis restritos com todas as telas: o de região muda; o da própria rede é criado pela equipe
async function preparar() {
  const total = (f, x) => chamar(f, { p_acesso: 'm-total-c1', ...x }, TOTAL);
  const d = { destinos: TODOS, ver_dados_pessoais: true, editar: true };
  const reg = await total('perfil_criar', { p_dados: { ...d, nome: 'Região da B7', preso_a_regiao: true } });
  await total('equipe_mudar', { p_membro: 'm-reg', p_dados: { perfil: reg.id ?? reg } });
  const rede = await total('perfil_criar', { p_dados: { ...d, nome: 'Rede da B7', so_propria_rede: true } });
  const conta = await total('equipe_incluir', { p_nome: 'Conta da Rede', p_email: 'rede.b7@exemplo.com.br', p_perfil: rede.id ?? rede });
  await total('equipe_mudar', { p_membro: conta.acesso, p_dados: { pessoa: 'c-renata-1' } });
  AREAS.rede.acesso = conta.acesso;
}
await preparar();
const ids = new Set(gente.map((p) => p.id)), slugs = new Map(BASE.links.filter((l) => l.dono_pessoa && l.campanha_id === 'c-renata').map((l) => [l.slug, l.dono_pessoa]));
const textos = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textos) : []);
// todo identificador, link, celular e nome de quem está fora da área, em qualquer campo da resposta
function deFora(a, resposta) {
  const ok = permitida(a), nomes = new Set(gente.filter((p) => ok.has(p.id)).map((p) => p.nome)), candidato = gente.find((p) => p.papel === 'candidato').nome;
  const marcas = new Map(gente.filter((p) => !ok.has(p.id)).flatMap((p) => [[p.celular, p.id], ...(nomes.has(p.nome) || p.nome === candidato ? [] : [[p.nome, p.id]])]));
  return textos(resposta).filter((v) => (ids.has(v) && !ok.has(v)) || (slugs.has(v) && !ok.has(slugs.get(v))) || marcas.has(v));
}

for (const [nome, a] of Object.entries(AREAS)) {
  const c = (f, x = {}) => chamar(f, { p_acesso: a.acesso, ...x }, a.token);
  const dela = contada(a), n = dela.length;

  test(`exemplo, ${nome}: a rede, a lista, as lideranças, o mapa, Hoje e as planilhas contam só a área`, async () => {
    assert.ok(n > 0 && n < contada({ alcanca: () => true }).length, `${n} pessoas na área`);
    const lista = [], total = (await c('pessoas_listar')).total;
    for (let p = 1; lista.length < total; p++) lista.push(...(await c('pessoas_listar', { p_pagina: p })).linhas);
    assert.deepEqual(lista.map((x) => x.id).sort(), dela.map((p) => p.id).sort(), 'lista');
    assert.deepEqual((await c('liderancas_listar')).linhas.map((x) => x.id).sort(), dela.filter(lideranca).map((p) => p.id).sort(), 'lideranças');
    const porCidade = {};
    for (const p of dela) (porCidade[p.municipio_cod] ||= []).push(p);
    const mapa = await c('mapa_dados');
    assert.deepEqual(Object.fromEntries(mapa.municipios.map((m) => [m.cod, m.valor])), Object.fromEntries(Object.entries(porCidade).map(([k, v]) => [k, v.length])), 'mapa');
    assert.equal(mapa.total, n);
    for (const r of await c('regiao_listar')) assert.equal(r.pessoas, dela.filter((p) => r.municipios.some((m) => m.cod === p.municipio_cod)).length, r.nome);
    const raizes = await c('rede_abrir', { p_filtro: {}, p_raizes: true });
    assert.equal(raizes.total, n, 'quem trouxe quem');
    assert.equal(soma(raizes.diretas.map((d) => d.rede + (d.combina ? 1 : 0))) + raizes.fora, n, 'os ramos somam o total');
    const hoje = await c('inicio'), v = Object.fromEntries(hoje.numeros.map((x) => [x.chave, x.valor]));
    assert.deepEqual([v.rede_total, v.confirmados, v.pendentes, v.liderancas, v.cidades, v.sem_contato],
      [n, dela.filter((p) => p.situacao === 'confirmado').length, dela.filter((p) => p.situacao === 'pendente').length, dela.filter(lideranca).length, Object.keys(porCidade).length, dela.filter((p) => !p.contatos.length).length], 'Hoje');
    assert.equal(hoje.meta, undefined, 'a meta da candidatura não é da área');
    assert.equal(v.pedidos_abertos, BASE.pedidos.filter((x) => x.campanha_id === 'c-renata' && !x.atendido_em && permitida(a).has(x.pessoa_id)).length, 'pedidos do titular');
    assert.equal((await c('titular_listar')).total, v.pedidos_abertos);
    const contar = await c('planilhas_contar');
    for (const [q, certo] of [['pessoas', dela], ['liderancas', dela.filter(lideranca)]]) {
      for (const f of ['planilha', 'planilha_pagina']) assert.deepEqual((await c(f, { p_qual: q, p_filtro: {} })).linhas.map((x) => x.id).sort(), certo.map((p) => p.id).sort(), `${f} ${q}`);
      assert.equal(contar[q], certo.length, q);
    }
  });

  test(`exemplo, ${nome}: a ficha e o ramo de cada pessoa param na área, e quem está fora é recusado`, async () => {
    for (const p of gente.filter((x) => permitida(a).has(x.id))) {
      const abaixo = dela.filter((x) => acima(x.id).includes(p.id)), diretas = gente.filter((x) => x.indicado_por === p.id && a.alcanca(x));
      const ficha = await c('pessoa_abrir', { p_pessoa: p.id }), ramo = await c('rede_abrir', { p_pessoa: p.id });
      assert.deepEqual([ficha.rede, ficha.diretas, ramo.numeros.rede, ramo.numeros.diretas, ramo.diretas.length], [abaixo.length, diretas.length, abaixo.length, diretas.length, diretas.length], p.id);
      const furo = acima(p.id).findIndex((x) => !permitida(a).has(x)); // a trilha não pula ninguém: para na 1ª pessoa de fora, como no banco
      assert.deepEqual([...ficha.trilha.map((x) => x.id)].reverse(), acima(p.id).slice(0, furo < 0 ? undefined : furo), `trilha de ${p.id}`);
    }
    for (const p of gente.filter((x) => !permitida(a).has(x.id))) await assert.rejects(c('pessoa_abrir', { p_pessoa: p.id }), (e) => e.codigo === 'fora_do_escopo', p.id);
  });

  test(`exemplo, ${nome}: nenhuma leitura traz identificador, link, celular ou nome de fora`, async () => {
    // ações do perfil que citam gente de fora, como a trilha guarda
    const longe = gente.find((p) => p.papel !== 'candidato' && !permitida(a).has(p.id)), slug = [...slugs].find(([, d]) => d === longe.id)[0];
    await c('planilha', { p_qual: 'pessoas', p_filtro: { sub_rede_de: longe.id } });
    await c('planilha', { p_qual: 'pessoas', p_filtro: { link: slug } });
    let lidas = 0;
    const leituras = [...['inicio', 'pessoas_listar', 'liderancas_listar', 'link_listar', 'mapa_dados', 'regiao_listar', 'meta_listar', 'equipe_listar', 'equipe_pedido_listar', 'titular_listar', 'gestao_resumo', 'planilhas_contar', 'campanha_abrir', 'aliado_listar', 'cenario_listar', 'historico_listar', 'rede_abrir'].map((f) => [f, {}]),
      ...['pessoas', 'liderancas', 'links', 'equipe', 'historico'].map((q) => ['planilha', { p_qual: q }]), ...[...permitida(a)].flatMap((p) => [['pessoa_abrir', { p_pessoa: p }], ['rede_abrir', { p_pessoa: p }]])];
    for (const [f, x] of leituras) { assert.deepEqual(deFora(a, await c(f, x)), [], `${f} ${JSON.stringify(x)}`); lidas++; }
    assert.equal(lidas, 22 + 2 * permitida(a).size);
    const h = (await c('historico_listar')).linhas.filter((l) => l.fora_da_area);
    assert.equal(h.length, 2, 'as 2 ações continuam na lista');
    assert.ok(h.every((l) => l.fora_da_area === 1 && JSON.stringify(l.detalhe).includes('Pessoa de fora da sua área')));
    // a varredura acha: a mesma leitura do Acesso total traz gente de fora
    assert.ok(deFora(a, await chamar('pessoas_listar', { p_acesso: 'm-total-c1' }, TOTAL)).length > 0);
  });

  test(`exemplo, ${nome}: números, equipe, metas e planilhas dizem o mesmo que a lista que abrem`, async () => {
    const g = await c('gestao_resumo'), p = await c('planilhas_contar'), equipe = await c('equipe_listar'), metas = await c('meta_listar');
    assert.deepEqual([g.equipe.valor, p.equipe, g.metas.valor, p.metas, g.equipe.pedidos], [equipe.filter((m) => m.ativo).length, equipe.length, metas.length, metas.length, (await c('equipe_pedido_listar')).total]);
    assert.ok(equipe.some((m) => m.id === a.acesso) && equipe.length < (await chamar('equipe_listar', { p_acesso: 'm-total-c1' }, TOTAL)).length);
    assert.ok(metas.every((m) => m.alvo_tipo === 'pessoa'));
    assert.equal((await c('historico_listar')).total, p.historico);
    assert.ok((await c('historico_listar')).linhas.every((l) => `exemplo:${l.quem}` === a.token), 'só as ações dele');
  });
}

test('exemplo: a rede inteira continua inteira', async () => {
  const n = contada({ alcanca: () => true }).length;
  assert.equal((await chamar('pessoas_listar', { p_acesso: 'm-total-c1' }, TOTAL)).total, n);
  assert.equal((await chamar('mapa_dados', { p_acesso: 'm-total-c1' }, TOTAL)).total, n);
});

/* ---------- Histórico: a frase ---------- */
test('histórico: a linha diz quantas pessoas estão fora da área, 1 vez, e nada muda sem o campo do banco', async () => {
  const { fraseHistorico: frase } = await import('../js/telas/historico.js');
  const l = { nome: 'Equipe', acao: 'pessoa_registrar_contato', alvo_tipo: 'pessoa', detalhe: { pessoas: ['x'] } };
  assert.equal(frase(l), 'Equipe registrou um contato.');
  assert.equal(frase({ ...l, fora_da_area: 1 }), 'Equipe registrou um contato: pessoa de fora da sua área.');
  assert.equal(frase({ ...l, fora_da_area: 2 }), 'Equipe registrou um contato: 2 pessoas de fora da sua área.');
  assert.equal(frase({ nome: 'Equipe', acao: 'link_mudar', alvo_tipo: 'link', alvo_id: 'Pessoa de fora da sua área', detalhe: {}, fora_da_area: 1 }), 'Equipe mudou um convite: pessoa de fora da sua área.');
  // o banco com 66 migrações manda o termo antigo: a tela escreve o de hoje
  assert.equal(frase({ nome: 'Equipe', acao: 'link_mudar', alvo_tipo: 'link', alvo_id: 'pessoa fora da sua área', detalhe: {}, fora_da_area: 1 }), 'Equipe mudou um convite: pessoa de fora da sua área.');
  assert.equal(frase({ nome: 'Equipe', acao: 'planilha', alvo_id: 'cenarios', detalhe: { linhas: 1 } }), 'Equipe baixou a planilha de cenários, com 1 cenário.');
  assert.equal(frase({ nome: 'Equipe', acao: 'planilha', alvo_id: 'metas', detalhe: { linhas: 5 } }), 'Equipe baixou a planilha de metas, com 5 linhas.');
});

/* ---------- planilha de cenários ---------- */
test('cenários: cada número gravado vira 1 linha, com a soma igual à dos parâmetros e a fonte', async () => {
  const { linhasCenario, COLUNAS_CENARIO } = await import('../js/telas/simular.js');
  const cs = GESTAO.cenarios.map((x) => (x.id === 'cn-1' ? { ...x, parametros: { ...x.parametros, fonte: 'TSE 2022' } } : x)), linhas = await linhasCenario(cs);
  // soma todo número dos parâmetros, menos o índice da lista própria: outro caminho, sem conhecer os tipos
  const numeros = (v, k) => (typeof v === 'number' ? (k === 'nossa' ? [] : [v]) : v && typeof v === 'object' ? Object.entries(v).flatMap(([q, x]) => numeros(x, q)) : []);
  for (const x of cs) {
    const dela = linhas.filter((l) => l.cenario === x.nome), certo = x.tipo === 'aliancas' ? [25, 15, 5] : numeros(x.parametros);
    assert.deepEqual([dela.length, soma(dela.map((l) => l.valor))], [certo.length, soma(certo)], x.nome);
    assert.ok(dela.every((l) => l.fonte === (x.id === 'cn-1' ? 'TSE 2022' : 'não informada') && l.medida && l.informado));
  }
  assert.deepEqual(linhas.filter((l) => l.informado === 'Votos da sua lista').map((l) => l.onde), ['Partido C', 'Partido C']);
  assert.ok(linhas.filter((l) => l.cod).every((l) => / - SP$/.test(l.onde)));
  assert.ok(COLUNAS_CENARIO.every((c) => !/_|parametro/i.test(c.nome)));
  assert.deepEqual(await linhasCenario([]), []);
  // banco sem os parâmetros não derruba a planilha
  assert.equal((await linhasCenario([{ nome: 'Sem números', tipo: 'aliancas' }])).length, 3);
});

test('cenários: 645 cidades cabem na planilha, 1 número por célula', async () => {
  const { linhasCenario } = await import('../js/telas/simular.js');
  const sp = JSON.parse(readFileSync(new URL('../dados/geo/SP.json', import.meta.url), 'utf8')).features.map((f) => f.id);
  const l = await linhasCenario([{ nome: 'Dobradinha', tipo: 'dobradinha', parametros: { municipios: sp.map((cod) => ({ cod, nossos: 1, parceiro: 2, eleitores: 3 })) } }]);
  assert.equal(l.length, 1 + 3 * 645);
  assert.ok(l.every((x) => Object.values(x).every((v) => String(v ?? '').length < 200)));
});
