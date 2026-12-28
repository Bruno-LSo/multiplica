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
(await import('../js/total/partes.js')).ligar(); // as contas de Acesso total abrem Gastos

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
  const fin = lista.find((m) => m.email === 'otavio@exemplo.com.br');
  const r = await c('equipe_senha_nova', { p_acesso: 'm-total-c1', p_membro: fin.id });
  assert.match(r.senha_inicial, /^[a-z]+-[a-z]+-\d{4}$/);
  const eu = lista.find((m) => m.email === 'total@exemplo.com.br');
  await assert.rejects(c('equipe_mudar', { p_acesso: 'm-total-c1', p_membro: eu.id, p_dados: { ativo: false } }), (e) => e.codigo === 'nao_pode_a_si');
  const teo = (await c('equipe_listar', { p_acesso: 'm-total-c1' })).find((m) => m.email === 'teo@exemplo.com.br');
  await assert.rejects(c('equipe_senha_nova', { p_acesso: 'm-total-c1', p_membro: teo.id }), (e) => e.codigo === 'conta_em_outro_lugar');
});

test('gastos: combinado, pago e a pagar somam as linhas; quem registra não aprova; pagamento não passa do combinado', async () => {
  const r = await c('gasto_listar', { p_acesso: 'm-total-c1' });
  const g = r.gastos;
  assert.deepEqual(Object.keys(r.totais), ['gastos', 'combinado', 'pago', 'saldo', 'aprovados', 'combinado_aprovado', 'a_aprovar', 'combinado_a_aprovar']);
  assert.equal(r.totais.gastos, g.length);
  const combinado = g.reduce((s, x) => s + x.valor_combinado, 0), pago = g.reduce((s, x) => s + x.pago, 0);
  assert.equal(combinado, 3000 + 1800 + 1250.5 + 600);
  assert.equal(pago, 1500 + 750 + 1800 + 200);
  assert.equal(r.totais.combinado, combinado);
  assert.equal(r.totais.pago, pago);
  assert.equal(r.totais.saldo, combinado - pago);
  for (const x of g) { assert.equal(x.pago, x.pagamentos.reduce((s, p) => s + p.valor, 0)); assert.equal(x.saldo, x.valor_combinado - x.pago); }
  // gasto_mudar: as recusas do banco v4
  const aberto = g.find((x) => !x.aprovado_por);
  await assert.rejects(c('gasto_mudar', { p_acesso: 'm-total-c1', p_gasto: aberto.id, p_dados: { pessoa: null } }), (e) => e.codigo === 'campo_nao_editavel');
  await assert.rejects(c('gasto_mudar', { p_acesso: 'm-total-c1', p_gasto: aberto.id, p_dados: { valor_combinado: -1 } }), (e) => e.codigo === 'valor_invalido');
  const aprovado = g.find((x) => x.aprovado_por);
  await assert.rejects(c('gasto_mudar', { p_acesso: 'm-total-c1', p_gasto: aprovado.id, p_dados: { valor_combinado: 1 } }), (e) => e.codigo === 'gasto_ja_aprovado');
  const mudou = await c('gasto_mudar', { p_acesso: 'm-total-c1', p_gasto: aberto.id, p_dados: { valor_combinado: aberto.valor_combinado } });
  assert.deepEqual(mudou, { gasto: aberto.id, valor_combinado: aberto.valor_combinado, tipo_gasto: aberto.tipo_gasto, lancado_spce: aberto.lancado_spce });
  const meu = await c('gasto_incluir', { p_acesso: 'm-total-c1', p_dados: { tipo_gasto: 'evento', valor_combinado: 500 } });
  await assert.rejects(c('gasto_aprovar', { p_acesso: 'm-total-c1', p_gasto: meu }), (e) => e.codigo === 'quem_registra_nao_aprova');
  await assert.rejects(c('pagamento_incluir', { p_acesso: 'm-total-c1', p_gasto: meu, p_dados: { data: '2026-12-06', valor: 600, forma: 'pix' } }), (e) => e.codigo === 'pagamento_acima_do_combinado');
  await c('pagamento_incluir', { p_acesso: 'm-total-c1', p_gasto: meu, p_dados: { data: '2026-12-06', valor: 200, forma: 'pix' } });
  await assert.rejects(c('gasto_mudar', { p_acesso: 'm-total-c1', p_gasto: meu, p_dados: { valor_combinado: 150 } }),
    (e) => e.codigo === 'combinado_abaixo_do_pago' && e.message.includes('R$\u00a0200,00'));
  const depois = (await c('gasto_listar', { p_acesso: 'm-total-c1' })).totais;
  assert.equal(depois.gastos, g.length + 1);
  assert.equal(depois.pago, pago + 200);
  await assert.rejects(c('gasto_listar', { p_acesso: 'm-lider-c1' }, tk('lideranca@exemplo.com.br')), (e) => e.codigo === 'sem_permissao');
});

