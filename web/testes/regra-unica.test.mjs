// web/testes/regra-unica.test.mjs
// 1 regra em 1 lugar: medida do nome de perfil e de região igual à do banco, mensagens iguais às de erro_de_gravacao,
// valor em reais que não quebra, quadro de estado único e 1 palavra só para a falta de internet.
// Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NOME_PERFIL, NOME_REGIAO, colarReais, normEmail } from '../js/regras.js';
import { ErroDados, MENSAGENS, GERAL, mensagemDe, semResposta } from '../js/erros.js';
import { fReais, normReais } from '../js/formato.js';
import { linhasCsv } from '../js/csv.js';
import { AJUDAS } from '../js/telas/ajudas.js';

const JS = new URL('../js/', import.meta.url), MIGRACOES = new URL('../../banco/migracoes/', import.meta.url);
const arquivos = readdirSync(JS, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(new URL(f, JS), 'utf8')]);
const migracao = (nome) => readFileSync(new URL(readdirSync(MIGRACOES).find((f) => f.endsWith(`${nome}.sql`)), MIGRACOES), 'utf8');
const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '');

test('nome de perfil e de região: a medida da tela é a da tabela do banco', () => {
  const sql = migracao('acesso_territorio');
  for (const [tabela, regra] of [['perfil', NOME_PERFIL], ['regiao', NOME_REGIAO]]) {
    const [, min, max] = new RegExp(`create table multiplica\\.${tabela} \\([\\s\\S]*?length\\(nome\\) between (\\d+) and (\\d+)`).exec(sql);
    assert.deepEqual([regra.min, regra.max], [+min, +max], tabela);
    const letra = (n) => 'ã'.repeat(n);
    for (const [n, vale] of [[0, false], [regra.min - 1, false], [regra.min, true], [regra.max, true], [regra.max + 1, false]]) assert.equal(!regra.norm(` ${letra(n)} `).erro, vale, `${tabela} com ${n}`);
    assert.equal(regra.norm(`  ${letra(5)} `).valor, letra(5));
  }
});

test('mensagens: a tela diz o mesmo que erro_de_gravacao, no banco', () => {
  // o texto que vale é o da última migração que grava a função (74)
  const pares = [...migracao('final_do_link').matchAll(/perform erro\('(\w+)', '([^']+)'\)/g)].map((m) => [m[1], m[2]]);
  const vale = pares.slice(0, pares.findIndex(([c]) => c === 'dados_invalidos') + 1);
  assert.equal(vale.length, 18);
  // "rotulo_invalido" e "valor_invalido" servem a 2 casos: vale o texto que o banco manda
  for (const [codigo, texto] of vale) assert.equal(mensagemDe(codigo, texto), texto, codigo);
  assert.equal(NOME_PERFIL.regra, MENSAGENS.perfil_nome_invalido);
  assert.equal(NOME_REGIAO.regra, MENSAGENS.regiao_nome_invalido);
});

test('reais: o espaço entre R$ e o número não quebra, também no texto que vem do banco', () => {
  assert.equal(fReais(1250.5), 'R$\u00a01.250,50');
  assert.equal(normReais('125050').rotulo, fReais(1250.5));
  assert.equal(colarReais('Faltam R$ 200,00 de R$ 1.000,00. Valor em R$ aqui.'), 'Faltam R$\u00a0200,00 de R$\u00a01.000,00. Valor em R$ aqui.');
  assert.equal(new ErroDados('pagamento_acima_do_combinado', 'Faltam pagar R$ 250,00.').message, 'Faltam pagar R$\u00a0250,00.');
  assert.doesNotMatch(JSON.stringify(AJUDAS), /R\$ \d/);
  // na planilha o espaço volta a ser comum: a busca do Excel acha "R$ 1.250,50"
  assert.equal(linhasCsv([{ campo: 't' }], [{ t: `gasto de ${fReais(1250.5)}` }]), 'gasto de R$ 1.250,50\r\n');
});

test('reais: nenhum outro arquivo da tela monta o valor por conta própria', () => {
  const fora = arquivos.filter(([f]) => f !== 'formato.js' && f !== 'regras.js').flatMap(([f, t]) => semComentario(t).split('\n').filter((l) => /R\$ (\d|\$\{)/.test(l)).map((l) => `${f}: ${l.trim().slice(0, 100)}`));
  assert.deepEqual(fora, []);
});

test('estados: quem trata falha chama Estado.falha; o quadro de erro não repete a frase', () => {
  // o convite público não tem perfil: lá só existe o erro
  assert.deepEqual(arquivos.filter(([f, t]) => /Estado\.erro\(/.test(t) && f !== 'componentes/estado.js').map(([f]) => f), ['convite.js']);
  assert.ok(arquivos.filter(([, t]) => /Estado\.falha\(/.test(t)).length >= 13);
  for (const c of ['rede', 'tempo', 'servidor', 'resposta_invalida']) assert.equal((mensagemDe(c).match(/tente de novo/gi) || []).length, 1, c);
  assert.doesNotMatch(readFileSync(new URL('componentes/estado.js', JS), 'utf8'), /Confira a/);
});

test('falta de internet: a mesma palavra em toda a aplicação', () => {
  assert.deepEqual(arquivos.filter(([, t]) => /conexão/i.test(semComentario(t))).map(([f]) => f), []);
  const e = semResposta(new ErroDados('rede'));
  assert.match(e.message, /^A internet caiu/);
  assert.match(MENSAGENS.rede, /internet/);
  assert.match(GERAL, /Tente de novo\.$/);
});

test('exemplo de e-mail: só domínio reservado para exemplo', () => {
  const todos = [MENSAGENS.email_invalido, normEmail('maria').erro, normEmail('maria@x').erro];
  for (const t of todos) assert.match(t, /maria@multipliqueai\.example/);
  assert.deepEqual(arquivos.filter(([, t]) => /@(gmail|hotmail|outlook|uol|yahoo)\./.test(t)).map(([f]) => f), []);
});
