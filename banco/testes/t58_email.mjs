// Prova 58 (onda B12): o envio de e-mail. Um servidor falso faz o papel do Resend (correio.mjs).
// Confere o pedido (remetente, destinatário, sem senha), a falta de chave, os limites, o resultado assíncrono, as falhas,
// quem pode ler o registro e que a chave não sai por função nenhuma.
import { placar, como, acessoDe, chamar, erroDe } from './base.mjs'
import { bancada, CHAVE_FALSA } from './correio.mjs'

const p = placar()
const { db, q, um, pedir, usar, entrar, conta, situacoes, envelhecer, zerar, coord, incluir, ligar, levar } = await bancada()
let r, m

// ---------- sem chave e sem pg_net: tudo segue como antes ----------
r = await incluir('sem.chave@example.com')
p.ok('sem chave', r.aviso_email === 'nao_configurado' && !!r.senha_inicial && await situacoes('sem.chave@example.com') === 'nao_configurado', `a conta nasce e o registro diz: ${r.aviso_email}`)
const e1 = await pedir('sem.chave@example.com'), e2 = await pedir('ninguem@example.com')
p.ok('sem chave', e1.erro === 'email_nao_configurado' && JSON.stringify(e1) === JSON.stringify(e2), `o pedido de código manda falar com a equipe, igual com e sem conta: ${JSON.stringify(e1)}`)
p.ok('sem chave', await um('select multiplica.email_ligado()') === false, 'desligado')


const correio = await ligar()
p.ok('ligado', await um('select multiplica.email_ligado()') === true, 'com a chave e o pg_net')

const NOVA = 'senha-nova-77'
const codigoDe = () => correio.caixa.at(-1).text.match(/^\d{6}$/m)[0]

// ---------- aviso de conta criada e de senha nova ----------
r = await incluir('Marina.Aviso@Example.com')
p.ok('aviso', r.aviso_email === 'pedido' && r.conta_nova === true, 'conta nova pede 1 e-mail')
await levar()
m = correio.caixa.at(-1)
p.ok('aviso', correio.caixa.length === 1 && m.from === 'MultipliqueAi <avisos@multipliqueai.com.br>' && JSON.stringify(m.to) === '["marina.aviso@example.com"]' && m.caminho === '/emails' && m.metodo === 'POST', `remetente e destinatário: ${m.from} ${m.to}`)
p.ok('aviso', !JSON.stringify(m).includes(r.senha_inicial) && /Esqueci a senha/.test(m.text) && m.text.includes('https://multipliqueai.com.br/entrar') && m.html.includes('href="https://multipliqueai.com.br/entrar"'), 'sem a senha, com o endereço e o passo')
p.ok('aviso', Object.keys(m).every((k) => ['caminho', 'metodo', 'autorizado', 'agente', 'from', 'to', 'subject', 'text', 'html'].includes(k)), `nada de rastreio no pedido: ${Object.keys(m)}`)
p.ok('aviso', await situacoes('marina.aviso@example.com') === 'pedido,enviado', 'pedido e resultado em 2 linhas')
const membro = r.acesso
r = await chamar(db, coord, 'select multiplica.equipe_senha_nova($1, $2) r', [membro]); await levar(); m = correio.caixa.at(-1)
p.ok('aviso', r.aviso_email === 'pedido' && /senha anterior não vale mais/.test(m.text) && !JSON.stringify(m).includes(r.senha_inicial), 'senha nova da equipe avisa, sem a senha')
const outra = await acessoDe(db, 'coordenacao.c2@example.com').catch(() => null)
if (outra) {
  const pf2 = await um(`select id from multiplica.perfil where campanha_id = (select campanha_id from multiplica.membro where id = $1) and tipo = 'acesso_total'`, [outra.id])
  const antes = correio.caixa.length
  r = await chamar(db, outra, `select multiplica.equipe_incluir($1, 'Marina Teste Exemplo', 'marina.aviso@example.com', $2) r`, [pf2]); await levar()
  m = correio.caixa.at(-1)
  p.ok('aviso', r.conta_nova === false && r.aviso_email === 'pedido' && correio.caixa.length === antes + 1 && /acesso novo/.test(m.subject) && !/foi criada|senha anterior/.test(m.text), 'conta que já existia recebe só o aviso do acesso novo (migração 82; os casos dele estão na prova 63)')
}
p.ok('aviso', await erroDe(incluir('marina.aviso@example.com')) === 'ja_na_equipe' && (await q('select 1 from net.http_request_queue')).length === 0, 'gravação desfeita não deixa e-mail na fila')
const nomes = (await q(`select nome n from multiplica.campanha union select nome_urna from multiplica.campanha union select nome from multiplica.organizacao union select marca_nome from multiplica.organizacao where marca_nome is not null`)).map((x) => x.n)
p.ok('aviso', !nomes.some((n) => correio.caixa.some((c) => !/acesso novo/.test(c.subject) && (c.subject + c.text + c.html).includes(n))), `fora o do acesso novo, nenhum e-mail cita candidatura, Frente ou partido (${nomes.length} nomes)`)

