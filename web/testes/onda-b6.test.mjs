// web/testes/onda-b6.test.mjs
// Só a própria área, frase da meta, dado de exemplo dentro da regra do cadastro e rede social sem rótulo vazio.
// Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../js/regras.js';

const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
const { chamar } = await import('../js/exemplo/servidor.js');
const { fraseDoRitmo } = await import('../js/telas/ritmo.js');
const ler = (nome) => JSON.parse(readFileSync(new URL(`../exemplo/${nome}`, import.meta.url), 'utf8'));
const B = ler('base.json'), G = ler('gestao.json'), LISTAS = ler('listas.json'), MUN = new Map(ler('municipios.json').map(([cod, , uf]) => [cod, uf]));

/* ---------- frase da meta ---------- */
const frase = (total, meta, entradas7, dias) => fraseDoRitmo({ total, meta, entradas7, dias });

test('noMesmoPeriodo: dia, semana ou mês, no 1º em que todas as contas chegam a 1', () => {
  const uma = (v, a = Math.ceil) => { const r = R.noMesmoPeriodo([[v, a]]); return [r.quantas[0], r.periodo]; };
  for (const [v, r] of [[2, [2, 'dia']], [1, [1, 'dia']], [0.13, [1, 'semana']], [40 / 298, [1, 'semana']], [1 / 7, [1, 'semana']], [0.5, [3.5, 'semana']], [0.1, [3, 'mês']], [1 / 30, [1, 'mês']], [1 / 300, [null, 'mês']]]) {
    assert.deepEqual(uma(v), r, String(v));
  }
  assert.deepEqual(uma(13 / 7, Math.floor), [1.8, 'dia']);
  // a menor conta escolhe o período das outras
  assert.deepEqual(R.noMesmoPeriodo([[10, Math.ceil], [3 / 7, Math.floor]]), { periodo: 'semana', quantas: [70, 3] });
  assert.deepEqual(R.noMesmoPeriodo([[1 / 300, Math.ceil], [1, Math.floor]]), { periodo: 'mês', quantas: [null, 30] });
});

test('frase da meta: cada caso, com o texto inteiro', () => {
  const casos = [
    // chega antes do prazo, no dia e depois dele
    [[160, 200, 99, 298], 'Até o prazo, precisa entrar 1 pessoa por semana. Entram 99 por semana. Neste ritmo, a rede chega à meta em 3 dias, antes do prazo.'],
    [[40, 100, 14, 30], 'Até o prazo, precisam entrar 2 pessoas por dia. Entram 2 por dia. Neste ritmo, a rede chega à meta em 30 dias, no dia do prazo.'],
    [[40, 100, 13, 30], 'Até o prazo, precisam entrar 14 pessoas por semana. Entram 13 por semana. Neste ritmo, a rede chega à meta em 33 dias, 3 dias depois do prazo. Para chegar no prazo, falta mais 1 pessoa por semana.'],
    [[0, 300, 3, 30], 'Até o prazo, precisam entrar 70 pessoas por semana. Entram 3 por semana. Neste ritmo, a rede chega à meta em 700 dias, 670 dias depois do prazo. Para chegar no prazo, faltam mais 67 pessoas por semana.'],
    // 0 entrada em 7 dias
    [[0, 1000, 0, 10], 'Até o prazo, precisam entrar 100 pessoas por dia. Ninguém entrou nos últimos 7 dias. Neste ritmo, a rede não chega à meta.'],
    // prazo hoje
    [[95, 100, 70, 0], 'O prazo é hoje. Entram 10 por dia. Neste ritmo, a rede chega à meta hoje.'],
    [[0, 40, 99, 0], 'O prazo é hoje. Entram 14,1 por dia. Neste ritmo, a rede chega à meta 3 dias depois do prazo.'],
    // prazo vencido
    [[1, 2, 1, -25], 'O prazo passou. No ritmo dos últimos 7 dias, a rede chega à meta em 7 dias.'],
    [[1, 2, 0, -25], 'O prazo passou. Ninguém entrou nos últimos 7 dias.'],
    // meta batida, passada, sem prazo, sem meta e banco que não manda o dado: vazia, a tela fica como antes
    [[9, 9, 7, 3], ''], [[12, 9, 7, 3], ''], [[1, 9, 7, null], ''], [[1, null, 7, 3], ''], [[1, 9, undefined, 3], ''], [[1, 9, 7, undefined], ''],
  ];
  for (const [entrada, texto] of casos) assert.equal(frase(...entrada), texto, entrada.join());
});