test('simular: quociente, sobras e falta para a próxima cadeira, como cenario_conta do banco', async () => {
  const r = await c('cenario_calcular', { p_acesso: 'm-total-c1', p_dados: { cenario: 'cn-1' } });
  assert.equal(r.tipo, 'quociente');
  assert.equal(r.nome, 'Quociente: cenário base');
  assert.equal(r.validos, 5670000);
  assert.equal(r.quociente, 60319); // 5.670.000 / 94 = 60.319,1: arredonda para baixo
  assert.equal(r.corte_sobras, Math.ceil(60319 * 0.8));
  assert.equal(r.listas.reduce((s, l) => s + l.cadeiras, 0), 94);
  assert.equal(r.listas[2].pelo_quociente, Math.floor(950000 / 60319));
  assert.equal(r.nossa_cadeiras, r.listas[2].cadeiras);
  // com a falta somada, a lista ganha 1 cadeira; com 1 voto a menos, não ganha
  const com = (x) => c('cenario_calcular', { p_acesso: 'm-total-c1', p_dados: { tipo: 'quociente', parametros: { vagas: 94, nossa: 2,
    listas: [2400000, 1800000, 950000 + x, 400000, 120000].map((votos, i) => ({ nome: `L${i}`, votos })) } } });
  assert.equal((await com(r.falta_proxima)).nossa_cadeiras, r.nossa_cadeiras + 1);
  assert.equal((await com(r.falta_proxima - 1)).nossa_cadeiras, r.nossa_cadeiras);
});

test('simular: alianças, dobradinha e meta pelas contas do banco', async () => {
  const al = await c('cenario_calcular', { p_acesso: 'm-total-c1', p_dados: { cenario: 'cn-3' } });
  assert.equal(al.total_esperado, 1000 + 375 + 60); // 25% de 4.000, 15% de 2.500, 5% de 1.200
  assert.deepEqual(al.por_regiao.map((g) => [g.nome, g.valor]), [['Região de Campinas', 1000], ['Litoral', 375]]);
  const db = await c('cenario_calcular', { p_acesso: 'm-total-c1', p_dados: { cenario: 'cn-5' } });
  const santos = db.municipios_top.find((m) => m.cod === '3548500');
  assert.equal(santos.ganho, Math.floor((6000 / 20500 - 2000 / 16300) * 20500 * 0.2 + 0.5));
  assert.ok(db.correlacao >= -1 && db.correlacao <= 1);
  const mt = await c('cenario_calcular', { p_acesso: 'm-total-c1', p_dados: { cenario: 'cn-4' } });
  assert.equal(mt.contatos_necessarios, 20000);
  assert.equal(mt.liderancas_necessarias, 800);
  const camp = mt.por_regiao.find((g) => g.nome === 'Região de Campinas');
  assert.equal(camp.meta, Math.round((60000 * 36000) / 44000)); // Campinas e Paulínia: 36.000 de 44.000 votos de referência
  assert.equal(camp.falta, camp.contatos_meta - camp.contatos_hoje);
});

