// web/testes/casca.test.mjs
// Regras puras da onda G1: destinos de cada perfil, endereços antigos, ações da busca, parte da meta por corte,
// previsão da meta, e onde podem morar cor e animação. Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { TELAS, ACOES, cascaDe as casca, abre, paiDe, lugarNovo, endereco, acoesDe, casa } from '../js/rotas-app.js';
import { parteDaMeta, previsaoDaMeta } from '../js/regras.js';
import { fPercentual } from '../js/formato.js';
import { iniciais } from '../js/util.js';
import { icone } from '../js/componentes/icones.js';
import { permissoesDe } from '../js/permissoes.js';
import { DESTINOS_ORGANIZACAO, destinosDaCandidatura } from '../js/telas/equipe.js';
import { ligar } from '../js/total/partes.js';
ligar(); // as telas de quem tem a permissão financeira

const WEB = new URL('../', import.meta.url);
const ler = (p) => readFileSync(new URL(p, WEB), 'utf8');
const arquivos = (pasta) => readdirSync(new URL(pasta, WEB)).flatMap((n) => { const p = `${pasta}${n}`; return statSync(new URL(p, WEB)).isDirectory() ? arquivos(`${p}/`) : [p]; });
const TOTAL = ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes'];

// a linha de meus_acessos de cada caso. Sem tipo, o perfil criado que vê dados e edita
const acesso = (destinos, perfil_tipo = 'personalizado', mais = {}) => ({ perfil_tipo, destinos, dado_pessoal: true, editar: true, mais: destinos.includes('gastos'), ...mais });
const cascaDe = (tipo, destinos, perfil, mais) => casca(tipo, destinos, permissoesDe(acesso(destinos, perfil, mais)));

test('casca: cada perfil recebe só o que os destinos do banco abrem', () => {
  const total = cascaDe('total', TOTAL, 'acesso_total');
  assert.deepEqual(total.barra, ['hoje', 'rede', 'convites', 'gestao']);
  assert.deepEqual(total.gestao, ['equipe', 'perfis', 'metas', 'simular', 'aliados', 'gastos', 'planilhas', 'historico', 'ajustes', 'frente']);
  assert.deepEqual(total.visoes.map((v) => v.chave), ['lista', 'rede', 'mapa']);
  assert.deepEqual(total.atalhos.map((v) => v.chave), ['liderancas', 'regioes', 'pedidos']);
  // o perfil criado com o destino Pessoas vê a fila de pedidos; Frente continua só do Acesso total
  const criado = cascaDe('total', TOTAL);
  assert.deepEqual(criado.atalhos.map((v) => v.chave), ['liderancas', 'regioes', 'pedidos']);
  assert.deepEqual(criado.gestao, ['equipe', 'perfis', 'metas', 'simular', 'aliados', 'gastos', 'planilhas', 'historico', 'ajustes']);
  assert.deepEqual(criado.negadas, ['frente']);
  const lider = cascaDe('lideranca', ['inicio', 'minha_rede', 'convites', 'planilhas'], 'lideranca');
  assert.deepEqual(lider.barra, ['hoje', 'rede', 'convites']);
  assert.deepEqual(lider.soltas, ['planilhas']);
  assert.deepEqual(lider.visoes.map((v) => v.chave), ['lista', 'rede']);
  assert.deepEqual(lider.atalhos.map((v) => v.chave), ['liderancas']);
  assert.deepEqual(cascaDe('total', ['inicio', 'gastos', 'planilhas']).barra, ['hoje', 'gestao']);
  assert.deepEqual(cascaDe('organizacao', ['candidaturas']).barra, ['candidaturas']); // só números: sem Gestão vazia
  assert.deepEqual(cascaDe('organizacao', ['candidaturas', 'convites', 'acessos', 'marca', 'historico']).gestao, ['acessos', 'perfis', 'marca', 'historico']);
  assert.deepEqual(cascaDe('plataforma', ['organizacoes', 'plataforma_acessos', 'plataforma_historico']).barra, ['organizacoes', 'gestao']);
});

test('casca: perfil criado abre na primeira tela que ele tem; sem tela, inicial fica vazia', () => {
  assert.equal(cascaDe('total', ['gastos']).inicial, 'gestao');
  assert.equal(cascaDe('total', ['mapa']).inicial, 'rede');
  assert.deepEqual(cascaDe('total', ['mapa']).visoes.map((v) => v.chave), ['mapa']);
  assert.deepEqual(cascaDe('total', ['mapa']).atalhos.map((v) => v.chave), ['regioes']);
  assert.equal(cascaDe('total', []).inicial, undefined);
});

