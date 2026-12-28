// web/testes/onda-b12.test.mjs
// Onda B12, sem navegador: "Esqueci a senha" por código e o aviso por e-mail, no exemplo e nos textos da tela.
// A web nova com o banco antigo: sem a função, a tela manda falar com a equipe. O segredo do envio não existe na web.
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const loja = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.location = { origin: 'https://multipliqueai.com.br', search: '' };
globalThis.sessionStorage = loja();
globalThis.localStorage = loja();
const WEB = fileURLToPath(new URL('../', import.meta.url));
const ler = (f) => readFileSync(join(WEB, f), 'utf8');
globalThis.fetch = async (u) => new Response(readFileSync(fileURLToPath(u)));
const { chamar } = await import('../js/exemplo/servidor.js');
const { lerResposta } = await import('../js/rpc.js');
const { mensagemDe } = await import('../js/erros.js');
const { grava } = await import('../js/gravacao.js');
const { AJUDAS } = await import('../js/telas/ajudas.js');
const { REGRA_SENHA } = await import('../js/regras.js');

const erroDe = async (p) => { try { await p; return ''; } catch (e) { return e.codigo; } };
const EMAIL = 'lideranca@exemplo.com.br', NOVA = 'senha-nova-77';

test('código no exemplo: 000000 grava a senha nova; outro código e e-mail sem conta respondem igual', async () => {
  assert.deepEqual(await chamar('senha_codigo_pedir', { p_email: EMAIL }), await chamar('senha_codigo_pedir', { p_email: 'ninguem@exemplo.com.br' }));
  assert.equal(await erroDe(chamar('senha_codigo_usar', { p_email: EMAIL, p_codigo: '123456', p_nova: NOVA })), 'codigo_invalido');
  assert.equal(await erroDe(chamar('senha_codigo_usar', { p_email: 'ninguem@exemplo.com.br', p_codigo: '000000', p_nova: NOVA })), 'codigo_invalido');
  assert.equal(await erroDe(chamar('senha_codigo_usar', { p_email: EMAIL, p_codigo: '000000', p_nova: 'curta1' })), 'senha_curta');
  await chamar('senha_codigo_usar', { p_email: EMAIL, p_codigo: '000000', p_nova: NOVA });
  assert.equal((await chamar('entrar', { p_email: EMAIL, p_senha: NOVA })).trocar_senha, false);
});

test('aviso no exemplo: a conta nova diz que o e-mail saiu; a que já existia não fala dele', async () => {
  const { token } = await chamar('entrar', { p_email: 'total@exemplo.com.br', p_senha: 'exemplo-2026' });
  const pf = (await chamar('perfil_listar', { p_acesso: 'm-total-c1' }, token))[0].id;
  const r = await chamar('equipe_incluir', { p_acesso: 'm-total-c1', p_nome: 'Nina Prova Doze', p_email: 'nina@exemplo.com.br', p_perfil: pf }, token);
  assert.equal(r.aviso_email, 'pedido');
  assert.equal((await chamar('equipe_senha_nova', { p_acesso: 'm-total-c1', p_membro: r.acesso }, token)).aviso_email, 'pedido');
  const janela = ler('js/componentes/senha-inicial.js');
  for (const s of ['pedido', 'recusado_limite', 'falhou']) assert.match(janela, new RegExp(`\\n {2}${s}: '`), s);
  assert.doesNotMatch(janela, /nao_configurado/); // sem envio, a janela segue como antes
});

test('banco antigo e banco sem a chave: a tela manda falar com quem administra a equipe', () => {
  const antigo = () => lerResposta(404, { code: 'PGRST202', message: 'x' }), semChave = () => lerResposta(200, { ok: false, erro: 'email_nao_configurado', mensagem: 'x' });
  assert.throws(antigo, { codigo: 'funcao_ausente' });
  assert.throws(semChave, { codigo: 'email_nao_configurado', message: 'Peça uma senha nova a quem administra a sua equipe.' });
  assert.match(ler('js/componentes/senha-codigo.js'), /SEM_ENVIO = new Set\(\['email_nao_configurado', 'funcao_ausente'\]\)/);
});

test('gravação: pedir e usar o código levam a chave que impede repetir', () => {
  assert.ok(grava('senha_codigo_pedir') && grava('senha_codigo_usar'));
});

test('texto: a resposta não diz se há conta, a regra da senha é a mesma, e o código tem teclado de número', () => {
  const t = ler('js/componentes/senha-codigo.js');
  assert.match(t, /'Se este e-mail tiver conta, o código chega em alguns minutos\.'/);
  assert.match(t, /inputmode: 'numeric', autocomplete: 'one-time-code'/);
  assert.match(t, /role="alert"/);
  assert.match(t, /campoSenhaNova\(destino\)/);
  assert.ok(ler('js/componentes/senha.js').includes('dica: REGRA_SENHA') && REGRA_SENHA.length > 0);
  assert.match(t, /MODO === 'exemplo' \? '<p data-exemplo>No exemplo, o código é 000000\./);
  for (const c of ['codigo_invalido', 'email_nao_configurado']) assert.notEqual(mensagemDe(c), mensagemDe('codigo-que-nao-existe'));
});

test('final do link: a tela, o exemplo e o banco dizem o mesmo', () => {
  assert.equal(mensagemDe('slug_em_uso'), 'Este final do link já está em uso. Escolha outro.');
  assert.equal(mensagemDe('slug_reservado'), 'Este final do link é reservado. Escolha outro.');
  const sql = ler('../banco/migracoes/202701020900_final_do_link.sql');
  for (const c of ['slug_em_uso', 'slug_reservado']) assert.ok(sql.includes(mensagemDe(c)), c);
});

test('segredo: nada do envio aparece no que a web recebe, e a ajuda não cita o fornecedor', () => {
  for (const f of readdirSync(join(WEB, 'js'), { recursive: true }).filter((x) => String(x).endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(join(WEB, 'js', String(f)), 'utf8'), /resend|decrypted_secrets|\bre_[A-Za-z0-9]{8}/i, String(f));
  }
  assert.doesNotMatch(JSON.stringify(AJUDAS), /resend|vault|servidor de e-mail/i);
});
