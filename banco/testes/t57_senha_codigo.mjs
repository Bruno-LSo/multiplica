// Prova 57 (onda B12): "Esqueci a senha" por código. Um servidor falso faz o papel do Resend (correio.mjs).
// Código certo, errado, vencido, usado e na 6ª tentativa; gravação repetida; quem não tem conta, inativa ou bloqueada
// recebe a mesma resposta, no mesmo tempo.
import { placar, como, erroDe, novaSessao } from './base.mjs'
import { bancada } from './correio.mjs'

const p = placar()
const { db, q, um, ipNovo, pedir, usar, entrar, conta, envelhecer, zerar, ligar, levar } = await bancada()
const correio = await ligar()
const NOVA = 'senha-nova-77'
const codigoDe = () => correio.caixa.at(-1).text.match(/^\d{6}$/m)[0]
let r, m

// ---------- código ----------
const novoCodigo = async (email) => { const x = await pedir(email); await levar(); return [x, codigoDe()] }
await conta('codigo@example.com')
const [resposta, cod] = await novoCodigo('Codigo@Example.com ')
m = correio.caixa.at(-1)
p.ok('código', resposta.ok === true && Object.keys(resposta).length === 1 && /^\d{6}$/.test(cod) && m.html.includes(cod) && !m.subject.includes(cod) && m.to[0] === 'codigo@example.com', 'chega 1 código de 6 números, fora do assunto')
const guardado = (await q('select * from multiplica.senha_codigo'))[0]
p.ok('código', /^\$2a\$10\$/.test(guardado.codigo_hash) && !JSON.stringify(guardado).includes(cod) && !(await um(`select coalesce(string_agg(x::text, ''), '') from multiplica.email_envio x`)).includes('@'), 'o banco guarda só o resumo; o registro não tem e-mail')
p.ok('código', (await entrar('codigo@example.com', 'senha-antiga-1')).ok, 'a senha antiga vale até o código ser usado')
const id = await um(`select id from multiplica.conta where email = 'codigo@example.com'`)
const token = await novaSessao(db, id)
const errado = cod === '000000' ? '111111' : '000000'
r = await usar('codigo@example.com', cod, 'curta1')
p.ok('código', r.erro === 'senha_curta' && await um('select tentativas from multiplica.senha_codigo') === 0, 'senha fora da regra não gasta tentativa')
const ruim = await usar('codigo@example.com', errado, NOVA), semConta = await usar('ninguem@example.com', errado, NOVA)
p.ok('código', ruim.erro === 'codigo_invalido' && JSON.stringify(ruim) === JSON.stringify(semConta), 'código errado: a mesma resposta com e sem conta')
r = await usar('codigo@example.com', ` ${cod.slice(0, 3)} ${cod.slice(3)}`, NOVA)
p.ok('código', r.ok === true && (await entrar('codigo@example.com', NOVA)).trocar_senha === false && !(await entrar('codigo@example.com', 'senha-antiga-1')).ok, 'código certo: entra com a nova, sem troca obrigatória; a antiga não entra')
p.ok('código', await erroDe(como(db, 'anon', null, (tx) => tx.query('select multiplica.conta_minha()'), ipNovo(), token)) === 'sessao_invalida', 'a sessão aberta antes terminou')
p.ok('código', (await usar('codigo@example.com', cod, 'senha-nova-88')).erro === 'codigo_invalido', 'código usado não serve de novo')
p.ok('código', await um(`select detalhe ->> 'sessoes_encerradas' from multiplica.auditoria where acao = 'senha_codigo_usar' and conta_id = $1`, [id]) >= '1', 'a troca entra na auditoria')

await zerar()
let c2 = (await novoCodigo('codigo@example.com'))[1]
await envelhecer('senha_codigo', 'criado_em', '15 minutes 1 second')
p.ok('código', (await usar('codigo@example.com', c2, NOVA)).erro === 'codigo_invalido', 'código vencido não serve')
c2 = (await novoCodigo('codigo@example.com'))[1]
const c3 = (await novoCodigo('codigo@example.com'))[1]
if (c2 !== c3) p.ok('código', (await usar('codigo@example.com', c2, NOVA)).erro === 'codigo_invalido', 'vale só o último código')
await zerar()
const c4 = (await novoCodigo('codigo@example.com'))[1], ruim4 = c4 === '000000' ? '111111' : '000000'
for (let i = 0; i < 4; i++) await usar('codigo@example.com', ruim4, NOVA)
p.ok('código', (await usar('codigo@example.com', c4, 'senha-nova-99')).ok === true, 'a 5ª tentativa, certa, passa')
const c5 = (await novoCodigo('codigo@example.com'))[1], ruim5 = c5 === '000000' ? '111111' : '000000'
for (let i = 0; i < 5; i++) await usar('codigo@example.com', ruim5, NOVA)
p.ok('código', (await usar('codigo@example.com', c5, NOVA)).erro === 'codigo_invalido', 'a 6ª tentativa não passa nem com o código certo')

// ---------- repetição da mesma gravação ----------
await zerar()
const k = { 'x-multiplica-chave': '11111111-2222-4333-8444-555555555555' }, k2 = { 'x-multiplica-chave': '11111111-2222-4333-8444-666666666666' }
const n0 = correio.caixa.length
await pedir('codigo@example.com', '198.19.0.1', k); r = await pedir('codigo@example.com', '198.19.0.1', k); await levar()
p.ok('chave da gravação', r.ok === true && correio.caixa.length === n0 + 1, 'o mesmo clique repetido manda 1 e-mail')
await usar('codigo@example.com', '12', NOVA, '198.19.0.1', k2)
p.ok('chave da gravação', (await usar('codigo@example.com', codigoDe(), NOVA, '198.19.0.1', k2)).ok === true && (await usar('codigo@example.com', codigoDe(), NOVA, '198.19.0.1', k2)).erro === 'gravacao_repetida', 'a recusa solta a chave; a troca repetida diz que já foi feita')

// ---------- quem não recebe ----------
await zerar()
await conta('inativa@example.com'); await conta('bloqueada@example.com')
await q(`update multiplica.conta set ativo = false where email = 'inativa@example.com'`)
await q(`update multiplica.conta set bloqueada_ate = now() + interval '1 hour' where email = 'bloqueada@example.com'`)
const n1 = correio.caixa.length, iguais = []
for (const e of ['inativa@example.com', 'bloqueada@example.com', 'ninguem@example.com', '', 'x'.repeat(5000)]) iguais.push(JSON.stringify(await pedir(e)))
await levar()
p.ok('sem conta', correio.caixa.length === n1 && new Set([...iguais, JSON.stringify(resposta)]).size === 1, 'inativa, bloqueada, inexistente e vazio: a mesma resposta e nenhum e-mail')
const tempos = async (e) => { const v = []; for (let i = 0; i < 5; i++) { await zerar(); const t = performance.now(); await pedir(e); v.push(performance.now() - t) } return v.sort((a, b) => a - b)[2] }
const tCom = await tempos('codigo@example.com'), tSem = await tempos('ninguem@example.com')
p.ok('sem conta', tCom >= 595 && tSem >= 595 && Math.abs(tCom - tSem) < 40, `tempo mediano com conta ${tCom.toFixed(0)} ms e sem conta ${tSem.toFixed(0)} ms`)

correio.fechar()
process.exit(p.imprimir('Prova 57: senha por código') ? 1 : 0)
