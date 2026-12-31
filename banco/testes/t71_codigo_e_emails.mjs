// Prova 71 (onda B22): "Esqueci a senha" por origem nova (migração 87) e a leitura de "E-mails enviados" (migração 88).
// Origem de fora não impede o dono de pedir o código; ela tem o limite dela e um teto por conta. O registro sai mascarado, com filtro e página.
import { placar, como, erroDe, chamar } from './base.mjs'
import { bancada } from './correio.mjs'

const p = placar()
const { db, q, um, pedir, entrar, conta, envelhecer, zerar, coord, ligar, levar } = await bancada()
const correio = await ligar(), DONO = 'dono@example.com', CASA = '198.19.71.1', CASA2 = '198.19.71.2', fora = (n) => `198.19.72.${n}`
const RESPOSTA = '{"ok":true}', texto = async (e, de) => JSON.stringify(await pedir(e, de))
const chegam = async (f) => { const n = correio.caixa.length; const r = await f(); await levar(); return [correio.caixa.length - n, r] }
const recusas = (s) => um(`select count(*)::int from multiplica.auditoria where acao = 'senha_codigo_pedir' and detalhe ->> 'situacao' = $1`, [s])
await conta(DONO)
for (const de of [CASA, CASA2]) await entrar(DONO, 'senha-antiga-1', de)

/* ---------- origens de fora e o dono ---------- */
let [n, r] = await chegam(async () => [await texto(DONO, fora(1)), await texto(DONO, fora(1)), await texto(DONO, fora(2)), await texto(DONO, fora(2))])
p.ok('origem nova', n === 4, `2 origens de fora, 2 pedidos cada: saem ${n}, mais que os 3 por hora da pessoa`)
;[n, r] = await chegam(async () => [...r, await texto(DONO, CASA), await texto(DONO, CASA), await texto(DONO, CASA2)])
p.ok('origem nova', n === 3, `na mesma hora, o dono ainda recebe os 3 códigos dele: ${n}`)
;[n, r] = await chegam(async () => [...r, await texto(DONO, CASA2)])
p.ok('origem nova', n === 0 && await recusas('recusado_limite') === 1, 'o 4º pedido do dono na mesma hora é recusado, como antes')
;[n, r] = await chegam(async () => [...r, await texto(DONO, fora(1))])
p.ok('origem nova', n === 0 && await recusas('recusado_origem') === 1, 'a mesma origem de fora para em 2 por hora')
;[n, r] = await chegam(async () => [...r, await texto(DONO, fora(3)), await texto(DONO, fora(4)), await texto(DONO, fora(5)), await texto(DONO, fora(6))])
p.ok('origem nova', n === 2 && await recusas('recusado_limite') === 3, `teto de 6 por dia para todas as origens de fora juntas: mais ${n}`)
await envelhecer('email_envio', 'quando', '61 minutes'); await envelhecer('tentativa', 'janela', '61 minutes')
;[n, r] = await chegam(async () => [...r, await texto(DONO, fora(7)), await texto(DONO, CASA)])
p.ok('origem nova', n === 1, 'na hora seguinte, o teto de fora segue cheio, e o dono recebe')
p.ok('origem nova', new Set([...r, await texto('nao.existe@example.com', fora(8)), RESPOSTA]).size === 1, `a mesma resposta em todos os casos: ${RESPOSTA}`)
p.ok('origem nova', (await q(`select count(*) filter (where origem_nova)::int f, count(*) filter (where not origem_nova)::int d from multiplica.email_envio where situacao = 'pedido'`)).every((x) => x.f === 6 && x.d === 4), 'o registro separa os 2 tipos de pedido')
await q(`update multiplica.email_parametro set total_dia = 10`)
p.ok('origem nova', (await chegam(async () => { await envelhecer('tentativa', 'janela', '2 days'); return texto(DONO, CASA) }))[0] === 0, 'o total por dia de todos conta os 2 tipos')
await q(`update multiplica.email_parametro set total_dia = 80`)

/* ---------- a lista de origens ---------- */
const origens = () => um('select count(*)::int from multiplica.conta_origem x join multiplica.conta c on c.id = x.conta_id where c.email = $1', [DONO])
p.ok('origens', await origens() === 2 && !JSON.stringify(await q('select * from multiplica.conta_origem')).includes('198.19'), 'guarda só o resumo, sem o endereço de rede')
await entrar(DONO, 'errada-errada', fora(9))
p.ok('origens', await origens() === 2, 'senha errada não faz a origem conhecida')
await q('delete from multiplica.sessao where conta_id = (select id from multiplica.conta where email = $1)', [DONO])
await zerar(); await envelhecer('tentativa', 'janela', '2 days')
for (let k = 0; k < 6; k++) await pedir(DONO, fora(20 + k))
await levar()
;[n] = await chegam(() => pedir(DONO, CASA))
p.ok('origens', n === 1, `a sessão apagada não faz esquecer a origem: com o teto de fora cheio, chega ${n}`)
await envelhecer('conta_origem', 'vista_em', '181 days'); await entrar(DONO, 'senha-antiga-1', CASA)
p.ok('origens', await origens() === 1, 'origem sem uso há 180 dias sai na entrada seguinte')

