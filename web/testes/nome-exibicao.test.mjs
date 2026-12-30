// web/testes/nome-exibicao.test.mjs
// Versão 5 do banco no servidor de exemplo, sem navegador: o nome que aparece (D22), aparecer ou não da organização
// (D21, D23) e os dados da candidatura mudados pela organização e pela plataforma. Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normNomeExibicao } from '../js/regras.js';
import { organizacaoVisivel, textoQuemVe, textoOrganizacao } from '../js/apresentacao.js';
import { quemMudaDados, linhaNomeCompleto } from '../js/exibicao.js';

const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
const { chamar } = await import('../js/exemplo/servidor.js');

const tk = (email) => `exemplo:${email}`;
const TOTAL = tk('total@exemplo.com.br'), FIN = tk('otavio@exemplo.com.br'), FRENTE = tk('frente@exemplo.com.br'),
  PARTIDO = tk('partido@exemplo.com.br'), PLAT = tk('plataforma@exemplo.com.br');
const c = (nome, args, token = TOTAL) => chamar(nome, args, token);
const codigo = (cod) => (e) => e.codigo === cod;

test('regra: a regra da tela e a do servidor de exemplo são a mesma', () => {
  assert.equal(normNomeExibicao('  Tavinho ').valor, 'Tavinho');
  assert.equal(normNomeExibicao('').valor, null);
});

test('Minha conta: o nome que aparece muda, volta ao nome completo quando fica vazio e recusa o inválido', async () => {
  const antes = await c('conta_minha', {}, FIN);
  assert.equal(antes.nome, 'Tavinho');
  assert.equal(antes.nome_completo, 'Otávio Reis');
  assert.equal(antes.nome_exibicao, 'Tavinho');
  await assert.rejects(c('conta_nome_mudar', { p_nome_exibicao: 'T' }, FIN), codigo('nome_exibicao_invalido'));
  await assert.rejects(c('conta_nome_mudar', { p_nome_exibicao: 'T'.repeat(41) }, FIN), codigo('nome_exibicao_invalido'));
  await assert.rejects(c('conta_nome_mudar', { p_nome_exibicao: 'Tavinho 2026' }, FIN), codigo('nome_exibicao_invalido'));
  await c('conta_nome_mudar', { p_nome_exibicao: 'Otávio do Caixa' }, FIN);
  assert.equal((await c('conta_minha', {}, FIN)).nome, 'Otávio do Caixa');
  const equipe = await c('equipe_listar', { p_acesso: 'm-total-c1' });
  const linha = equipe.find((m) => m.email === 'otavio@exemplo.com.br');
  assert.equal(linha.nome, 'Otávio do Caixa');
  assert.equal(linha.nome_completo, 'Otávio Reis');
  await c('conta_nome_mudar', { p_nome_exibicao: '' }, FIN);
  const depois = await c('conta_minha', {}, FIN);
  assert.equal(depois.nome, 'Otávio Reis');
  assert.equal(depois.nome_exibicao ?? null, null);
  await c('conta_nome_mudar', { p_nome_exibicao: 'Tavinho' }, FIN);
});

test('convite: o nome que aparece é opcional, vai no cadastro e recusa o inválido', async () => {
  const base = { nome: 'Nina Rocha Alves', celular: '11 98765-0101', pais: 'BR', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } };
  await assert.rejects(chamar('convite_cadastrar', { p_slug: 'paula-souza', p_dados: { ...base, nome_exibicao: 'N' } }), codigo('nome_exibicao_invalido'));
  const r = await chamar('convite_cadastrar', { p_slug: 'paula-souza', p_dados: { ...base, nome_exibicao: 'Nina' } });
  assert.equal(r.nome, 'Nina');
  const sem = await chamar('convite_cadastrar', { p_slug: 'paula-souza', p_dados: { ...base, nome: 'Rui Costa Lima', celular: '11 98765-0102' } });
  assert.equal(sem.nome, 'Rui Costa Lima');
});

test('busca: acha a pessoa pelo nome completo e pelo nome que aparece; a ficha traz os 2', async () => {
  const porApelido = await c('pessoas_listar', { p_acesso: 'm-total-c1', p_filtro: { texto: 'Lisa' }, p_pagina: 1 });
  const porNome = await c('pessoas_listar', { p_acesso: 'm-total-c1', p_filtro: { texto: 'Elisa do Prado' }, p_pagina: 1 });
  const id = (r) => (r.linhas || r.pessoas || []).map((p) => p.id);
  assert.ok(id(porApelido).includes('c-renata-10'));
  assert.ok(id(porNome).includes('c-renata-10'));
  const ficha = await c('pessoa_abrir', { p_acesso: 'm-total-c1', p_pessoa: 'c-renata-10' });
  assert.equal(ficha.nome, 'Lisa');
  assert.equal(ficha.nome_completo, 'Elisa do Prado Campos');
});

