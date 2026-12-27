// web/testes/telas.test.mjs
// Regras puras das telas da onda C: faixas e taxa do mapa, medida do cartão, regra da senha, filtros e rótulos de
// contato iguais aos do banco, link que quebra só depois de barra e hífen, e os textos do "?" no estilo da casa.
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { faixas, faixaDe, porMil, ufDoCodigo, limites, caminho, alturaDe } from '../js/telas/geo.js';
import { medidaVisivel, textoMedida } from '../js/componentes/numero.js';
import { conferirSenha, REGRA_SENHA, celularVisivel } from '../js/regras.js';
import { TIPOS_CONTATO, RESULTADOS_CONTATO, PAPEIS_MUDAR, CAMPOS, doEndereco, paraEndereco, rotulo } from '../js/telas/filtros.js';
import { AJUDAS } from '../js/telas/ajudas.js';
import { linkHtml } from '../js/util.js';

const MIGRACAO = readFileSync(new URL('../../banco/migracoes/202612061311_funcoes_login.sql', import.meta.url), 'utf8');

test('mapa: faixas de contagem inteiras e do mesmo tamanho', () => {
  assert.deepEqual(faixas([1, 3, 50, 12, 0]), [[1, 10], [11, 20], [21, 30], [31, 40], [41, 50]]);
  assert.deepEqual(faixas([1, 2, 3]), [[1, 1], [2, 2], [3, 3]]);
  assert.deepEqual(faixas([0, 0]), []);
  assert.deepEqual(faixas([7]), [[1, 2], [3, 4], [5, 6], [7, 7]]);
});

test('mapa: todo município do banco tem forma na malha, com o mesmo nome e a mesma população', () => {
  const sql = readFileSync(new URL('../../banco/cargas/0100_uf_municipio.sql', import.meta.url), 'utf8');
  const doBanco = [...sql.matchAll(/^\s*\('(\d{7})',\s*'((?:[^']|'')+)',\s*'([A-Z]{2})',\s*(\d+)/gm)].map(([, cod, nome, uf, pop]) => `${cod} ${uf} ${nome.replaceAll("''", "'")} ${pop}`).sort();
  const pasta = new URL('../dados/geo/', import.meta.url), semAno = [], daMalha = [];
  for (const arq of readdirSync(pasta)) {
    for (const f of JSON.parse(readFileSync(new URL(arq, pasta), 'utf8')).features) {
      assert.ok(f.geometry.coordinates.length && ufDoCodigo(f.id) === arq.slice(0, 2), f.id);
      daMalha.push(`${f.id} ${arq.slice(0, 2)} ${f.properties.nome} ${f.properties.pop}`);
      if (f.properties.ano) semAno.push([f.id, f.properties.pop, f.properties.ano]);
      assert.ok(f.properties.pop > 0, `${f.properties.nome} sem população`);
    }
  }
  assert.equal(doBanco.length, 5571);
  assert.deepEqual(daMalha.sort(), doBanco);
  assert.deepEqual(semAno, [['5101837', 5877, 2025], ['5106240', 9760, 2025], ['5107925', 124665, 2025]]); // fora do Censo 2022: a tela diz a base deles
});

test('mapa: faixas de taxa vão de 0 ao maior valor', () => {
  const fx = faixas([0.5, 2.5, 1.25]);
  assert.equal(fx.length, 5);
  assert.equal(fx[0][0], 0);
  assert.equal(fx.at(-1)[1], 2.5);
});

test('mapa: cada valor cai em 1 faixa; zero fica sem faixa', () => {
  const fx = faixas([1, 50]);
  assert.equal(faixaDe(1, fx), 0);
  assert.equal(faixaDe(10, fx), 0);
  assert.equal(faixaDe(11, fx), 1);
  assert.equal(faixaDe(50, fx), 4);
  assert.equal(faixaDe(0, fx), -1);
});

test('mapa: pessoas por 1.000 habitantes', () => {
  assert.equal(porMil(48, 1139047), (48 / 1139047) * 1000);
  assert.equal(porMil(5, 0), 0);
  assert.equal(porMil(10, 10000), 1);
});

