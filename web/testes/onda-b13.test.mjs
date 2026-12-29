// web/testes/onda-b13.test.mjs
// Onda B13, sem navegador: título da criação, rede social com 1 @ só, casas da legenda, nome de perfil sem repetição, perfil
// que o acesso não vê, dados do exemplo e o pé fixo de toda janela com formulário.
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
globalThis.localStorage = globalThis.sessionStorage;
globalThis.location = { origin: 'https://multipliqueai.com.br', search: '' };
const WEB = fileURLToPath(new URL('../', import.meta.url));
const ler = (f) => readFileSync(join(WEB, f), 'utf8');
globalThis.fetch = async (u) => new Response(readFileSync(fileURLToPath(u)));
const { chamar } = await import('../js/exemplo/servidor.js');
const { normRede, tituloCriado } = await import('../js/regras.js');
const { fTaxas } = await import('../js/formato.js');
const { faixas } = await import('../js/telas/geo.js');
const { permissoesDe } = await import('../js/permissoes.js');
const { comPerfilVisto, esconderPerfis, opcoesDePerfil, PERFIL_CRIADO } = await import('../js/perfil-visto.js');

const BASE = JSON.parse(ler('exemplo/base.json')), GESTAO = JSON.parse(ler('exemplo/gestao.json')), LISTAS = JSON.parse(ler('exemplo/listas.json'));
const erroDe = async (p) => { try { await p; return ''; } catch (e) { return e.codigo; } };
const token = async (email) => (await chamar('entrar', { p_email: email, p_senha: 'exemplo-2026' })).token;

test('título da criação: o tipo não repete quando o nome já começa por ele', () => {
  for (const [tipo, nome, texto] of [['frente', 'Amostra', 'Frente Amostra criada'], ['frente', 'Frente Amostra', 'Frente Amostra criada'], ['frente', 'FRENTE Amostra', 'FRENTE Amostra criada'],
    ['frente', 'Frentista Unida', 'Frente Frentista Unida criada'], ['partido', 'Partido Amostra', 'Partido Amostra criado'], ['partido', 'Amostra', 'Partido Amostra criado'],
    ['candidatura', 'Ana Amostra', 'Candidatura de Ana Amostra criada'], ['candidatura', 'Candidatura Coletiva', 'Candidatura Coletiva criada'], ['candidatura', 'candidatura', 'candidatura criada']]) {
    assert.equal(tituloCriado(tipo, nome), texto);
  }
});

test('rede social: com 0, 1 ou mais @, grava igual e mostra 1 só', () => {
  for (const v of ['maria.silva', '@maria.silva', '@@maria.silva', '@@@Maria.Silva']) {
    const r = normRede('instagram', v, LISTAS);
    assert.deepEqual([r.valor, r.rotulo], ['maria.silva', '@maria.silva'], v);
  }
  assert.ok(normRede('instagram', '@@', LISTAS).erro);
});

test('legenda da taxa: as 5 faixas saem com o mesmo número de casas, e nenhuma começa e termina igual', () => {
  for (const max of [0.0031, 0.017, 0.4, 0.99, 3.4, 12.3, 87.65]) {
    const fx = faixas([max / 3, max]), f = fTaxas(fx[0][1]), textos = fx.map((x) => x.map(f));
    assert.equal(new Set(textos.flat().map((t) => t.split(',')[1].length)).size, 1, `${max}: ${textos}`);
    for (const [a, b] of textos) assert.notEqual(a, b, `${max}: ${textos}`);
  }
});

test('exemplo: o cargo e o ano de cada candidatura existem juntos', () => {
  for (const c of [...BASE.campanhas, ...GESTAO.candidaturas_extra]) {
    const municipal = /^(Prefeit|Vereador)/.test(c.cargo);
    assert.equal(c.eleicao_ano % 4, municipal ? 0 : 2, `${c.nome_urna}: ${c.cargo}, ${c.eleicao_ano}`);
  }
});

test('exemplo, "Ver por dia": o link da campanha tem movimento nos últimos 30 dias, e o período nunca passa do total', async () => {
  const t = await token('total@exemplo.com.br'), a = 'm-total-c1';
  for (const l of (await chamar('link_listar', { p_acesso: a }, t)).filter((x) => x.visitas)) {
    const r = await chamar('link_dias', { p_acesso: a, p_slug: l.slug }, t);
    assert.ok(r.visitas <= l.visitas && r.cadastros <= l.cadastros && r.visitas === r.dias.reduce((s, d) => s + d.visitas, 0), l.slug);
    if (l.slug === 'renata-lobo') assert.ok(r.visitas > 0, 'link da campanha');
    // o período inteiro fecha com o total do cartão
    const tudo = await chamar('link_dias', { p_acesso: a, p_slug: l.slug, p_de: '2026-08-01', p_ate: '2026-12-06' }, t);
    assert.deepEqual([tudo.visitas, tudo.cadastros], [l.visitas, l.cadastros], l.slug);
  }
});

test('perfil: nome repetido é recusado sem contar maiúscula, acento e espaço, ao criar e ao mudar', async () => {
  const t = await token('total@exemplo.com.br'), a = 'm-total-c1', d = { destinos: ['inicio'] };
  const criar = (nome) => chamar('perfil_criar', { p_acesso: a, p_dados: { nome, ...d } }, t);
  await criar('Coordenação de Rua');
  const outro = await criar('Apoio de Rua');
  for (const nome of ['Coordenação de Rua', 'coordenacao de rua', '  COORDENAÇÃO  de Rua ', 'acesso total']) {
    assert.equal(await erroDe(criar(nome)), 'perfil_repetido', nome);
    assert.equal(await erroDe(chamar('perfil_mudar', { p_acesso: a, p_perfil: outro, p_dados: { nome } }, t)), 'perfil_repetido', nome);
  }
  await chamar('perfil_mudar', { p_acesso: a, p_perfil: outro, p_dados: { nome: 'APOIO de Rua' } }, t); // a escrita do próprio nome muda
});