/* ---------- o tempo não conta quem tem conta ---------- */
const mediana = async (e, de) => { const v = []; for (let k = 0; k < 5; k++) { await zerar(); await q('delete from multiplica.tentativa'); const t = performance.now(); await pedir(e, de); v.push(performance.now() - t) } return v.sort((a, b) => a - b)[2] }
const ts = [await mediana(DONO, CASA), await mediana(DONO, fora(40)), await mediana('nao.existe@example.com', fora(41))]
p.ok('tempo igual', Math.min(...ts) >= 595 && Math.max(...ts) - Math.min(...ts) < 40, `de casa, de fora e sem conta: ${ts.map((x) => x.toFixed(0)).join(', ')} ms`)

/* ---------- E-mails enviados ---------- */
const adm = await conta('administra@example.com')
await q('update multiplica.conta set trocar_senha = false where id = $1', [adm]); await q('insert into multiplica.plataforma_admin (conta_id) values ($1)', [adm])
const emails = (f = {}, pg = 1) => como(db, 'anon', adm, async (tx) => (await tx.query('select multiplica.plataforma_emails($1, $2) r', [f, pg])).rows[0].r)
await levar(); await zerar(); await conta('maria@example.com')
await db.exec(`insert into multiplica.email_envio (envio, tipo, para_hash, situacao) select gen_random_uuid(), 'conta_nova', multiplica.email_hash('sumiu' || i || '@example.com'), 'recusado_limite' from generate_series(1, 60) i`)
await pedir('maria@example.com', fora(50)); await levar()
const codigo = correio.caixa.at(-1).text.match(/^\d{6}$/m)[0]
const t1 = await emails(), unicos = await um(`select count(distinct envio)::int from multiplica.email_envio`)
p.ok('leitura', t1.total === unicos && t1.total_sem_filtro === unicos && t1.linhas.length === 50 && t1.paginas === Math.ceil(unicos / 50) && t1.por_pagina === 50, `1 linha por e-mail, 50 por página: ${unicos} e-mails em ${t1.paginas} páginas`)
p.ok('leitura', t1.linhas[0].para === 'm***@example.com' && t1.linhas[0].situacao === 'enviado' && t1.linhas[0].tipo === 'senha_codigo', 'o pedido e o resultado viram 1 linha, com o endereço mascarado')
p.ok('leitura', t1.linhas[1].para === null && !JSON.stringify(t1).includes('sumiu'), 'endereço sem conta sai nulo')
const ids = []; for (let k = 1; k <= t1.paginas; k++) ids.push(...(await emails({}, k)).linhas.map((x) => x.id))
p.ok('leitura', ids.length === unicos && new Set(ids).size === unicos && (await emails({}, 99)).linhas.length === 0, 'as páginas somam o total, sem repetir')
const so = await emails({ tipo: 'conta_nova', situacao: 'recusado_limite' })
p.ok('leitura', so.total === 60 && so.total_sem_filtro === unicos && so.linhas.every((x) => x.tipo === 'conta_nova' && x.situacao === 'recusado_limite'), 'filtro por tipo e por situação')
p.ok('leitura', (await emails({ situacao: 'pedido' })).total === await um(`select count(*)::int from multiplica.email_envio e where situacao = 'pedido' and not exists (select 1 from multiplica.email_envio x where x.envio = e.envio and x.situacao <> 'pedido')`), 'aguardando resposta: só o que ainda não tem resultado')
p.ok('leitura', (await emails({ email: ' Maria@Example.com ' })).total === 1, 'a busca por e-mail, que já existia, continua')
p.ok('leitura', !JSON.stringify(t1).includes(codigo) && Object.keys(t1.linhas[0]).sort().join() === 'id,motivo,para,quando,situacao,tipo', 'sem corpo, sem código e sem resumo do endereço')
for (const f of [{ nada: 1 }, [], 'x']) p.ok('leitura', await erroDe(emails(JSON.stringify(f))) === 'filtro_invalido', `filtro recusado: ${JSON.stringify(f)}`)

/* ---------- quem pode ---------- */
p.ok('permissão', await erroDe(chamar(db, coord, 'select multiplica.plataforma_emails() r where $1::uuid is not null')) === 'sem_permissao', 'Acesso total de candidatura não lê')
p.ok('permissão', await erroDe(como(db, 'anon', null, (tx) => tx.query('select multiplica.plataforma_emails()'))) === 'sessao_invalida', 'sem sessão não lê')
for (const papel of ['anon', 'authenticated']) for (const s of ['* from multiplica.conta_origem', `multiplica.email_mascarado('a@b.c')`, `multiplica.email_enviar('conta_nova', 'x@example.com', null, null, true)`])
  p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, null, (tx) => tx.query(`select ${s}`)))), `${papel}: ${s}`)
correio.fechar()
process.exit(p.imprimir('Prova 71: código por origem nova e e-mails enviados') ? 1 : 0)