test('mapa: UF pelo código IBGE', () => {
  assert.equal(ufDoCodigo('3509502'), 'SP');
  assert.equal(ufDoCodigo(5300108), 'DF');
  assert.equal(ufDoCodigo('9999999'), null);
});

test('mapa: projeção cabe no quadro', () => {
  const f = { geometry: { type: 'Polygon', coordinates: [[[-47, -23], [-46, -23], [-46, -22], [-47, -22], [-47, -23]]] } };
  const lim = limites([f]);
  const d = caminho(f, lim, 1000);
  const xs = [...d.matchAll(/([\d.]+),([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  assert.ok(xs.every(([x, y]) => x >= 0 && x <= 1000 && y >= 0 && y <= alturaDe(lim, 1000)));
});

test('cartão: a medida some quando repete o rótulo', () => {
  assert.equal(medidaVisivel('Lideranças', 'liderancas', 18), '');
  assert.equal(medidaVisivel('lideranças', 'liderancas', 2), '');
  assert.equal(medidaVisivel('Lideranças', 'pessoas', 18), 'pessoas');
  // "Municípios com pessoas" tem 2 medidas no rótulo: a unidade do número fica escrita
  assert.equal(medidaVisivel('Municípios com pessoas', 'municípios', 19), 'municípios');
  assert.equal(medidaVisivel('Municípios com pessoas', 'municípios', 1), 'município');
  assert.equal(medidaVisivel('Pessoas na rede', 'pessoas', 161), '');
  assert.equal(medidaVisivel('Celular confirmado', 'pessoas', 40), 'pessoas');
  assert.equal(textoMedida('pedidos', 1), 'pedido');
});

test('senha nova: mesma regra do banco, com a regra à vista', () => {
  assert.equal(REGRA_SENHA, 'De 10 a 72 caracteres, com letra e número.');
  assert.equal(conferirSenha('curta1'), 'senha_curta');
  assert.equal(conferirSenha('a1'.repeat(37)), 'senha_longa');
  assert.equal(conferirSenha('1234567890'), 'senha_sem_letra');
  assert.equal(conferirSenha('senhasemnumero'), 'senha_sem_numero');
  assert.equal(conferirSenha('ana1@exemplo.com', 'ana1@exemplo.com'), 'senha_igual_email');
  assert.equal(conferirSenha('campanha2026'), '');
  assert.equal(conferirSenha('ação2026çéu'), '');
});

test('contato feito: tipos e resultados iguais aos que pessoa_acao aceita', () => {
  const tipos = MIGRACAO.match(/v ->> 'tipo', ''\) not in \(([^)]*)\)/)[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  const resultados = MIGRACAO.match(/v ->> 'resultado', ''\) not in \(([^)]*)\)/)[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(TIPOS_CONTATO.map(([v]) => v), tipos);
  assert.deepEqual(RESULTADOS_CONTATO.map(([v]) => v), resultados);
  assert.deepEqual(PAPEIS_MUDAR.map(([v]) => v).sort(), ['apoiador', 'coordenacao', 'lideranca']);
});

test('filtros: todo campo da tela existe no filtro do banco', () => {
  const doBanco = ['chave', 'chaves', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede', 'texto', 'consentimento', 'campanha', 'entrada_de', 'entrada_ate', 'sub_rede_de'];
  for (const c of CAMPOS) assert.ok(doBanco.includes(c.campo), c.campo);
  const f = { municipio: '3509502', situacao: 'pendente', texto: ' Ana ' };
  assert.deepEqual(doEndereco(paraEndereco(f)), { municipio: '3509502', situacao: 'pendente', texto: 'Ana' });
  assert.equal(rotulo('situacao', 'pendente'), 'Celular: A confirmar');
  assert.equal(rotulo('municipio', '3509502', { municipio: { 3509502: 'Campinas - SP' } }), 'Cidade: Campinas - SP');
});

// todo rótulo de número vem de metricas. Fica fora: ajudas.js (o texto de ajuda cita o número), o servidor de exemplo e os
// 3 nomes que também são de lugar ou de coluna (a lista de Lideranças, a fila de pedidos e a coluna da planilha)
test('números: nenhum rótulo de metricas copiado nas telas', () => {
  const { metricas } = JSON.parse(readFileSync(new URL('../exemplo/base.json', import.meta.url), 'utf8'));
  const LUGARES = [/nome: 'Lideranças'/, /\['Lideranças', AJUDAS/, /'Pedidos de exclusão', AJUDAS/, /secaoSemTitulo\('Pedidos de exclusão'/, /nome: 'Pedidos de exclusão', precisa/, /campo: 'rede', nome: 'Pessoas na rede'/,
    /'Lideranças (necessárias|hoje)'/, /'Lideranças na rede hoje'/, /'Pessoas na rede, sem a candidatura'/];
  const achados = [];
  const olhar = (pasta) => { for (const n of readdirSync(new URL(pasta, import.meta.url), { withFileTypes: true })) {
    const p = `${pasta}${n.name}`;
    if (n.isDirectory()) { if (n.name !== 'exemplo') olhar(`${p}/`); continue; }
    if (!p.endsWith('.js') || n.name === 'ajudas.js') continue;
    readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, '')).split('\n').forEach((l, i) => {
      const codigo = l.replace(/(^|\s)\/\/ .*$/, '');
      if (metricas.some((m) => codigo.includes(m.rotulo)) && !LUGARES.some((r) => r.test(codigo))) achados.push(`${p}:${i + 1}`);
    });
  } };
  olhar('../js/');
  assert.deepEqual(achados, []);
});

test('números: os rótulos do exemplo são os do banco', () => {
  const { metricas } = JSON.parse(readFileSync(new URL('../exemplo/base.json', import.meta.url), 'utf8'));
  const novos = [...readFileSync(new URL('../../banco/migracoes/202612251000_contrato_das_telas.sql', import.meta.url), 'utf8').split('where m.chave')[0].matchAll(/\('(\w+)', '([^']+)'\)/g)];
  assert.equal(novos.length, 4);
  for (const [, chave, rotulo] of novos) assert.equal(metricas.find((m) => m.chave === chave).rotulo, rotulo);
});

test('link: quebra só depois da barra e de cada hífen', () => {
  const h = linkHtml('https://multiplica.app/festa-do-bairro');
  assert.equal(h, '<span>multiplica.app/</span><wbr><span class="slug">festa-<wbr>do-<wbr>bairro</span>');
});

test('ajuda: o que é, como usar e exemplo, no estilo da casa', () => {
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const [chave, a] of Object.entries(AJUDAS)) {
    for (const parte of ['oque', 'como', 'exemplo']) assert.ok(a[parte], `${chave}.${parte}`);
    // a fonte é nome e endereço: o nome segue a mesma regra, e o endereço abre em https
    for (const [, url] of a.fontes || []) assert.match(url, /^https:\/\//, `fonte em ${chave}`);
    for (const texto of Object.values(a).flatMap((x) => (Array.isArray(x) ? x.map(([nome]) => nome) : x))) {
      assert.ok(!/[\u2013\u2014]|--/.test(texto), `travessão em ${chave}`);
      assert.ok(!texto.includes('!'), `exclamação em ${chave}`);
      assert.ok(!emoji.test(texto), `emoji em ${chave}`);
      for (const frase of texto.split(/(?<=\.)\s+/)) assert.ok(frase.split(/\s+/).length <= 25, `frase longa em ${chave}: ${frase}`);
    }
  }
});

test('ficha: celular do Brasil com DDD e hífen, de outro país no formato internacional', () => {
  assert.equal(celularVisivel('+5519909321030'), '(19) 90932-1030');
  assert.equal(celularVisivel('+351912345678', [{ ddi: '55' }, { ddi: '351' }, { ddi: '1' }]), '+351 912345678');
  assert.equal(celularVisivel('+12025550123', [{ ddi: '1' }, { ddi: '351' }]), '+1 2025550123');
  assert.equal(celularVisivel('+351912345678'), '+351912345678');
  assert.equal(celularVisivel(''), '');
});