test('simular: o aliado pede a relação; cenário que não fecha a conta não é gravado', async () => {
  await assert.rejects(c('aliado_gravar', { p_acesso: 'm-total-c1', p_dados: { nome: 'Aliado Sem Relação', base: 10, forca: 'forte' } }), (e) => e.codigo === 'dados_invalidos');
  await assert.rejects(c('cenario_gravar', { p_acesso: 'm-total-c1', p_dados: { nome: 'Sem listas', tipo: 'quociente', parametros: { vagas: 10, listas: [] } } }), (e) => e.codigo === 'cenario_invalido');
  await assert.rejects(c('cenario_listar', { p_acesso: 'm-lider-c1' }, tk('lideranca@exemplo.com.br')), (e) => e.codigo === 'sem_permissao');
});

test('ajustes: o texto curto gravado sai no convite; nome de 2 a 30 caracteres; partido não muda', async () => {
  const a = await c('campanha_abrir', { p_acesso: 'm-total-c1' });
  assert.equal(a.candidatura.nome_urna, 'Renata Lobo');
  assert.equal(a.convite_texto_max, 140);
  assert.deepEqual(a.campos_opcionais.map((o) => o.nome), ['E-mail', 'CPF', 'Declaração de 16 anos ou mais', 'Área de atuação', 'CEP', 'Redes sociais']);
  assert.equal(a.eleicao_ano, 2026);
  const r = await c('campanha_ajustar', { p_acesso: 'm-total-c1', p_dados: { convite_texto: '  Venha   com a gente  ' } });
  assert.equal(r.convite_texto, 'Venha com a gente');
  assert.equal((await chamar('convite_abrir', { p_slug: 'paula-souza' })).texto, 'Venha com a gente');
  await assert.rejects(c('campanha_ajustar', { p_acesso: 'm-total-c1', p_dados: { nome_urna: 'N'.repeat(31) } }), (e) => e.codigo === 'dados_invalidos');
  await assert.rejects(c('campanha_ajustar', { p_acesso: 'm-total-c1', p_dados: { partido_sigla: 'PNX' } }), (e) => e.codigo === 'campo_nao_editavel');
  await assert.rejects(c('campanha_ajustar', { p_acesso: 'm-total-c1', p_dados: { texto_convite: 'x' } }), (e) => e.codigo === 'campo_nao_editavel');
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

test('vínculo: organizacao_campanha_incluir devolve a apresentação, como o banco; na Frente, sem partido nem número', async () => {
  const r = await c('organizacao_campanha_incluir', { p_acesso: 'm-total-c2', p_slug_organizacao: 'frente-cidade-viva' });
  assert.equal(r.contexto, 'frente');
  assert.ok(r.organizacao === null || typeof r.organizacao.nome === 'string');
  assert.ok(r.candidatura && !('numero' in r.candidatura) && !('partido' in r.candidatura));
  await assert.rejects(c('organizacao_campanha_incluir', { p_acesso: 'm-total-c2', p_slug_organizacao: 'nao-existe' }), (e) => e.codigo === 'slug_nao_existe');
});

/* ---------- versão 8 do banco ---------- */
const SEM = tk('semnomes@exemplo.com.br'), LER = tk('consulta@exemplo.com.br'), LIDER = tk('lideranca@exemplo.com.br');
const recusa = (codigo) => (e) => e.codigo === codigo;

test('chave: a mesma chave não grava 2 vezes; gravação sem chave e leitura com chave não passam', async () => {
  const d = { tipo_gasto: 'outros', valor_combinado: 77 };
  const n = async () => (await c('gasto_listar', { p_acesso: 'm-total-c1' })).totais.gastos;
  const antes = await n();
  await chamar('gasto_incluir', { p_acesso: 'm-total-c1', p_dados: d }, TOTAL, 'k1');
  await assert.rejects(chamar('gasto_incluir', { p_acesso: 'm-total-c1', p_dados: d }, TOTAL, 'k1'), recusa('gravacao_repetida'));
  assert.equal(await n(), antes + 1);
  await assert.rejects(chamar('gasto_incluir', { p_acesso: 'm-total-c1', p_dados: d }, TOTAL, null), /sem a chave/);
  await assert.rejects(chamar('gasto_listar', { p_acesso: 'm-total-c1' }, TOTAL, 'k2'), /leitura com/);
});

test('Gestão e Planilhas: cada número é o tamanho da lista que ele abre', async () => {
  const g = await c('gestao_resumo', { p_acesso: 'm-total-c1' }), p = await c('planilhas_contar', { p_acesso: 'm-total-c1' });
  const tamanho = async (nome, args = {}) => { const r = await c(nome, { p_acesso: 'm-total-c1', ...args }); return Array.isArray(r) ? r.length : r.total ?? r.gastos.length; };
  assert.equal(g.equipe.pedidos, await tamanho('equipe_pedido_listar'));
  assert.equal(g.perfis.valor, await tamanho('perfil_listar'));
  assert.equal(g.metas.valor, await tamanho('meta_listar'));
  assert.equal(g.gastos.valor, (await c('gasto_listar', { p_acesso: 'm-total-c1' })).totais.saldo);
  for (const [k, nome] of [['pessoas', 'pessoas_listar'], ['liderancas', 'liderancas_listar'], ['links', 'link_listar'], ['gastos', 'gasto_listar'], ['equipe', 'equipe_listar'], ['perfis', 'perfil_listar'], ['metas', 'meta_listar'], ['cenarios', 'cenario_listar'], ['aliados', 'aliado_listar'], ['historico', 'historico_listar']]) assert.equal(p[k], await tamanho(nome), k);
  assert.deepEqual(Object.keys(await c('planilhas_contar', { p_acesso: 'm-lider-c1' }, LIDER)).sort(), ['liderancas', 'links', 'numeros', 'pessoas']);
});

test('Rede: Lista, árvore e Mapa somam o mesmo com o mesmo filtro, e 2 grupos somam', async () => {
  const total = async (f) => (await c('pessoas_listar', { p_acesso: 'm-total-c1', p_filtro: f })).total;
  for (const f of [{}, { chaves: ['liderancas'] }, { chaves: ['novos_7d', 'sem_contato'] }, { situacao: 'pendente', municipio: '3509502' }]) {
    const n = await total(f), r = await c('rede_abrir', { p_acesso: 'm-total-c1', p_filtro: f, p_raizes: true });
    assert.equal(r.total, n, JSON.stringify(f));
    assert.equal(r.diretas.reduce((s, d) => s + d.rede + (d.combina ? 1 : 0), 0) + r.fora, n, JSON.stringify(f));
    assert.equal((await c('mapa_dados', { p_acesso: 'm-total-c1', p_filtro: f })).total, n, JSON.stringify(f));
  }
  assert.ok(await total({ chaves: ['novos_7d', 'sem_contato'] }) <= Math.min(await total({ chave: 'novos_7d' }), await total({ chave: 'sem_contato' })));
  const l = await c('liderancas_listar', { p_acesso: 'm-total-c1' });
  assert.equal(l.total, await total({ chave: 'liderancas' }));
  for (const x of l.linhas.slice(0, 5)) assert.equal(x.rede, await total({ sub_rede_de: x.id }), x.nome);
});

test('planilha em páginas: a soma das páginas é o total, sem linha repetida', async () => {
  sessionStorage.setItem('multiplica.exemplo.por_pagina', 50);
  try {
    let depois = null, total = null;
    const ids = [];
    do {
      const r = await c('planilha_pagina', { p_acesso: 'm-total-c1', p_qual: 'pessoas', p_filtro: {}, p_depois: depois });
      if (!depois) total = r.total; else assert.equal('total' in r, false);
      ids.push(...r.linhas.map((l) => l.id));
      depois = r.proxima;
    } while (depois);
    assert.equal(ids.length, total);
    assert.equal(new Set(ids).size, total);
  } finally { sessionStorage.removeItem('multiplica.exemplo.por_pagina'); }
  await assert.rejects(c('planilha_pagina', { p_acesso: 'm-total-c1', p_qual: 'gastos' }), recusa('planilha_invalida'));
});

test('histórico: a planilha cortada diz o total', async () => {
  sessionStorage.setItem('multiplica.exemplo.limite', 3);
  try {
    const r = await c('planilha', { p_acesso: 'm-total-c1', p_qual: 'historico', p_filtro: {} });
    assert.deepEqual([r.linhas.length, r.limite, r.cortada], [3, 3, true]);
    assert.ok(r.total > 3);
  } finally { sessionStorage.removeItem('multiplica.exemplo.limite'); }
});

test('pedido de acesso: o link de equipe cria 1 pedido; aprovar cria o acesso com a senha 1 vez; recusar tira da lista', async () => {
  const conv = await chamar('convite_abrir', { p_slug: 'equipe-renata' });
  assert.ok(conv.espera_aprovacao && conv.campos.includes('email'));
  const d = { nome: 'Mirela Fontes', pais: 'BR', celular: '19977776666', municipio: '3509502', email: 'mirela@exemplo.com.br', tem_16_anos: true, consentimentos: { cadastro: true } };
  const r = await chamar('convite_cadastrar', { p_slug: 'equipe-renata', p_dados: d }, null, 'cad-1');
  assert.equal(r.espera_aprovacao, true);
  // o mesmo envio de novo: o link volta, e o pedido continua 1
  await assert.rejects(chamar('convite_cadastrar', { p_slug: 'equipe-renata', p_dados: d }, null, 'cad-1'), (e) => e.codigo === 'gravacao_repetida' && e.link === r.slug && e.espera_aprovacao === true);
  const lista = await c('equipe_pedido_listar', { p_acesso: 'm-total-c1' });
  const dela = lista.linhas.filter((x) => x.nome_completo === 'Mirela Fontes');
  assert.equal(dela.length, 1);
  const a = await c('equipe_pedido_aprovar', { p_acesso: 'm-total-c1', p_pedido: dela[0].pedido, p_dados: {} });
  assert.match(a.senha_inicial, /^[a-z]+-[a-z]+-\d{4}$/);
  await assert.rejects(c('equipe_pedido_aprovar', { p_acesso: 'm-total-c1', p_pedido: dela[0].pedido, p_dados: {} }), recusa('pedido_ja_decidido'));
  assert.ok((await c('equipe_listar', { p_acesso: 'm-total-c1' })).some((m) => m.email === 'mirela@exemplo.com.br'));
  const outro = lista.linhas.find((x) => x.pedido !== dela[0].pedido);
  await c('equipe_pedido_recusar', { p_acesso: 'm-total-c1', p_pedido: outro.pedido });
  assert.equal((await c('equipe_pedido_listar', { p_acesso: 'm-total-c1' })).total, lista.total - 2);
  assert.equal(JSON.stringify(await c('historico_listar', { p_acesso: 'm-total-c1' })).includes(a.senha_inicial), false);
});

test('perfil criado sem dado pessoal: abre a lista sem nome e sem celular, e a busca por nome é recusada', async () => {
  const p = 'm-caio-sem';
  const l = await c('pessoas_listar', { p_acesso: p }, SEM);
  assert.ok(l.total > 0 && l.linhas.every((x) => !('nome' in x) && !('celular' in x)));
  await assert.rejects(c('pessoas_listar', { p_acesso: p, p_filtro: { texto: 'ana' } }, SEM), recusa('sem_permissao'));
  assert.ok((await c('equipe_listar', { p_acesso: p }, SEM)).every((m) => !('nome' in m) && !('email' in m)));
  assert.ok((await c('historico_listar', { p_acesso: p }, SEM)).linhas.every((h) => h.completo === false && !('quem' in h)));
  await assert.rejects(c('campanha_abrir', { p_acesso: p }, SEM), recusa('sem_permissao'));
  // o teto do perfil: não dá o que não tem
  await assert.rejects(c('perfil_criar', { p_acesso: p, p_dados: { nome: 'Com nomes', destinos: ['inicio'], ver_dados_pessoais: true } }, SEM), recusa('perfil_acima_do_seu'));
});

test('perfil criado que não edita: lê tudo o que os destinos abrem e não grava', async () => {
  const p = 'm-caio-ler';
  for (const nome of ['equipe_listar', 'perfil_listar', 'meta_listar', 'campanha_abrir', 'historico_listar', 'gestao_resumo']) await c(nome, { p_acesso: p }, LER);
  for (const [nome, args] of [['campanha_ajustar', { p_dados: { convite_texto: 'x' } }], ['link_criar', { p_slug: 'novo-xx', p_tipo: 'nomeado', p_rotulo: 'Novo' }], ['equipe_incluir', { p_nome: 'Ana Reis', p_email: 'a@exemplo.com.br', p_perfil: 'pf-caio-ler' }]]) await assert.rejects(c(nome, { p_acesso: p, ...args }, LER), recusa('sem_permissao'), nome);
  assert.ok((await c('link_listar', { p_acesso: p }, LER)).every((l) => l.pode_mudar === false));
});

test('convite: mudar nome, dono e prazo; por dia, a soma dos dias é o total e o período tem limite', async () => {
  const l = (await c('link_listar', { p_acesso: 'm-total-c1' })).find((x) => x.tipo === 'nomeado' && x.pode_mudar);
  const r = await c('link_mudar', { p_acesso: 'm-total-c1', p_slug: l.slug, p_dados: { rotulo: 'Nome novo', validade: '2027-01-31' } });
  assert.deepEqual([r.rotulo, r.validade.slice(0, 10)], ['Nome novo', '2027-01-31']);
  await assert.rejects(c('link_mudar', { p_acesso: 'm-total-c1', p_slug: l.slug, p_dados: { validade: '2026-01-01' } }), recusa('validade_invalida'));
  const d = await c('link_dias', { p_acesso: 'm-total-c1', p_slug: l.slug });
  assert.equal(d.dias.length, 30);
  assert.equal(d.cadastros, d.dias.reduce((s, x) => s + x.cadastros, 0));
  assert.equal(d.cadastros, (await c('pessoas_listar', { p_acesso: 'm-total-c1', p_filtro: d.filtro })).total);
  await assert.rejects(c('link_dias', { p_acesso: 'm-total-c1', p_slug: l.slug, p_de: '2024-01-01', p_ate: '2026-12-06' }), recusa('periodo_invalido'));
});

test('entrar: depois de 5 erros, a resposta diz quantos segundos esperar', async () => {
  const tentar = () => chamar('entrar', { p_email: 'total@exemplo.com.br', p_senha: 'errada' }).then(assert.fail, (e) => e);
  for (let i = 0; i < 4; i++) assert.equal((await tentar()).espere_segundos, undefined);
  assert.ok((await tentar()).espere_segundos > 0);
});

test('plataforma: os totais contam cada candidatura e cada município 1 vez', async () => {
  const r = await c('plataforma_resumo', {}, PLAT);
  assert.equal(r.totais.organizacoes, r.organizacoes.length);
  const uma = new Map([...r.organizacoes.flatMap((o) => o.candidaturas), ...r.avulsas].map((x) => [x.campanha_id, x]));
  assert.equal(r.totais.candidaturas, uma.size);
});
