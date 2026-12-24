// web/testes/rede.test.mjs
// Tela Rede (onda G2A): o estado no endereço, o que cada visão aceita como filtro, as medidas do mapa e as planilhas com
// proteção contra fórmula. Confere também as contas contra o servidor de exemplo. Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CAMPOS } from '../js/telas/filtros.js';
import { TOQUES, normalizar, lerEstado, escreverEstado, motivo, naoAceitos, indicadorDoMapa, comFiltro, temFiltro } from '../js/telas/rede-estado.js';
import { PESSOAS, LIDERANCAS } from '../js/telas/planilha-pessoas.js';
import { VISOES } from '../js/rotas-app.js';
import { montarCsv } from '../js/csv.js';

const ler = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const vai = (estado) => lerEstado(escreverEstado(estado), VISOES);

test('estado: vai para o endereço e volta igual, com cada filtro e cada visão', () => {
  for (const { chave: visao } of VISOES) {
    for (const c of CAMPOS) {
      const st = { visao, filtro: { [c.campo]: c.campo === 'chave' ? 'liderancas' : 'x1' }, pedidos: false, porMil: visao === 'mapa' };
      assert.deepEqual(vai(st), st, `${visao} ${c.campo}`);
    }
  }
  const fila = { visao: 'lista', filtro: {}, pedidos: true, porMil: false };
  assert.deepEqual(vai(fila), fila);
});

test('estado: a mesma conta escrita de 1 jeito só', () => {
  assert.deepEqual(normalizar({ chave: 'pendentes' }), { situacao: 'pendente' });
  assert.deepEqual(normalizar({ chave: 'confirmados', situacao: 'confirmado' }), { situacao: 'confirmado' });
  // os 2 juntos e diferentes: ninguém está nos 2. O filtro fica como veio, para o banco dizer 0.
  assert.deepEqual(normalizar({ chave: 'confirmados', situacao: 'pendente' }), { chave: 'confirmados', situacao: 'pendente' });
  assert.deepEqual(normalizar({ chave: 'rede_total', municipio: '1' }), { municipio: '1' });
});

test('estado: ligar um filtro sai da fila de pedidos; 2 grupos não somam, o novo entra no lugar', () => {
  const fila = { visao: 'lista', filtro: {}, pedidos: true, porMil: false };
  assert.deepEqual(comFiltro(fila, 'municipio', '1'), { visao: 'lista', filtro: { municipio: '1' }, pedidos: false, porMil: false });
  const lideres = comFiltro({ ...fila, pedidos: false }, 'chave', 'liderancas');
  assert.deepEqual(comFiltro(lideres, 'chave', 'sem_contato').filtro, { chave: 'sem_contato' });
  assert.equal(temFiltro(comFiltro(lideres, 'chave', '')), false);
  assert.equal(temFiltro(fila), true);
});

test('visões: a Lista aceita tudo; a árvore recusa 1 campo e a fila; o mapa aceita grupo ou situação, e cidade', () => {
  const st = (filtro, pedidos = false) => ({ filtro, pedidos });
  for (const c of CAMPOS) {
    assert.equal(motivo('lista', c.campo), '', c.campo);
    assert.equal(!!motivo('rede', c.campo), c.campo === 'indicado_por', c.campo);
    assert.equal(!!motivo('mapa', c.campo), !['chave', 'situacao', 'municipio'].includes(c.campo), c.campo);
  }
  assert.ok(motivo('rede', 'pedidos') && motivo('mapa', 'pedidos') && !motivo('lista', 'pedidos'));
  assert.deepEqual(naoAceitos('mapa', st({ chave: 'liderancas', municipio: '1' })), []);
  assert.deepEqual(naoAceitos('mapa', st({ situacao: 'pendente', municipio: '1' })), []);
  assert.deepEqual(naoAceitos('mapa', st({ chave: 'liderancas', situacao: 'pendente' })), ['situacao']);
  assert.deepEqual(naoAceitos('mapa', st({ texto: 'ana', papel: 'apoiador', municipio: '1' })), ['texto', 'papel']);
  assert.deepEqual(naoAceitos('mapa', st({}, true)), ['pedidos']);
  assert.deepEqual(naoAceitos('rede', st({ indicado_por: 'p1', texto: 'ana' })), ['indicado_por']);
  for (const t of TOQUES) assert.equal(motivo('mapa', t.campo, {}), '', t.nome);
});