// ---------- limites ----------
await levar(); await zerar()
await conta('limite@example.com')
const n2 = correio.caixa.length, resp = []
// o limite da pessoa vale para as origens que já entraram na conta (migração 87); as outras têm o teto delas, na prova 71
const casa = (n) => `198.19.58.${n}`; let vez = 0
for (let i = 1; i <= 9; i++) await entrar('limite@example.com', 'senha-antiga-1', casa(i))
const pedirDeCasa = () => pedir('limite@example.com', casa(++vez))
for (let i = 0; i < 4; i++) resp.push(JSON.stringify(await pedirDeCasa()))
await levar()
p.ok('limites', correio.caixa.length === n2 + 3 && new Set(resp).size === 1 && (await situacoes('limite@example.com')).split(',').filter((s) => s === 'recusado_limite').length === 1, 'o 4º na mesma hora é recusado, com a mesma resposta')
const ultimo = codigoDe()
p.ok('limites', (await usar('limite@example.com', ultimo, NOVA)).ok === true, 'a recusa não apaga o último código enviado')
await envelhecer('email_envio', 'quando', '61 minutes')
for (let i = 0; i < 4; i++) await pedirDeCasa()
await levar(); await envelhecer('email_envio', 'quando', '61 minutes'); await pedirDeCasa(); await levar()
p.ok('limites', correio.caixa.length === n2 + 6, `6 por dia para a mesma pessoa: ${correio.caixa.length - n2}`)
await db.exec(`insert into multiplica.email_envio (envio, tipo, para_hash, situacao) select gen_random_uuid(), 'conta_nova', multiplica.email_hash('p' || i), 'pedido' from generate_series(1, 80 - (select count(*)::int from multiplica.email_envio where situacao = 'pedido' and quando > now() - interval '1 day') - 1) i`)
r = await incluir('octogesima@example.com'); const r81 = await incluir('depois.do.limite@example.com')
p.ok('limites', r.aviso_email === 'pedido' && r81.aviso_email === 'recusado_limite' && !!r81.senha_inicial && (await entrar('depois.do.limite@example.com', r81.senha_inicial)).ok, 'o 80º do dia sai, o 81º não, e a conta nasce igual')
p.ok('limites', JSON.stringify(await pedir('limite@example.com')) === resp[0], 'com o dia cheio, a tela recebe a mesma resposta')
await levar(); await zerar()
const deUma = async () => (await q(`select max(quantas) n from multiplica.tentativa where funcao = 'senha_codigo_pedir'`))[0].n
await q(`delete from multiplica.tentativa`); await pedir('ninguem@example.com', '198.19.9.9')
const contou = await deUma()
await q(`update multiplica.tentativa set quantas = 9`)
const decima = await pedir('ninguem@example.com', '198.19.9.9'), muitas = await pedir('ninguem@example.com', '198.19.9.9')
p.ok('limites', contou === 1 && decima.ok === true && muitas.erro === 'muitas_tentativas', '11 pedidos da mesma origem em 10 minutos')

