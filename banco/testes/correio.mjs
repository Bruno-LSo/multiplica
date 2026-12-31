// banco/testes/correio.mjs: o correio de prova. Faz o papel do pg_net e do Resend, só neste computador.
// NET_MINIMO: o schema net com as tabelas e a assinatura do pg_net. A função guarda o pedido, como a de verdade; quem envia é escoar().
// resendFalso(): servidor em 127.0.0.1 que recebe os pedidos e guarda na caixa. responder(pedido) troca a resposta de um caso.
// escoar(sql): tira os pedidos da fila, envia por HTTP e grava a resposta em net._http_response. sql(consulta) devolve linhas.
// GET /caixa devolve o que chegou; antes() roda primeiro. A pilha da prova real (integracao/pilha.mjs) usa isso para levar a fila.
// Também roda sozinho: node correio.mjs <porta>.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

export const CHAVE_FALSA = 'chave-falsa-do-correio-de-prova'
export const NET_MINIMO = `
create schema if not exists net;
create table net.http_request_queue (id bigint generated always as identity, method text not null, url text not null, headers jsonb, body bytea, timeout_milliseconds integer not null);
create table net._http_response (id bigint, status_code integer, content_type text, headers jsonb, content text, timed_out boolean, error_msg text, created timestamptz not null default now());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{"Content-Type": "application/json"}', timeout_milliseconds integer default 5000)
returns bigint language sql volatile as $f$
  insert into net.http_request_queue (method, url, headers, body, timeout_milliseconds) values ('POST', url, headers, convert_to(body::text, 'UTF8'), timeout_milliseconds) returning id $f$;
`
export const LIGAR = (porta) => `insert into vault.decrypted_secrets (name, decrypted_secret) values ('multiplica_resend_envio', '${CHAVE_FALSA}');
update multiplica.email_parametro set envio_url = 'http://127.0.0.1:${porta}/emails';`

export async function resendFalso(porta = 0) {
  const estado = { caixa: [], responder: null, antes: null }
  const servidor = createServer(async (req, res) => {
    const partes = []
    for await (const p of req) partes.push(p)
    const dizer = (status, corpo) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(corpo)) }
    if (req.method === 'GET' && req.url === '/caixa') { await estado.antes?.(); return dizer(200, estado.caixa) }
    const pedido = { caminho: req.url, metodo: req.method, autorizado: req.headers.authorization === `Bearer ${CHAVE_FALSA}`, agente: req.headers['user-agent'], ...JSON.parse(Buffer.concat(partes).toString('utf8') || '{}') }
    // as mesmas recusas do Resend: sem agente, 403; sem chave certa, 401
    if (!pedido.agente) return dizer(403, { name: 'invalid_access', message: 'sem User-Agent' })
    if (!pedido.autorizado) return dizer(401, { name: 'missing_api_key', message: 'chave' })
    const r = estado.responder?.(pedido) || [200, { id: randomUUID() }]
    if (r[0] === 200) estado.caixa.push(pedido)
    dizer(...r)
  })
  servidor.keepAliveTimeout = 0 // conexão parada não fecha: o 1º envio depois de uma pausa se perdia
  await new Promise((ok) => servidor.listen(porta, '127.0.0.1', ok))
  return Object.assign(estado, { porta: servidor.address().port, fechar: () => { servidor.closeAllConnections(); servidor.close() } })
}

const texto = (v) => (v == null ? 'null' : `convert_from(decode('${Buffer.from(String(v)).toString('hex')}', 'hex'), 'UTF8')`)
export async function escoar(sql) {
  const fila = await sql(`with x as (delete from net.http_request_queue returning *) select id, url, headers::text as cab, convert_from(body, 'UTF8') as corpo from x order by id`)
  for (const f of fila) {
    let status = null, corpo = null, erro = null
    try { const r = await fetch(f.url, { method: 'POST', headers: JSON.parse(f.cab), body: f.corpo }); status = r.status; corpo = await r.text() } catch (e) { erro = `sem conexão: ${e.cause?.code || e.message}` }
    await sql(`insert into net._http_response (id, status_code, content, timed_out, error_msg) values (${f.id}, ${status ?? 'null'}, ${texto(corpo)}, false, ${texto(erro)}) returning id`)
  }
  return fila.length
}

// As ferramentas das provas 57 e 58: banco com o exemplo e as chamadas, como a tela faz.
export async function bancada() {
  const { bancoCompleto, como, acessoDe, chamar } = await import('./base.mjs')
  const db = await bancoCompleto({ exemplo: true })
  const q = async (sql, args) => (await db.query(sql, args)).rows
  const um = async (sql, args) => Object.values((await q(sql, args))[0])[0]
  let ip = 0
  const ipNovo = () => `198.18.${++ip >> 8}.${ip & 255}`
  const anon = (sql, args, de = ipNovo(), extra = {}) => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r, de, undefined, extra)
  const pedir = (email, de, extra) => anon('select multiplica.senha_codigo_pedir($1) r', [email], de, extra)
  const usar = (email, codigo, nova, de, extra) => anon('select multiplica.senha_codigo_usar($1, $2, $3) r', [email, codigo, nova], de, extra)
  const entrar = (email, senha, de) => anon('select multiplica.entrar($1, $2) r', [email, senha], de)
  const conta = async (email, campos = '') => um(`insert into multiplica.conta (email, nome, senha_hash, trocar_senha) values ($1, 'Conta de Prova', extensions.crypt('senha-antiga-1', extensions.gen_salt('bf', 4)), true) returning id`, [email])
  const situacoes = (email) => q('select situacao s from multiplica.email_envio where para_hash = multiplica.email_hash($1) order by id', [email]).then((r) => r.map((x) => x.s).join())
  // o registro só aceita inclusão: para simular o tempo, a prova desliga o gatilho
  const envelhecer = async (tabela, coluna, tempo, onde = 'true') => { await db.exec(`alter table multiplica.${tabela} disable trigger user; update multiplica.${tabela} set ${coluna} = ${coluna} - interval '${tempo}' where ${onde}; alter table multiplica.${tabela} enable trigger user`) }
  const zerar = () => envelhecer('email_envio', 'quando', '2 days')
  const coord = await acessoDe(db, 'coordenacao.c1@example.com')
  const perfil = await um(`select id from multiplica.perfil where campanha_id = (select campanha_id from multiplica.membro where id = $1) and tipo = 'acesso_total'`, [coord.id])
  const incluir = (email) => chamar(db, coord, `select multiplica.equipe_incluir($1, 'Marina Teste Exemplo', $2, $3) r`, [email, perfil])
  // liga o servidor falso: a chave entra no Vault de prova e o endereço passa a ser o deste computador
  const ligar = async () => { await db.exec(NET_MINIMO); const correio = await resendFalso(); await db.exec(LIGAR(correio.porta)); return correio }
  const levar = async () => { await escoar(q); await db.query('select multiplica.email_conferir()') }
  return { db, q, um, ipNovo, anon, pedir, usar, entrar, conta, situacoes, envelhecer, zerar, coord, incluir, ligar, levar }
}

if (process.argv[1]?.endsWith('correio.mjs')) resendFalso(Number(process.argv[2])).then((r) => console.log(`correio de prova em 127.0.0.1:${r.porta}`))