test('perfil que o acesso não vê: o texto é o mesmo de todo perfil criado acima dele', async () => {
  const linhas = [{ perfil: 'Acesso total' }, { perfil: 'Liderança' }, { perfil: 'Outro perfil' }, { perfil: 'Comunicação' }, { perfil: 'Região' }, {}];
  const ctx = (x) => ({ acesso: 'a', pode: permissoesDe({ perfil_tipo: 'personalizado', editar: true, destinos: ['inicio', 'equipe'], ...x }) });
  const perfis = [{ nome: 'Comunicação', tipo: 'personalizado', destinos: ['inicio', 'mapa'] }, { nome: 'Região', tipo: 'personalizado', destinos: ['inicio'] }];
  const vistos = await comPerfilVisto(ctx({}), linhas, perfis);
  assert.deepEqual(vistos.map((l) => l.perfil), ['Acesso total', 'Liderança', PERFIL_CRIADO, PERFIL_CRIADO, 'Região', undefined]);
  assert.deepEqual(opcoesDePerfil(vistos.slice(0, 5)).map(([v]) => v), ['Acesso total', 'Liderança', PERFIL_CRIADO, 'Região']);
  assert.equal(await comPerfilVisto({ acesso: 'a', pode: permissoesDe({ perfil_tipo: 'acesso_total' }) }, linhas, perfis), linhas); // o Acesso total vê todos
  assert.ok(esconderPerfis(linhas).every((l) => !['Outro perfil', 'Comunicação', 'Região'].includes(l.perfil))); // a plataforma
});

test('candidatura criada pela organização nasce com o "Link da campanha", e o convite dela recebe cadastro', async () => {
  const t = await token('frente@exemplo.com.br'), acesso = (await chamar('meus_acessos', {}, t)).find((x) => x.tipo === 'organizacao').acesso;
  const r = await chamar('organizacao_candidatura_criar', { p_acesso: acesso, p_dados: { nome: 'Pessoa da Prova', nome_urna: 'Prova Treze', cargo: 'depest', ufs: ['SP'], slug: 'prova-treze' }, p_admin_nome: 'Nina Prova', p_admin_email: 'nina13@exemplo.com.br' }, t);
  const { token: novo } = await chamar('entrar', { p_email: 'nina13@exemplo.com.br', p_senha: r.senha_inicial });
  const links = await chamar('link_listar', { p_acesso: r.acesso }, novo);
  assert.deepEqual(links.map((l) => [l.slug, l.tipo, l.rotulo, l.ativo]), [['prova-treze', 'nomeado', 'Link da campanha', true]]);
  assert.equal((await chamar('convite_abrir', { p_slug: 'prova-treze' })).ok, true);
  const c = await chamar('convite_cadastrar', { p_slug: 'prova-treze', p_dados: { nome: 'Joana Prova Treze', pais: 'BR', celular: '19987650013', municipio: '3509502', consentimentos: { cadastro: true } } });
  assert.equal(c.ok, true, JSON.stringify(c));
  assert.equal((await chamar('link_listar', { p_acesso: r.acesso }, novo)).find((l) => l.slug === 'prova-treze').cadastros, 1);
});

test('gastos: o mesmo termo na planilha, na janela e no formulário', () => {
  const partes = ler('js/total/partes.js'), gastos = ler('js/total/gastos.js');
  assert.match(partes, /ROTULO_SPCE = 'Lançado na prestação de contas \(SPCE\)'/);
  assert.match(partes, /campo: 'lancado_spce', nome: ROTULO_SPCE/);
  assert.equal(gastos.split('${esc(ROTULO_SPCE)}').length - 1, 2);
  assert.doesNotMatch(partes + gastos, /Lançado no SPCE|Não lançado/);
});

test('toda janela com botão de enviar tem o pé fixo: o erro e o botão não rolam', () => {
  const pasta = (p) => readdirSync(join(WEB, p), { withFileTypes: true }).flatMap((n) => (n.isDirectory() ? pasta(`${p}/${n.name}`) : [`${p}/${n.name}`]));
  // sem pé: páginas inteiras (Ajustes e Marca), o período do convite por dia e a busca, com o botão ao lado do campo
  const LIVRES = { 'js/telas/organizacao.js': ['Gravar a marca'], 'js/telas/convites.js': ['Ver o período'] };
  for (const f of [...pasta('js/telas'), ...pasta('js/total')]) {
    const t = ler(f);
    if (!t.includes('abrirJanela(')) continue;
    for (const m of t.matchAll(/type="submit" class="bt[^"]*">([^<]*)</g)) {
      if (LIVRES[f]?.includes(m[1])) continue;
      const antes = t.slice(0, m.index), linha = antes.slice(antes.lastIndexOf('\n'));
      assert.ok(/pe-janela|PeJanela\(/.test(linha) || /PeJanela\(erro, (ok|acoes)\)|Passos\(form/.test(t), `${f}: ${m[1]}`);
    }
  }
  assert.match(ler('css/base.css'), /\.janela-corpo \.pe-janela \{ position: sticky; bottom: 0;/);
});
