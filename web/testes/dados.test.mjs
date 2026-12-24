// web/testes/dados.test.mjs
// Camada de dados: mapa de erros, montagem das chamadas, nova tentativa e limite de tempo, filtros,
// textos de apresentação e o contrato de cada função contra as migrações do banco. Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MENSAGENS, mensagemDe, SESSAO_TERMINOU, GERAL, ErroDados, semResposta } from '../js/erros.js';
import { montarChamada, lerResposta, chamar } from '../js/rpc.js';
import { LEITURAS, REGISTRAM, ficouSemResposta, criarConferencia } from '../js/gravacao.js';
import { PARAMS, PUBLICAS, argumentos } from '../js/dados.js';
import * as F from '../js/telas/filtros.js';
import { textoQuemVe, linhaCandidatura, textoOrganizacao } from '../js/apresentacao.js';

const MIGRACOES = new URL('../../banco/migracoes/', import.meta.url);
const sql = readdirSync(MIGRACOES).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(new URL(f, MIGRACOES), 'utf8')).join('\n');

/* ---------- mapa de erros ---------- */
test('erros: todo código de erro das migrações tem mensagem de tela', () => {
  const codigos = [...new Set([...sql.matchAll(/(?:erro|falha)\('([a-z0-9_]+)'/g)].map((m) => m[1]))];
  const faltam = codigos.filter((c) => !(c in MENSAGENS));
  assert.ok(codigos.length >= 90, `só ${codigos.length} códigos`);
  assert.deepEqual(faltam, []);
});
test('erros: mensagem fixa em STE100: termina com ponto, sem exclamação, sem travessão', () => {
  for (const [k, m] of Object.entries(MENSAGENS)) {
    const t = typeof m === 'function' ? m('') : m;
    assert.match(t, /\.$/, k);
    assert.doesNotMatch(t, /[!\u2014\u2013]/, k);
  }
});
test('erros: código com dado do banco usa o texto do banco', () => {
  assert.equal(mensagemDe('ddd_invalido', 'O DDD 23 não existe. Confira o código da sua cidade.'), 'O DDD 23 não existe. Confira o código da sua cidade.');
  assert.equal(mensagemDe('ddd_invalido', ''), 'Este DDD não existe. Confira o código da sua cidade.');
});
test('erros: código fixo ignora o texto do banco', () => {
  assert.equal(mensagemDe('slug_em_uso', 'texto qualquer'), MENSAGENS.slug_em_uso);
});
test('erros: código desconhecido mostra o texto do banco, ou a mensagem geral', () => {
  assert.equal(mensagemDe('novo_codigo', 'Texto do banco.'), 'Texto do banco.');
  assert.equal(mensagemDe('novo_codigo'), GERAL);
});
test('erros: sessao_invalida e sem_login levam à entrada com "A sua sessão terminou. Entre de novo."', () => {
  assert.ok(SESSAO_TERMINOU.has('sessao_invalida') && SESSAO_TERMINOU.has('sem_login'));
  assert.equal(new ErroDados('sessao_invalida').message, 'A sua sessão terminou. Entre de novo.');
});

/* ---------- montagem das chamadas ---------- */
const base = { url: 'https://x.supabase.co/', chave: 'sb_publishable_teste', schema: 'multiplica' };
test('chamada: POST em /rest/v1/rpc/<função> com apikey e Content-Profile', () => {
  const c = montarChamada({ ...base, nome: 'convite_abrir', args: { p_slug: 'paula-souza' } });
  assert.equal(c.url, 'https://x.supabase.co/rest/v1/rpc/convite_abrir');
  assert.equal(c.opcoes.method, 'POST');
  assert.equal(c.opcoes.headers.apikey, 'sb_publishable_teste');
  assert.equal(c.opcoes.headers['Content-Profile'], 'multiplica');
  assert.equal(c.opcoes.body, '{"p_slug":"paula-souza"}');
});
test('chamada: sem sessão não manda x-multiplica-sessao nem Authorization', () => {
  const h = montarChamada({ ...base, nome: 'listas_cadastro' }).opcoes.headers;
  assert.equal(h['x-multiplica-sessao'], undefined);
  assert.equal(h.Authorization, undefined);
});
test('chamada: com sessão manda x-multiplica-sessao', () => {
  const h = montarChamada({ ...base, nome: 'inicio', args: { p_acesso: 'a' }, sessao: 'tok' }).opcoes.headers;
  assert.equal(h['x-multiplica-sessao'], 'tok');
});
test('argumentos: na ordem do banco, sem o que veio vazio (o banco usa o padrão)', () => {
  assert.deepEqual(argumentos('pessoas_listar', ['a1', { chave: 'novos_7d' }, undefined]), { p_acesso: 'a1', p_filtro: { chave: 'novos_7d' } });
  assert.deepEqual(argumentos('mapa_dados', ['a1', 'rede_total', null]), { p_acesso: 'a1', p_indicador: 'rede_total' });
  assert.deepEqual(argumentos('link_criar', ['a1', 'festa', 'nomeado', 'Festa', 'p1']), { p_acesso: 'a1', p_slug: 'festa', p_tipo: 'nomeado', p_rotulo: 'Festa', p_dono: 'p1' });
});

/* ---------- leitura da resposta ---------- */
const erroDe = (fn) => { try { fn(); } catch (e) { return e; } return null; };
test('resposta: função pública com ok false vira erro com o código e os extras', () => {
  const e = erroDe(() => lerResposta(200, { ok: false, erro: 'celular_ja_na_rede', mensagem: 'Já está.', link: 'paula-souza' }));
  assert.equal(e.codigo, 'celular_ja_na_rede');
  assert.equal(e.link, 'paula-souza');
  assert.equal(e.message, 'Já está.');
});
test('resposta: função com login, HTTP 400 P0001: message é o código e details o texto', () => {
  const e = erroDe(() => lerResposta(400, { code: 'P0001', message: 'fora_do_escopo', details: 'Esta pessoa não está na sua área.' }));
  assert.equal(e.codigo, 'fora_do_escopo');
});
test('resposta: 401, 403 e 42501 viram sessao_invalida', () => {
  assert.equal(erroDe(() => lerResposta(401, {})).codigo, 'sessao_invalida');
  assert.equal(erroDe(() => lerResposta(403, {})).codigo, 'sessao_invalida');
  assert.equal(erroDe(() => lerResposta(400, { code: '42501', message: 'permission denied for function inicio' })).codigo, 'sessao_invalida');
});
test('resposta: função que não existe no servidor e erro 5xx', () => {
  assert.equal(erroDe(() => lerResposta(404, { code: 'PGRST202' })).codigo, 'funcao_ausente');
  assert.equal(erroDe(() => lerResposta(503, null)).codigo, 'servidor');
});
test('resposta: sucesso passa direto', () => {
  assert.deepEqual(lerResposta(200, { ok: true, slug: 'x' }), { ok: true, slug: 'x' });
  assert.deepEqual(lerResposta(200, [1, 2]), [1, 2]);
});

/* ---------- nova tentativa e limite de tempo ---------- */
const resposta = (status, corpo) => ({ ok: status < 300, status, text: async () => JSON.stringify(corpo) });
const chamada = montarChamada({ ...base, nome: 'listas_cadastro' });
test('nova tentativa: falha de conexão 2 vezes e a 3ª responde', async () => {
  let n = 0;
  const r = await chamar(chamada, { leitura: true, esperas: [1, 2], fetchFn: async () => { n++; if (n < 3) throw new TypeError('Failed to fetch'); return resposta(200, { ok: true }); } });
  assert.equal(n, 3);
  assert.deepEqual(r, { ok: true });
});
test('nova tentativa: até 2; na 3ª falha devolve o erro de conexão', async () => {
  let n = 0;
  await assert.rejects(chamar(chamada, { leitura: true, esperas: [1, 2], fetchFn: async () => { n++; throw new TypeError('x'); } }), (e) => e.codigo === 'rede');
  assert.equal(n, 3);
});
test('nova tentativa: erro 5xx tenta de novo', async () => {
  let n = 0;
  await chamar(chamada, { leitura: true, esperas: [1, 2], fetchFn: async () => (++n === 1 ? resposta(502, null) : resposta(200, { ok: true })) });
  assert.equal(n, 2);
});
test('nova tentativa: erro de regra do banco não tenta de novo', async () => {
  let n = 0;
  await assert.rejects(chamar(chamada, { leitura: true, esperas: [1, 2], fetchFn: async () => { n++; return resposta(400, { code: 'P0001', message: 'sem_permissao' }); } }), (e) => e.codigo === 'sem_permissao');
  assert.equal(n, 1);
});
test('nova tentativa: espera crescente (400 ms e 1.200 ms por padrão)', async () => {
  const { ESPERAS_MS, LIMITE_MS } = await import('../js/rpc.js');
  assert.equal(ESPERAS_MS.length, 2);
  assert.ok(ESPERAS_MS[1] > ESPERAS_MS[0]);
  assert.equal(LIMITE_MS, 10000);
});
test('limite de tempo: resposta que não chega vira "tempo"', async () => {
  let n = 0;
  const parada = (_, { signal }) => { n++; return new Promise((_, falha) => signal.addEventListener('abort', () => falha(Object.assign(new Error('abort'), { name: 'AbortError' })))); };
  await assert.rejects(chamar(chamada, { leitura: true, limiteMs: 20, esperas: [1, 1], fetchFn: parada }), (e) => e.codigo === 'tempo' && e.message.includes('demorou'));
  assert.equal(n, 3);
});

/* ---------- gravação: 1 chamada só, e a repetição pedida pela pessoa não grava 2 vezes ---------- */
test('gravação: falha de rede, de tempo ou do servidor gera 1 chamada', async () => {
  for (const [nome, fetchFn, codigo] of [['rede', async () => { throw new TypeError('x'); }, 'rede'], ['5xx', async () => resposta(503, null), 'servidor'],
    ['tempo', (_, { signal }) => new Promise((_, f) => signal.addEventListener('abort', () => f(Object.assign(new Error('a'), { name: 'AbortError' })))), 'tempo']]) {
    let n = 0;
    await assert.rejects(chamar(montarChamada({ ...base, nome: 'gasto_incluir' }), { limiteMs: 20, esperas: [1, 1], fetchFn: (...a) => { n++; return fetchFn(...a); } }), (e) => e.codigo === codigo);
    assert.equal(n, 1, nome);
  }
});
test('gravação: a função que grava ou anota no Histórico não está na lista de leitura, e toda outra está', () => {
  // volatile não diz nada: desde a migração 30, a leitura com login também é volatile, para renovar a sessão. Vale o corpo.
  const corpo = (nome) => [...sql.matchAll(new RegExp(`create (?:or replace )?function multiplica\\.${nome}\\([\\s\\S]*?\\$(\\w*)\\$([\\s\\S]*?)\\$\\1\\$`, 'gi'))].at(-1)?.[2];
  const grava = /\b(insert into|delete from|update \w+( \w+)? set|auditar(_conta)?\(|senha_nova_gravar\()/i;
  for (const nome of Object.keys(PARAMS)) { assert.ok(corpo(nome), nome); assert.equal(LEITURAS.has(nome), !grava.test(corpo(nome)), nome); }
  for (const nome of [...LEITURAS, ...REGISTRAM]) assert.ok(nome in PARAMS, nome);
});
const gasto = { p_acesso: 'a', p_dados: { tipo_gasto: 'outros', pessoa: null, valor_combinado: 10 } };
const linha = (id) => ({ id, tipo_gasto: 'outros', pessoa_id: null, valor_combinado: 10, pagamentos: [] });
test('gravação sem resposta: a linha nova na lista conta como gravada; a igual e antiga, não', async () => {
  const c = criarConferencia();
  c.leu('gasto_listar', { p_acesso: 'a' }, { gastos: [linha('velho')] });
  assert.equal(await c.jaGravou('gasto_incluir', gasto, assert.fail), null); // primeiro envio: não lê nada
  c.falhou('gasto_incluir', gasto, Date.now());
  assert.equal(await c.jaGravou('gasto_incluir', gasto, async () => ({ gastos: [linha('velho')] })), null);
  assert.equal((await c.jaGravou('gasto_incluir', gasto, async () => ({ gastos: [linha('novo'), linha('velho')] }))).id, 'novo');
  c.terminou('gasto_incluir', gasto);
  assert.equal(await c.jaGravou('gasto_incluir', gasto, assert.fail), null);
});
test('gravação sem resposta e sem lista lida antes: não adivinha, pede para conferir', async () => {
  const c = criarConferencia();
  c.falhou('gasto_incluir', gasto, Date.now());
  await assert.rejects(c.jaGravou('gasto_incluir', gasto, async () => ({ gastos: [linha('x')] })), (e) => e.codigo === 'conferir_antes');
});
test('gravação sem resposta: contato conta pelo tipo, pelo resultado e pela hora', async () => {
  const c = criarConferencia(), a = { p_acesso: 'a', p_ids: ['p1'], p_acao: 'registrar_contato', p_valor: { tipo: 'visita', resultado: 'respondeu' } };
  c.falhou('pessoa_acao', a, Date.now());
  const com = (quando) => async () => ({ contatos: [{ ...a.p_valor, quando: new Date(quando).toISOString() }] });
  assert.equal(await c.jaGravou('pessoa_acao', a, com(Date.now() - 864e5)), null);
  assert.ok(await c.jaGravou('pessoa_acao', a, com(Date.now())));
});
test('gravação sem resposta: só a que grava ganha o aviso; planilha e leitura ficam com a mensagem da conexão', () => {
  const e = new ErroDados('rede');
  assert.ok(ficouSemResposta('gasto_incluir', {}, e) && ficouSemResposta('pessoa_acao', { p_acao: 'mudar_papel' }, e));
  assert.ok(!ficouSemResposta('planilha', {}, e) && !ficouSemResposta('inicio', {}, e) && !ficouSemResposta('pessoa_acao', { p_acao: 'baixar_planilha' }, e));
  assert.ok(!ficouSemResposta('gasto_incluir', {}, new ErroDados('sem_permissao')));
  const s = semResposta(e);
  assert.ok(s.incerta && s.codigo === 'rede' && /pode ter sido gravado/.test(s.message));
});

/* ---------- contrato contra as migrações ---------- */
// a última definição vale (a migração mais nova troca a assinatura)
const parametrosNoBanco = (nome) => {
  const m = [...sql.matchAll(new RegExp(`create or replace function multiplica\\.${nome}\\(([^)]*)\\)`, 'gi'))].at(-1);
  return m ? [...m[1].matchAll(/(p_[a-z_]+)/g)].map((x) => x[1]) : null;
};
test('contrato: cada função de dados.js tem o mesmo nome e os mesmos parâmetros nas migrações', () => {
  const diferentes = [];
  for (const [nome, params] of Object.entries(PARAMS)) {
    const banco = parametrosNoBanco(nome);
    if (JSON.stringify(banco) !== JSON.stringify(params)) diferentes.push(`${nome}: tela ${params} banco ${banco}`);
  }
  assert.deepEqual(diferentes, []);
});
test('contrato: as públicas da tela são as públicas do banco, mais entrar', () => {
  assert.deepEqual([...PUBLICAS].sort(), ['convite_abrir', 'convite_cadastrar', 'entrar', 'listas_cadastro', 'municipios_buscar', 'titular_pedir']);
});

/* ---------- filtros ---------- */
test('filtros: limpar tira vazio e campo desconhecido', () => {
  assert.deepEqual(F.limpar({ texto: ' ana ', municipio: '', papel: null, hack: 'x', situacao: 'pendente' }), { texto: 'ana', situacao: 'pendente' });
});
test('filtros: ida e volta pelo endereço', () => {
  const f = { texto: 'Ana Paula', municipio: '3509502', chave: 'novos_7d', rede: 'instagram' };
  const e = F.paraEndereco(f);
  assert.equal(e, 'busca=Ana+Paula&cidade=3509502&rede=instagram&grupo=novos_7d');
  assert.deepEqual(F.doEndereco(e), f);
});
test('filtros: endereço com parâmetro estranho é ignorado', () => {
  assert.deepEqual(F.doEndereco('cidade=1&x=2&papel='), { municipio: '1' });
});
test('filtros: rótulo do chip usa o nome que a tela sabe', () => {
  assert.equal(F.rotulo('municipio', '3509502', { municipio: { 3509502: 'Campinas' } }), 'Cidade: Campinas');
  assert.equal(F.rotulo('papel', 'lideranca'), 'Papel: Liderança');
  assert.equal(F.rotulo('situacao', 'pendente'), 'Celular: A confirmar');
  assert.equal(F.rotulo('texto', 'ana'), 'Nome ou celular: ana');
});
test('filtros: todo campo da tela é aceito pelo filtro do banco (filtro_validar)', () => {
  // a última definição de filtro_validar é a que vale (versão 4: entrada_de, entrada_ate, sub_rede_de)
  const m = [...sql.matchAll(/if k not in \(('chave'[^)]*)\)/g)].at(-1);
  const aceitos = [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  assert.ok(aceitos.includes('sub_rede_de'));
  assert.deepEqual(F.CAMPOS.map((c) => c.campo).filter((c) => !aceitos.includes(c)), []);
});

/* ---------- apresentação ---------- */
test('apresentação: Frente sem partido e sem número na linha da candidatura', () => {
  assert.equal(linhaCandidatura({ cargo: 'Vereador', municipio: 'Campinas' }), 'Vereador · Campinas');
  assert.equal(linhaCandidatura({ cargo: 'Deputada Estadual', ufs: ['SP'], numero: '99123', partido: { sigla: 'PEX' } }), 'Deputada Estadual · SP · 99123 · PEX');
});
test('apresentação: quem vê o cadastro, pelos 4 casos', () => {
  const c = { nome_urna: 'Renata Lobo' };
  assert.equal(textoQuemVe({ quem_ve: 'Pronto do banco.' }), 'Pronto do banco.');
  assert.equal(textoQuemVe({ apresentacao: { contexto: 'campanha', candidatura: c } }), 'Quem guarda e quem vê o seu cadastro: a candidatura de Renata Lobo.');
  assert.equal(textoQuemVe({ apresentacao: { contexto: 'partido', organizacao: { nome: 'Partido Exemplo' }, candidatura: c } }),
    'Quem guarda e quem vê o seu cadastro: a candidatura de Renata Lobo e o Partido Exemplo, que coordena a candidatura.');
  assert.equal(textoQuemVe({ apresentacao: { contexto: 'frente', organizacao: null, candidatura: c } }),
    'Quem guarda e quem vê o seu cadastro: a candidatura de Renata Lobo e a coordenação da candidatura.');
  assert.equal(textoOrganizacao({ contexto: 'frente', organizacao: { nome: 'Marta Quintela' } }), 'Com o apoio de Marta Quintela');
});
test('busca por nome: a recusa do banco vale como "não vê nomes"; outra falha continua falha', async () => {
  const { default: dados } = await import('../js/dados.js');
  const { buscarPessoas, semNomes } = await import('../js/telas/rede-dados.js');
  const original = dados.pessoas_listar;
  try {
    dados.pessoas_listar = async () => { throw new ErroDados('sem_permissao'); };
    const ctx = { acesso: 'a' };
    assert.equal(await semNomes(ctx, (await buscarPessoas(ctx, { texto: 'ana' })).linhas, true), true);
    await assert.rejects(buscarPessoas({ acesso: 'a' }, { uf: 'SP' }), (e) => e.codigo === 'sem_permissao');
    dados.pessoas_listar = async () => { throw new ErroDados('rede'); };
    await assert.rejects(buscarPessoas({ acesso: 'a' }, { texto: 'ana' }), (e) => e.codigo === 'rede');
  } finally { dados.pessoas_listar = original; }
});