test('apresentação: a mesma regra para quem vê, linha da organização e nome completo', () => {
  assert.equal(organizacaoVisivel({ a: { organizacao: null } }), null);
  assert.equal(organizacaoVisivel({ acesso: { organizacao: 'Frente Cidade Viva' } }), 'Frente Cidade Viva');
  assert.equal(textoOrganizacao({ contexto: 'frente', organizacao: null }), '');
  assert.equal(textoOrganizacao({ contexto: 'frente', organizacao: { nome: 'Marta Quintela' } }), 'Com o apoio de Marta Quintela');
  assert.equal(textoQuemVe({ quem_ve: 'Pronto do banco.' }), 'Pronto do banco.');
  assert.equal(textoQuemVe({ apresentacao: { contexto: 'frente', candidatura: { nome_urna: 'Caio Prado' } } }),
    'Quem guarda e quem vê o seu cadastro: a candidatura de Caio Prado e a coordenação da candidatura.');
  assert.equal(quemMudaDados('Partido Exemplo'), 'Quem muda estes dados é a organização.');
  assert.equal(quemMudaDados(null), 'Quem muda estes dados é a administração.');
  assert.equal(linhaNomeCompleto({ nome: 'Lisa', nome_completo: 'Lisa' }), '');
  assert.match(linhaNomeCompleto({ nome: 'Lisa', nome_completo: 'Elisa do Prado Campos' }), /Nome completo.*Elisa do Prado Campos/);
});

test('Nada: com o Partido e a Frente em "nada", o convite não mostra nome, marca nem responsável', async () => {
  await assert.rejects(c('organizacao_ajustar', { p_acesso: 'm-partido', p_dados: { exibicao: 'responsavel' } }, PARTIDO), codigo('partido_exibe_marca'));
  await c('organizacao_ajustar', { p_acesso: 'm-partido', p_dados: { exibicao: 'nada' } }, PARTIDO);
  await c('organizacao_ajustar', { p_acesso: 'm-frente', p_dados: { exibicao: 'nada' } }, FRENTE);
  assert.equal((await c('organizacao_resumo', { p_acesso: 'm-partido' }, PARTIDO)).exibicao, 'nada');
  const conv = await chamar('convite_abrir', { p_slug: 'paula-souza' });
  const texto = JSON.stringify(conv);
  for (const org of ['Partido Exemplo', 'Frente Cidade Viva', 'Marta Quintela']) assert.equal(texto.includes(org), false, org);
  assert.ok(conv.quem_ve);
  const a = await c('campanha_abrir', { p_acesso: 'm-total-c1' });
  for (const org of ['Partido Exemplo', 'Frente Cidade Viva', 'Marta Quintela']) assert.equal(JSON.stringify(a).includes(org), false, org);
  await c('organizacao_ajustar', { p_acesso: 'm-partido', p_dados: { exibicao: 'marca' } }, PARTIDO);
  assert.ok(JSON.stringify(await chamar('convite_abrir', { p_slug: 'paula-souza' })).includes('Partido Exemplo'));
  await c('organizacao_ajustar', { p_acesso: 'm-frente', p_dados: { exibicao: 'responsavel' } }, FRENTE);
});

test('Criar organização: a Frente nasce com "nada", o Partido com a marca ou "nada"; os 2 têm Marca', async () => {
  const f = await c('plataforma_organizacao_criar', { p_dados: { tipo: 'frente', nome: 'Frente Rio Claro', slug: 'frente-rio-claro' }, p_admin_nome: 'Equipe Rio', p_admin_email: 'rio@exemplo.com.br' }, PLAT);
  const p = await c('plataforma_organizacao_criar', { p_dados: { tipo: 'partido', nome: 'Partido Teste', partido_sigla: 'PSD', slug: 'partido-teste', exibicao: 'nada' }, p_admin_nome: 'Equipe PT', p_admin_email: 'pt@exemplo.com.br' }, PLAT);
  await assert.rejects(c('plataforma_organizacao_criar', { p_dados: { tipo: 'partido', nome: 'Partido Outro', partido_sigla: 'PSD', slug: 'partido-outro', exibicao: 'responsavel' }, p_admin_nome: 'Equipe PO', p_admin_email: 'po@exemplo.com.br' }, PLAT),
    codigo('dados_invalidos'));
  const rf = await c('organizacao_resumo', { p_acesso: f.acesso }, tk('rio@exemplo.com.br'));
  const rp = await c('organizacao_resumo', { p_acesso: p.acesso }, tk('pt@exemplo.com.br'));
  assert.equal(rf.exibicao, 'nada');
  assert.equal(rp.exibicao, 'nada');
  // como o banco (migração 0308): o Acesso total de toda organização tem Marca
  for (const email of ['rio@exemplo.com.br', 'pt@exemplo.com.br', 'partido@exemplo.com.br']) {
    const m = (await c('meus_acessos', {}, tk(email))).find((x) => x.tipo === 'organizacao');
    assert.ok(m.destinos.includes('marca'), email);
  }
});