test('mapa: o indicador conta as mesmas pessoas do filtro, e existe no banco', () => {
  assert.equal(indicadorDoMapa({}), 'rede_total');
  assert.equal(indicadorDoMapa({ situacao: 'pendente' }), 'pendentes');
  assert.equal(indicadorDoMapa({ chave: 'sem_contato' }), 'sem_contato');
  const pasta = new URL('../../banco/migracoes/', import.meta.url);
  const conta = readFileSync(new URL(readdirSync(pasta).find((n) => n.includes('filtros_rede_links')), pasta), 'utf8');
  for (const f of [...TOQUES.map((t) => ({ [t.campo]: t.valor })), { situacao: 'confirmado' }]) assert.ok(conta.includes(`when '${indicadorDoMapa(f)}' then`), JSON.stringify(f));
  assert.ok(conta.includes("when 'pendentes' then p.situacao = 'pendente'") && conta.includes("when 'confirmados' then p.situacao = 'confirmado'"));
});

test('planilha de pessoas: fórmula vira texto, identificador fica texto, 2 colunas não têm o mesmo nome', () => {
  const l = { nome: '=HYPERLINK("http://x")', celular: '+5519909321030', email: '@soma', municipio: "Santa Bárbara d'Oeste", uf: 'SP', municipio_cod: '3545803', papel: 'lideranca', situacao: 'pendente',
    nivel: 2, indicado_por_nome: '-2+3', diretas: 4, entrada_em: '2026-12-06T01:30:00+00:00', rede: 26 };
  const csv = montarCsv(LIDERANCAS, [l]);
  const linha = csv.split('\r\n')[1];
  assert.ok(linha.startsWith('"\'=HYPERLINK'), linha);
  assert.ok(linha.includes(";'@soma;") && linha.includes(";'-2+3;"));
  assert.ok(linha.includes(';="+5519909321030";') && linha.includes(';="3545803";'));
  assert.ok(linha.includes(';Liderança;A confirmar;'));
  assert.ok(linha.includes('05/12/2026 22:30'), 'a entrada sai no fuso de São Paulo');
  assert.ok(linha.endsWith(';26'));
  for (const colunas of [PESSOAS, LIDERANCAS]) assert.equal(new Set(colunas.map((c) => c.nome)).size, colunas.length);
});

test('planilha: nenhum arquivo monta CSV fora de csv.js', () => {
  const achados = [];
  const olhar = (pasta) => { for (const n of readdirSync(new URL(pasta, import.meta.url), { withFileTypes: true })) { const p = `${pasta}${n.name}`; if (n.isDirectory()) olhar(`${p}/`); else if (n.name.endsWith('.js') && /text\/csv|\.join\(';'\)/.test(ler(p))) achados.push(p); } };
  olhar('../js/');
  assert.deepEqual(achados, ['../js/csv.js']);
});

test('árvore: a candidatura que o banco não conta na rede fica fora da soma, e a rede dela continua dentro', async () => {
  const { somaDe } = await import('../js/telas/arvore.js');
  const nos = [{ dentro: true, n: { rede: 10 } }, { dentro: true, foraDaConta: true, n: { rede: 4 } }, { dentro: false, n: { rede: 2 } }];
  assert.equal(somaDe(nos), 17);
});

test('convites: Pausar e Reativar só para quem o banco deixa mudar; sem o campo, vale a regra de antes', async () => {
  const { acaoDoConvite } = await import('../js/telas/convites.js');
  assert.equal(acaoDoConvite({ ativo: true }), 'pausar');
  assert.equal(acaoDoConvite({ ativo: true, pode_mudar: true }), 'pausar');
  assert.equal(acaoDoConvite({ ativo: true, pode_mudar: false }), null);
  assert.equal(acaoDoConvite({ ativo: true, meu: true }), null);
  assert.equal(acaoDoConvite({ ativo: false }), 'reativar');
  assert.equal(acaoDoConvite({ ativo: false, pode_mudar: false }), null);
  assert.equal(acaoDoConvite({ ativo: false, vencido: true }), null);
});