test('frase da meta: em toda a faixa, cada número 1 vez, sem "0," e com as contas de acordo', () => {
  const numero = (t) => Number(t.replaceAll('.', '').replace(',', '.')), DIAS = { dia: 1, semana: 7, mês: 30 };
  let n = 0;
  for (let falta = 1; falta < 400; falta += 7) for (let dias = -2; dias < 420; dias += dias < 40 ? 1 : 17) for (let entradas7 = 0; entradas7 < 90; entradas7 += 4) {
    const f = frase(100, 100 + falta, entradas7, dias);
    n++;
    assert.doesNotMatch(f, /\b0,|\b0 |NaN|undefined|Infinity|--|—/, f);
    const partes = f.split('. ');
    assert.equal(new Set(partes).size, partes.length, f);
    assert.ok(new Set(f.match(/por (dia|semana|mês)/g)).size <= 1, `1 unidade só: ${f}`);
    if (dias < 0 || !entradas7) continue;
    const dia = Math.ceil((falta * 7) / entradas7), chega = entradas7 * Math.max(1, dias) >= falta * 7;
    if (chega) assert.match(f, dias === 0 ? /meta hoje\.$/ : new RegExp(`em ${dia} dias?, (antes do|no dia do) prazo\\.$`), f);
    else {
      // 1.000 dias ou mais saem com o ponto de milhar
      const m = f.match(/meta (?:em ([\d.]+) dias?, )?([\d.]+) dias? depois do prazo/);
      assert.deepEqual([m[1] && numero(m[1]), numero(m[2])], [dias ? dia : undefined, dia - dias], f);
    }
    if (dias < 1) continue;
    const a = f.match(/entrar (?:([\d.,]+) pessoas? por (dia|semana|mês)|menos de 1)/), b = f.match(/Entram? ([\d.,]+) por (dia|semana|mês)/);
    if (chega && a[1] && a[2] === b[2]) assert.ok(numero(a[1]) <= numero(b[1]), f);
    // o que falta somado ao que entra leva ao prazo, com a folga da casa arredondada
    const mais = f.match(/faltam? mais ([\d.,]+) pessoas? por (dia|semana|mês)/);
    if (mais) assert.ok(numero(mais[1]) / DIAS[mais[2]] + entradas7 / 7 >= falta / dias - 1e-9, f);
  }
  assert.ok(n > 10000, String(n));
});

test('Hoje e Metas usam a mesma frase, e nenhuma refaz a conta', () => {
  for (const tela of ['inicio', 'metas']) {
    const t = readFileSync(new URL(`../js/telas/${tela}.js`, import.meta.url), 'utf8');
    assert.match(t, /fraseDoRitmo\(\{ total, meta, entradas7, dias \}\)|fraseDoRitmo\(\{[^}]*entradas7[^}]*\}\)/, tela);
    assert.doesNotMatch(t, /entradas_?7d? *\/ *7/, tela);
  }
});

