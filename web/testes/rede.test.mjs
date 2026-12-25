// web/testes/rede.test.mjs
// Tela Rede (onda G2A): o estado no endereço, o que cada visão aceita como filtro, as medidas do mapa e as planilhas com
// proteção contra fórmula. Confere também as contas contra o servidor de exemplo. Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CAMPOS } from '../js/telas/filtros.js';
import { TOQUES, normalizar, lerEstado, escreverEstado, comFiltro, ligado, separados, temFiltro } from '../js/telas/rede-estado.js';
import { PESSOAS, LIDERANCAS } from '../js/telas/planilha-pessoas.js';
import { VISOES } from '../js/rotas-app.js';
import { linhasCsv } from '../js/csv.js';

const ler = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const vai = (estado) => lerEstado(escreverEstado(estado), VISOES);

test('estado: vai para o endereço e volta igual, com cada filtro e cada visão', () => {
  for (const { chave: visao } of VISOES) {
    for (const c of CAMPOS) {
      const st = { visao, filtro: { [c.campo]: c.campo === 'chaves' ? ['liderancas', 'sem_contato'] : 'x1' }, pedidos: false, porMil: visao === 'mapa' };
      assert.deepEqual(vai(st), st, `${visao} ${c.campo}`);
    }
  }
  const fila = { visao: 'lista', filtro: {}, pedidos: true, porMil: false };
  assert.deepEqual(vai(fila), fila);
  assert.equal(vai({ ...fila, visao: 'mapa' }).pedidos, false); // a fila é só da Lista
});

test('estado: a mesma conta escrita de 1 jeito só', () => {
  assert.deepEqual(normalizar({ chave: 'pendentes' }), { situacao: 'pendente' });
  assert.deepEqual(normalizar({ chave: 'confirmados', situacao: 'confirmado' }), { situacao: 'confirmado' });
  // os 2 juntos e diferentes: ninguém está nos 2. O filtro fica como veio, para o banco dizer 0.
  assert.deepEqual(normalizar({ chaves: ['confirmados'], situacao: 'pendente' }), { chaves: ['confirmados'], situacao: 'pendente' });
  assert.deepEqual(normalizar({ chave: 'rede_total', municipio: '1' }), { municipio: '1' });
  assert.deepEqual(normalizar({ chave: 'sem_contato', chaves: ['liderancas', 'sem_contato'] }), { chaves: ['liderancas', 'sem_contato'] });
});

test('estado: ligar um filtro sai da fila de pedidos; 2 grupos somam, e tirar 1 deixa o outro', () => {
  const fila = { visao: 'lista', filtro: {}, pedidos: true, porMil: false };
  assert.deepEqual(comFiltro(fila, 'municipio', '1'), { visao: 'lista', filtro: { municipio: '1' }, pedidos: false, porMil: false });
  const lideres = comFiltro({ ...fila, pedidos: false }, 'chaves', 'liderancas'), dois = comFiltro(lideres, 'chaves', 'sem_contato');
  assert.deepEqual(dois.filtro, { chaves: ['liderancas', 'sem_contato'] });
  assert.ok(ligado(dois.filtro, 'chaves', 'liderancas') && ligado(dois.filtro, 'chaves', 'sem_contato'));
  assert.deepEqual(separados(dois.filtro), [['chaves', 'liderancas'], ['chaves', 'sem_contato']]);
  assert.deepEqual(comFiltro(dois, 'chaves', 'liderancas', true).filtro, { chaves: ['sem_contato'] });
  assert.equal(temFiltro(comFiltro(lideres, 'chaves', 'liderancas', true)), false);
  assert.equal(temFiltro(fila), true);
});

test('filtros de 1 toque: cada um aponta para um número do banco, que dá o nome', () => {
  const { metricas } = JSON.parse(ler('../exemplo/base.json'));
  for (const t of TOQUES) assert.ok(metricas.some((m) => m.chave === t.chave), t.id);
});

test('planilha de pessoas: fórmula vira texto, identificador fica texto, 2 colunas não têm o mesmo nome', () => {
  const l = { nome: '=HYPERLINK("http://x")', celular: '+5519909321030', email: '@soma', municipio: "Santa Bárbara d'Oeste", uf: 'SP', municipio_cod: '3545803', papel: 'lideranca', situacao: 'pendente',
    nivel: 2, indicado_por_nome: '-2+3', diretas: 4, entrada_em: '2026-12-06T01:30:00+00:00', rede: 26 };
  const linha = linhasCsv(LIDERANCAS, [l]).split('\r\n')[0];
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

test('convites: Pausar e Reativar só com pode_mudar, do banco', async () => {
  const { acaoDoConvite } = await import('../js/telas/convites.js');
  assert.equal(acaoDoConvite({ ativo: true, pode_mudar: true }), 'pausar');
  assert.equal(acaoDoConvite({ ativo: true, pode_mudar: false }), null);
  assert.equal(acaoDoConvite({ ativo: true, pode_mudar: true, meu: true }), null);
  assert.equal(acaoDoConvite({ ativo: false, pode_mudar: true }), 'reativar');
  assert.equal(acaoDoConvite({ ativo: false, pode_mudar: false }), null);
  assert.equal(acaoDoConvite({ ativo: false, pode_mudar: true, vencido: true }), null);
});