// ---------- falhas do envio ----------
correio.responder = () => [429, { name: 'daily_quota_exceeded', message: 'cota' }]
r = await incluir('cota@example.com'); await levar()
let linha = (await q(`select * from multiplica.email_envio where para_hash = multiplica.email_hash('cota@example.com') and situacao = 'falhou'`))[0]
p.ok('falhas', r.aviso_email === 'pedido' && linha.http_codigo === 429 && linha.motivo === 'daily_quota_exceeded', 'recusa do servidor vira falhou, com o código HTTP')
correio.responder = () => [500, 'texto solto']
await incluir('quinhentos@example.com'); await levar()
p.ok('falhas', await situacoes('quinhentos@example.com') === 'pedido,falhou', 'resposta fora do formato também fecha')
correio.responder = null
await db.exec('alter function net.http_post(text, jsonb, jsonb, jsonb, integer) rename to http_post_x; create function net.http_post(url text, body jsonb, params jsonb default null, headers jsonb default null, timeout_milliseconds integer default 1) returns bigint language plpgsql as $$ begin raise exception $x$fila fora do ar$x$; end $$')
r = await incluir('fila.fora@example.com')
p.ok('falhas', r.aviso_email === 'falhou' && !!r.senha_inicial && (await entrar('fila.fora@example.com', r.senha_inicial)).ok, 'erro na chamada não desfaz a conta')
await db.exec('drop function net.http_post(text, jsonb, jsonb, jsonb, integer); alter function net.http_post_x(text, jsonb, jsonb, jsonb, integer) rename to http_post')
await incluir('sumiu@example.com'); await q('delete from net.http_request_queue'); await db.query('select multiplica.email_conferir()')
p.ok('falhas', await situacoes('sumiu@example.com') === 'pedido', 'sem resposta, espera')
await envelhecer('email_envio', 'quando', '7 hours'); await db.query('select multiplica.email_conferir()'); await db.query('select multiplica.email_conferir()')
p.ok('falhas', await situacoes('sumiu@example.com') === 'pedido,falhou', 'depois de 6 horas, falhou por falta de resposta, 1 vez')

// ---------- quem pode ----------
const interna = ['email_enviar(\'conta_nova\', \'x@example.com\')', 'email_conferir()', 'email_ligado()', 'email_modelo(\'conta_nova\', null, \'https://x.example\')', 'conta_avisar(\'conta_nova\', \'x@example.com\')', 'aviso_email()']
for (const papel of ['anon', 'authenticated']) {
  for (const f of interna) p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, null, (tx) => tx.query(`select multiplica.${f}`)))), `${papel}: ${f}`)
  for (const t of ['email_envio', 'email_parametro', 'senha_codigo']) p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, null, (tx) => tx.query(`select * from multiplica.${t}`)))), `${papel}: tabela ${t}`)
}
p.ok('permissão', await erroDe(chamar(db, coord, 'select multiplica.plataforma_emails() r where $1::uuid is not null')) === 'sem_permissao', 'a equipe não lê o registro')
const adm = await conta('administra@example.com')
await q('update multiplica.conta set trocar_senha = false where id = $1', [adm]); await q('insert into multiplica.plataforma_admin (conta_id) values ($1)', [adm])
const lista = await como(db, 'anon', adm, async (tx) => (await tx.query(`select multiplica.plataforma_emails('{"email":"limite@example.com"}') r`)).rows[0].r)
p.ok('permissão', lista.ligado === true && lista.limite_24h === 80 && lista.linhas.length > 3 && lista.linhas.every((x) => x.tipo === 'senha_codigo') && !JSON.stringify(lista).includes('limite@') && lista.linhas.every((x) => x.para === 'l***@example.com'), 'a administração da plataforma lê, com o endereço mascarado')
for (const s of ['update multiplica.email_envio set motivo = null', 'delete from multiplica.email_envio', 'truncate multiplica.email_envio']) p.ok('só inclusão', await erroDe(db.query(s)) === 'email_so_inclusao', s)
p.ok('só inclusão', /email_parametro/.test(await erroDe(db.query(`update multiplica.email_parametro set envio_url = 'https://outro.example/emails'`))), 'a chave não vai a outro endereço')

// ---------- a chave não vaza ----------
const abertas = await q(`select p.proname n, p.prosrc s from pg_proc p join pg_namespace x on x.oid = p.pronamespace where x.nspname = 'multiplica' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`)
p.ok('chave', abertas.length > 80 && !abertas.some((f) => /multiplica_resend_envio|decrypted_secrets|\bnet\./.test(f.s)), `${abertas.length} funções abertas, nenhuma lê o Vault nem a fila`)
p.ok('chave', (await q(`select p.proname n from pg_proc p join pg_namespace x on x.oid = p.pronamespace where x.nspname = 'multiplica' and p.prosrc ~ 'api\\.resend\\.com|net\\.http_post'`)).map((x) => x.n).join() === 'email_enviar', 'só email_enviar chama o envio')
const tudo = await um(`select string_agg(t, '') from (select x::text t from multiplica.email_envio x union all select x::text from multiplica.auditoria x union all select x::text from multiplica.email_parametro x union all select x::text from net._http_response x) y`)
p.ok('chave', !tudo.includes(CHAVE_FALSA) && !JSON.stringify([lista, resp]).includes(CHAVE_FALSA), 'a chave não está em registro, auditoria nem resposta')
p.ok('chave', !correio.caixa.some((c) => c.autorizado !== true), 'todo pedido foi com a chave')

correio.fechar()
process.exit(p.imprimir('Prova 58: envio de e-mail') ? 1 : 0)