/* ---------- dado de exemplo dentro da regra do cadastro ---------- */
test('modo exemplo: cada dado de cada pessoa passa na regra do cadastro real, e já sai como o banco grava', () => {
  const hoje = new Date(B.agora), erros = [], quantos = {};
  const vale = (quem, campo, r, gravado) => { quantos[campo] = (quantos[campo] || 0) + 1; if (r.erro || r.valor !== gravado) erros.push(`${quem} ${campo} ${gravado}: ${r.erro || `sairia ${r.valor}`}`); };
  const municipio = (quem, cod, uf) => { if (!MUN.has(cod) || (uf && MUN.get(cod) !== uf)) erros.push(`${quem} município ${cod} ${uf}`); };
  // campo novo no dado de exemplo precisa entrar neste teste
  const CONHECIDOS = new Set(['id', 'nome', 'papel', 'indicado_por', 'nivel', 'municipio_cod', 'entrada_em', 'situacao', 'campanha_id', 'uf', 'celular', 'slug', 'canal', 'link_slug', 'email', 'segmento', 'redes', 'consentimentos', 'contatos', 'removido_em']);
  const celulares = new Set();
  for (const p of B.pessoas) {
    assert.deepEqual(Object.keys(p).filter((k) => !CONHECIDOS.has(k)), [], `${p.id}: campo sem regra neste teste`);
    vale(p.id, 'nome', R.normNome(p.nome), p.nome);
    municipio(p.id, p.municipio_cod, p.uf);
    if (p.celular) { vale(p.id, 'celular', R.normCelular('BR', p.celular, LISTAS), p.celular); assert.ok(!celulares.has(p.campanha_id + p.celular), `${p.id}: celular repetido`); celulares.add(p.campanha_id + p.celular); }
    if (p.email != null) vale(p.id, 'e-mail', R.normEmail(p.email), p.email);
    if (p.slug != null) vale(p.id, 'link', R.normSlug(p.slug), p.slug);
    if (p.segmento != null) assert.ok(LISTAS.segmentos.some((s) => s.chave === p.segmento), `${p.id}: ${p.segmento}`);
    for (const r of p.redes) {
      vale(p.id, r.rede, R.normRede(r.rede, r.identificador, LISTAS), r.identificador);
      const x = R.normRede(r.rede, r.identificador, LISTAS);
      assert.ok(x.rotulo && /^https:\/\//.test(x.link), `${p.id} ${r.rede}: sem texto ou sem link`);
    }
    assert.equal(new Set(p.redes.map((r) => r.rede)).size, p.redes.length, `${p.id}: rede repetida`);
  }
  for (const l of B.links) vale(`link ${l.slug}`, 'link', R.normSlug(l.slug), l.slug);
  for (const c of [...B.contas, ...G.contas]) vale(`conta ${c.email}`, 'e-mail', R.normEmail(c.email), c.email);
  for (const m of [...B.membros, ...G.membros, ...G.membros_solo]) vale(m.id, 'e-mail', R.normEmail(m.conta), m.conta);
  for (const x of G.pedidos_acesso) if (x.email) vale(x.id, 'e-mail', R.normEmail(x.email), x.email);
  for (const c of [...B.campanhas, ...G.candidaturas_extra]) {
    vale(c.id, 'nome', R.normNome(c.nome), c.nome); vale(c.id, 'link', R.normSlug(c.slug), c.slug);
    if (c.municipio_cod) municipio(c.id, c.municipio_cod, c.ufs[0]);
  }
  for (const o of B.organizacoes) vale(o.id, 'link', R.normSlug(o.slug), o.slug);
  for (const [dono, n] of [...Object.entries(G.nomes_exibicao.pessoas), ...Object.entries(G.nomes_exibicao.contas)]) vale(dono, 'nome que aparece', R.normNomeExibicao(n), n);
  for (const p of [...G.perfis, ...G.perfis_solo]) vale(p.id, 'perfil', R.NOME_PERFIL.norm(p.nome), p.nome);
  for (const r of B.regioes) { vale(r.id, 'região', R.NOME_REGIAO.norm(r.nome), r.nome); r.municipios.forEach((m) => municipio(r.id, m)); }
  for (const a of G.aliados) if (a.municipio_cod) municipio(a.id, a.municipio_cod);
  assert.deepEqual(erros, []);
  assert.ok(quantos.nome >= 200 && quantos.celular >= 200 && quantos.facebook >= 10 && quantos.x >= 10 && quantos.instagram >= 10 && quantos.tiktok >= 10, JSON.stringify(quantos));
});

test('ficha: rede social sem conta para mostrar não vira linha, e o bloco some quando não há nenhuma', () => {
  const t = readFileSync(new URL('../js/telas/ficha.js', import.meta.url), 'utf8');
  assert.match(t, /const redes = \(p\.redes \|\| \[\]\)\.filter\(\(r\) => String\(r\.exibir \?\? ''\)\.trim\(\)\);\s+if \(redes\.length\) \{/);
  assert.doesNotMatch(t, /p\.redes\.map/);
});

/* ---------- só a própria área ---------- */
test('Liderança no modo exemplo: nenhuma resposta tem pessoa de fora da rede dela', async () => {
  const conta = 'lideranca@exemplo.com.br', acesso = 'm-lider-c1', eu = B.membros.find((m) => m.id === acesso).pessoa_id;
  const c = (nome, args) => chamar(nome, { p_acesso: acesso, ...args }, `exemplo:${conta}`);
  const porId = new Map(B.pessoas.map((p) => [p.id, p])), dentro = (p) => { for (let q = p; q; q = porId.get(q.indicado_por)) if (q.id === eu) return true; return false; };
  const fora = B.pessoas.filter((p) => !dentro(p)), minhas = B.pessoas.filter((p) => dentro(p) && p.id !== eu);
  assert.ok(fora.length > 50 && minhas.length > 20);
  const textos = (v, r = []) => { if (typeof v === 'string') r.push(v); else if (v && typeof v === 'object') Object.values(v).forEach((x) => textos(x, r)); return r; };
  // o link com o nome da candidatura não é de pessoa
  const proibido = new Set(fora.flatMap((p) => [p.id, p.celular, p.slug, ...(p.papel === 'candidato' ? [] : [p.nome])]).filter(Boolean));
  const olhar = async (rotulo, pedido) => { const r = await pedido; assert.deepEqual(textos(r).filter((x) => proibido.has(x)), [], rotulo); return r; };
  await olhar('inicio', c('inicio'));
  await olhar('liderancas_listar', c('liderancas_listar', {}));
  await olhar('link_listar', c('link_listar', {}));
  for (const p_qual of ['pessoas', 'liderancas']) { await olhar(p_qual, c('planilha', { p_qual, p_filtro: {} })); await olhar(p_qual, c('planilha_pagina', { p_qual, p_filtro: {} })); }
  const lista = await olhar('pessoas_listar', c('pessoas_listar', { p_filtro: {} }));
  assert.equal(lista.total, minhas.length);
  assert.equal((await olhar('raiz', c('rede_abrir', {}))).pessoa.indicado_por, undefined);
  for (const p of minhas) {
    const f = await olhar(`ficha ${p.id}`, c('pessoa_abrir', { p_pessoa: p.id }));
    assert.equal(f.trilha[0].id, eu, 'o caminho começa na própria Liderança');
    assert.equal(f.trilha.at(-1).id, p.indicado_por);
    await olhar(`árvore ${p.id}`, c('rede_abrir', { p_pessoa: p.id }));
  }
  await olhar('planilha das marcadas', c('pessoa_acao', { p_ids: minhas.map((p) => p.id), p_acao: 'baixar_planilha' }));
  // quem vê a rede inteira recebe o mesmo de antes
  const f = await chamar('pessoa_abrir', { p_acesso: 'm-total-c1', p_pessoa: minhas[0].id }, 'exemplo:total@exemplo.com.br');
  assert.ok(f.fonte_inicial && porId.get(f.trilha[0].id).papel === 'candidato');
});