test('casca: todo destino do banco que um perfil pode ter abre alguma tela', () => {
  for (const [d] of destinosDaCandidatura()) assert.ok(cascaDe('total', [d]).barra.length === 1, d);
  for (const [d] of DESTINOS_ORGANIZACAO) assert.ok(cascaDe('organizacao', [d]).barra.length === 1, d);
});

test('casca: tela de Gestão marca Gestão; Planilhas da Liderança marca Rede; toda tela tem ícone', () => {
  const total = cascaDe('total', TOTAL), lider = cascaDe('lideranca', ['inicio', 'minha_rede', 'convites', 'planilhas']);
  assert.equal(paiDe(total, 'gastos'), 'gestao');
  assert.equal(paiDe(total, 'planilhas'), 'gestao');
  assert.equal(paiDe(lider, 'planilhas'), 'rede');
  assert.equal(abre(lider, 'gastos'), false);
  for (const [k, t] of Object.entries(TELAS)) assert.notEqual(icone(t.icone || k), icone('nao-existe'), k);
});

test('endereços antigos: cada um vai ao lugar novo com os parâmetros', () => {
  const vai = (hash) => { const [k, q = ''] = hash.split('?'); return endereco(lugarNovo(k, new URLSearchParams(q))); };
  assert.equal(vai('inicio'), '#/hoje');
  assert.equal(vai('pessoas'), '#/rede');
  assert.equal(vai('pessoas?visao=lista&cidade=3509502&busca=Paula'), '#/rede?visao=lista&cidade=3509502&busca=Paula');
  assert.equal(vai('minha_rede?visao=rede&pessoa=p1'), '#/rede?visao=rede&rede_de=p1');
  assert.equal(vai('mapa'), '#/rede?visao=mapa');
  assert.equal(vai('mapa?visao=mapa&indicador=novos_7d'), '#/rede?visao=mapa&grupo=novos_7d');
  assert.equal(vai('mapa?indicador=por_mil'), '#/rede?indicador=por_mil&visao=mapa');
  assert.equal(vai('rede?visao=liderancas'), '#/rede?visao=lista&grupo=liderancas');
  assert.equal(vai('rede?visao=pedidos'), '#/rede?visao=lista&pedidos=1');
  assert.equal(vai('mapa?visao=regioes'), '#/rede?visao=mapa&regioes=1');
  for (const k of ['convites', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes', 'acessos', 'marca', 'candidaturas', 'organizacoes', 'plataforma_historico']) assert.equal(vai(k), `#/${k}`);
  assert.equal(vai('plataforma_acessos?alvo=o1'), '#/plataforma_acessos?alvo=o1');
});

test('busca: cada ação aponta para um botão que existe no código da tela', () => {
  const telas = [...arquivos('js/telas/'), ...arquivos('js/total/')].map(ler).join('\n').replaceAll('`criar-${tipo}`', "'criar-frente' 'criar-partido'");
  for (const a of ACOES.filter((x) => x.botao)) assert.ok(telas.includes(`data-acao="${a.botao}"`) || telas.includes(`'${a.botao}'`), a.nome);
});

test('busca: a ação só aparece para quem abre a tela', () => {
  const nomes = (tipo, destinos, perfil, mais) => acoesDe(cascaDe(tipo, destinos, perfil, mais), tipo, permissoesDe(acesso(destinos, perfil, mais))).map((a) => a.nome);
  assert.deepEqual(nomes('total', ['inicio', 'gastos', 'planilhas']), ['Incluir gasto', 'Baixar planilha']);
  // gasto pede só a permissão de gastos; convite pede a de editar
  assert.deepEqual(nomes('total', ['inicio', 'gastos', 'convites', 'planilhas'], 'personalizado', { editar: false }), ['Convidar pessoas', 'Incluir gasto', 'Baixar planilha']);
  assert.ok(!nomes('total', ['pessoas', 'mapa']).includes('Criar região'));
  assert.ok(!nomes('organizacao', ['candidaturas', 'convites']).includes('Nova candidatura'));
  assert.ok(nomes('organizacao', ['candidaturas'], 'acesso_total').includes('Nova candidatura'));
  assert.ok(!nomes('organizacao', ['candidaturas', 'convites'], 'acesso_total').includes('Criar convite'));
  // E-mails enviados: só o dono da plataforma
  assert.ok(nomes('plataforma', ['organizacoes', 'plataforma_acessos', 'plataforma_historico'], undefined).includes('E-mails enviados'));
  for (const [tipo, d, perfil] of [['total', TOTAL, 'acesso_total'], ['total', TOTAL], ['organizacao', ['candidaturas', 'convites', 'acessos', 'marca', 'historico'], 'acesso_total'], ['lideranca', ['inicio', 'minha_rede', 'convites', 'planilhas'], 'lideranca']]) assert.ok(!nomes(tipo, d, perfil).includes('E-mails enviados'), tipo);
});

test('busca: sem acento, sem ordem, todas as palavras', () => {
  assert.ok(casa('Criar região municípios', 'regiao criar'));
  assert.ok(!casa('Criar região', 'criar gasto'));
});

test('meta: 1 casa por corte, e 100 só quando a rede chega à meta', () => {
  assert.equal(parteDaMeta(161, 200), 80.5);
  assert.equal(parteDaMeta(1999, 2000), 99.9);
  assert.equal(parteDaMeta(99999, 100000), 99.9);
  assert.equal(parteDaMeta(2000, 2000), 100);
  assert.equal(parteDaMeta(2500, 2000), 100);
  assert.equal(parteDaMeta(0, 200), 0);
  assert.equal(parteDaMeta(5, null), 0);
  for (let meta = 1; meta <= 400; meta++) for (let n = 0; n < meta; n++) assert.ok(parteDaMeta(n, meta) < 100, `${n} de ${meta}`);
  assert.equal(fPercentual(80.5), '80,5%');
  assert.equal(fPercentual(100), '100,0%');
});

test('previsão: ritmo dos últimos 7 dias, arredondado para cima; sem entrada não há previsão', () => {
  assert.deepEqual(previsaoDaMeta({ total: 161, meta: 200, entradas7: 101 }), { dias: 3 });
  assert.deepEqual(previsaoDaMeta({ total: 199, meta: 200, entradas7: 700 }), { dias: 1 });
  assert.deepEqual(previsaoDaMeta({ total: 100, meta: 107, entradas7: 7 }), { dias: 7 });
  assert.equal(previsaoDaMeta({ total: 100, meta: 200, entradas7: 0 }), null);
  assert.equal(previsaoDaMeta({ total: 100, meta: 200 }), null);
  assert.equal(previsaoDaMeta({ total: 100, meta: null, entradas7: 5 }), null);
  assert.deepEqual(previsaoDaMeta({ total: 200, meta: 200, entradas7: 0 }), { atingida: true });
});

test('iniciais: primeira e última parte do nome', () => {
  assert.equal(iniciais('Raquel Quintana do Prado'), 'RP');
  assert.equal(iniciais('Tavinho'), 'T');
  assert.equal(iniciais(''), '');
});

test('visual: cor só em tokens.css; animação só em efeitos.js, fora o giro de espera', () => {
  for (const f of ['css/base.css', 'css/telas.css', 'css/app.css', 'css/aplicativo.css']) {
    const css = ler(f).replace(/\/\*[\s\S]*?\*\//g, '');
    const cores = (css.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) || []).filter((c) => c !== '#ffffff'); // o QR precisa de fundo branco nos 2 temas
    assert.deepEqual(cores, [], f);
    const quadros = [...css.matchAll(/@keyframes (\S+)/g)].map((m) => m[1]);
    assert.deepEqual(quadros, f === 'css/base.css' ? ['girar'] : [], f);
    for (const [, t] of css.matchAll(/transition(?:-property)?:([^;}]+)/g)) assert.ok(/none|transform|opacity/.test(t) && !/color|shadow|width|height|fill/.test(t), `${f}: ${t}`);
  }
  for (const f of arquivos('js/').filter((x) => x.endsWith('.js') && x !== 'js/efeitos.js')) assert.ok(!/\.animate\(|requestAnimationFrame\(passo/.test(ler(f)), f);
});

test('visual: nenhuma página chama fonte, script ou imagem de fora', () => {
  // og:url e og:image não são pedidos pela página: quem lê é quem monta a prévia do link. Só valem com o endereço próprio.
  const semPrevia = (t) => t.replace(/<meta property="og:(url|image)" content="https:\/\/multipliqueai\.com\.br\/[a-z./]*">/g, '');
  for (const f of ['app/app.html', 'app/entrar.html', 'app/sem-conexao.html', 'convite.html', 'css/aplicativo.css', 'css/tokens.css', 'css/base.css', 'css/telas.css', 'css/app.css']) assert.ok(!/https?:\/\//.test(semPrevia(ler(f))), f);
  assert.ok(!ler('css/tokens.css').includes('Geist Mono'));
});

/* ---------- permissões (web/js/permissoes.js) ---------- */
test('permissões: valem dado_pessoal, editar e os destinos; o nome do perfil não conta', () => {
  const de = (destinos, tipo, mais) => permissoesDe({ ...acesso(destinos, tipo, mais), perfil: 'Acesso total' });
  const total = de(TOTAL, 'acesso_total');
  assert.ok(total.tudo && total.verDados && total.criarConvite && total.atender && total.convitesDeEquipe);
  // perfil criado que edita: convite e pedido sim; papel, regiões e Frente não
  const criado = de(['pessoas', 'convites', 'equipe']);
  assert.ok(criado.criarConvite && criado.atender && criado.equipe && !criado.tudo && !criado.ajustes);
  // que não edita: abre as listas e não vê o botão
  const leitor = de(['pessoas', 'convites', 'equipe'], 'personalizado', { editar: false });
  assert.ok(leitor.pedidos && !leitor.atender && !leitor.criarConvite && !leitor.equipe && !leitor.contato);
  // Liderança: cria convite em nome próprio e registra contato, sem editar
  const lider = de(['inicio', 'minha_rede', 'convites'], 'lideranca', { editar: false });
  assert.ok(lider.criarConvite && lider.contato && !lider.convites && !lider.pedidos);
  assert.equal(de(['inicio'], 'personalizado', { dado_pessoal: false }).verDados, false);
});
test('permissões: mais, própria rede e região vêm de meus_acessos; sem a chave mais, nada de gastos', () => {
  const de = (destinos, mais, tipo = 'personalizado') => permissoesDe(acesso(destinos, tipo, mais));
  const tudo = ['pessoas', 'convites', 'equipe', 'ajustes', 'gastos'];
  const semChave = de(tudo, { mais: undefined }), tem = de(tudo, { mais: true });
  assert.deepEqual({ ...semChave, cabe: 0 }, { ...tem, mais: false, todosOsPerfis: false, cabe: 0 });
  assert.ok(tem.mais && tem.convites && tem.equipe);
  // preso: lê as mesmas telas e não grava no que vale para a candidatura inteira
  for (const preso of [{ so_propria_rede: true }, { preso_a_regiao: true }]) {
    const p = de(tudo, { mais: true, ...preso });
    assert.ok(p.pedidos && p.contato && !p.mais, 'lê e registra contato, sem gastos');
    assert.deepEqual([p.equipe, p.ajustes, p.atender, p.convites, p.convitesDeEquipe], Array(5).fill(false));
    // convite em nome próprio pede pessoa ligada: o perfil da própria rede sempre tem
    assert.equal(p.criarConvite, !!preso.so_propria_rede);
  }
  // destino Gastos sem a permissão de financeiro: o banco recusa, então a tela não aparece
  const sem = { mais: false };
  assert.equal(de(['gastos'], sem).mais, false);
  assert.ok(!cascaDe('total', ['inicio', 'gastos', 'planilhas'], 'personalizado', sem).gestao.includes('gastos'));
  assert.ok(cascaDe('total', ['inicio', 'gastos', 'planilhas']).gestao.includes('gastos'));
  // a chave antiga do banco, sozinha, não abre nada
  assert.equal(de(['gastos'], { mais: undefined, financeiro: true }).mais, false);
  // a permissão só o Acesso total dá: nem quem a tem repassa
  for (const x of [sem, { mais: true }]) assert.equal(de(['inicio', 'gastos'], x).cabe({ destinos: ['inicio'], financeiro: true }), false);
});
test('permissões: o teto do perfil é o de perfil_cabe', () => {
  const p = permissoesDe(acesso(['inicio', 'pessoas', 'gastos'], 'personalizado', { dado_pessoal: false }));
  const pf = (mais) => ({ tipo: 'personalizado', destinos: ['inicio'], ver_dados_pessoais: false, editar: true, financeiro: false, ...mais });
  assert.ok(p.cabe(pf()) && p.cabe(pf({ destinos: ['inicio', 'minha_rede'] })));
  for (const mais of [{ tipo: 'acesso_total' }, { ver_dados_pessoais: true }, { destinos: ['ajustes'] }]) assert.equal(p.cabe(pf(mais)), false, JSON.stringify(mais));
  assert.equal(permissoesDe(acesso(['inicio'])).cabe(pf({ financeiro: true })), false);
  assert.ok(permissoesDe(acesso(TOTAL, 'acesso_total')).cabe(pf({ tipo: 'acesso_total' })));
});
test('permissões: o tipo do perfil só é comparado em permissoes.js, e em app.js para escolher a barra da Liderança', () => {
  const achados = arquivos('js/').filter((f) => f.endsWith('.js') && !f.startsWith('js/exemplo/')).flatMap((f) => (ler(f).match(/perfil_tipo\s*[!=]==/g) || []).map(() => f));
  assert.deepEqual([...achados].sort(), ['js/app.js', ...Array(4).fill('js/permissoes.js')]);
});