test('Mudar dados pela organização: a Frente muda cargo, UF e município, não partido nem número', async () => {
  await assert.rejects(c('organizacao_candidatura_ajustar', { p_acesso: 'm-frente', p_campanha: 'c-caio', p_dados: { numero: '99457' } }, FRENTE), codigo('campo_nao_editavel'));
  await assert.rejects(c('organizacao_candidatura_ajustar', { p_acesso: 'm-frente', p_campanha: 'c-caio', p_dados: { partido_sigla: 'PEX' } }, FRENTE), codigo('campo_nao_editavel'));
  await assert.rejects(c('organizacao_candidatura_ajustar', { p_acesso: 'm-frente', p_campanha: 'c-caio', p_dados: { municipio: '' } }, FRENTE), codigo('campanha_sem_municipio'));
  const r = await c('organizacao_candidatura_ajustar', { p_acesso: 'm-frente', p_campanha: 'c-caio', p_dados: { cargo: 'prefeito' } }, FRENTE);
  assert.equal(r.dados.cargo, 'prefeito');
  assert.equal('numero' in r.dados || 'partido_sigla' in r.dados, false);
  assert.deepEqual(r.editaveis, ['cargo', 'ufs', 'municipio', 'eleicao_ano']);
  assert.equal(/PNX|99456/.test(JSON.stringify(r)), false);
  await c('organizacao_candidatura_ajustar', { p_acesso: 'm-frente', p_campanha: 'c-caio', p_dados: { cargo: 'vereador' } }, FRENTE);
});

test('Mudar dados pelo Partido: número muda, partido de fora é recusado, envio parcial mantém o resto', async () => {
  await assert.rejects(c('organizacao_candidatura_ajustar', { p_acesso: 'm-partido', p_campanha: 'c-renata', p_dados: { partido_sigla: 'PNX' } }, PARTIDO), codigo('partido_diferente'));
  await assert.rejects(c('organizacao_candidatura_ajustar', { p_acesso: 'm-partido', p_campanha: 'c-caio', p_dados: { numero: '1234' } }, PARTIDO), codigo('fora_do_escopo'));
  const r = await c('organizacao_candidatura_ajustar', { p_acesso: 'm-partido', p_campanha: 'c-renata', p_dados: { numero: '99124' } }, PARTIDO);
  assert.deepEqual(r.dados, { cargo: 'depest', ufs: ['SP'], eleicao_ano: 2026, numero: '99124', partido_sigla: 'PEX' });
  const a = await c('campanha_abrir', { p_acesso: 'm-total-c1' });
  assert.equal(a.candidatura.numero, '99124');
  assert.equal(a.candidatura.cargo, 'Deputada Estadual');
  const h = await c('historico_listar', { p_acesso: 'm-total-c1', p_filtro: {}, p_pagina: 1 });
  assert.ok(h.linhas.some((l) => l.acao === 'organizacao_candidatura_ajustar'));
});

test('Mudar dados pela plataforma: muda partido e número também da candidatura da Frente', async () => {
  await assert.rejects(c('plataforma_candidatura_mudar', { p_campanha: 'c-caio', p_dados: { numero: '99456' } }, TOTAL), codigo('sem_permissao'));
  const r = await c('plataforma_candidatura_mudar', { p_campanha: 'c-caio', p_dados: { numero: '99458', partido_sigla: 'PEX' } }, PLAT);
  assert.equal(r.numero, '99458');
  assert.equal(r.partido_sigla, 'PEX');
  await assert.rejects(c('plataforma_candidatura_mudar', { p_campanha: 'c-caio', p_dados: { cargo: 'senador', ufs: ['SP', 'RJ'] } }, PLAT), codigo('campanha_uf_unica'));
  await c('plataforma_candidatura_mudar', { p_campanha: 'c-caio', p_dados: { numero: '99456', partido_sigla: 'PNX' } }, PLAT);
});

test('histórico: quem aparece pelo nome do banco; a mudança de dados diz o que mudou', async () => {
  const { fraseHistorico } = await import('../js/telas/historico.js');
  assert.equal(fraseHistorico({ quem: 'otavio@exemplo.com.br', nome: 'Tavinho', acao: 'conta_nome_mudar' }), 'Tavinho mudou o nome que aparece.');
  assert.equal(fraseHistorico({ nome: 'Lia Martins', acao: 'organizacao_candidatura_ajustar', detalhe: { antes: { cargo: 'vereador' }, depois: { cargo: 'prefeito' } } }),
    'Lia Martins mudou os dados de uma candidatura: cargo.');
  assert.equal(fraseHistorico({ nome: 'Administração', acao: 'plataforma_candidatura_mudar', detalhe: { numero: '99457', antes: { numero: '99456', partido_sigla: 'PNX' }, depois: { numero: '99457', partido_sigla: 'PSD' } } }),
    'Administração mudou os dados de uma candidatura: número, partido.');
  assert.equal(fraseHistorico({ nome: 'Administração', acao: 'plataforma_candidatura_mudar', detalhe: { situacao: 'suspensa' } }), 'Administração mudou a situação de uma candidatura para suspensa.');
});
