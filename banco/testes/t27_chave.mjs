// Prova 27 (onda B2, defeito B1): a mesma chave não grava 2 vezes, e nenhuma função que grava ficou sem a chave.
// 2 chamadas ao mesmo tempo só existem com 2 conexões: essa parte está na prova pela API (banco/LEIA-ME.md, seção 11).
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe, novaSessao } from './base.mjs'
import { randomUUID } from 'node:crypto'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const n = async (sql, args) => (await q(sql, args))[0].n
const chave = (k = randomUUID()) => ({ 'x-multiplica-chave': k })

// ---------- 1. toda função com grant que grava passa pela chave ----------
const ISENTAS = {
  entrar: 'repetir a entrada devolve outra sessão, com o token de que a pessoa precisa', sair: 'encerrar 2 vezes dá no mesmo',
  acesso_conferir: 'leitura do servidor da web',
  convite_abrir: 'leitura do convite; só soma a visita', listas_cadastro: 'leitura pública', municipios_buscar: 'leitura pública',
}
const fns = await q(`select p.proname nome, p.prosrc corpo, p.provolatile v, has_function_privilege('anon', p.oid, 'execute') aberta
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'multiplica'`)
const nomes = new Set(fns.map((f) => f.nome))
const corpo = new Map()
for (const f of fns) corpo.set(f.nome, (corpo.get(f.nome) || '') + '\n' + f.corpo.replace(/--.*$/gm, ''))
const alcanca = (nome, vistos = new Set()) => {
  if (nome === 'chave_repetida') return true
  if (vistos.has(nome)) return false
  vistos.add(nome)
  return [...(corpo.get(nome) || '').matchAll(/\b([a-z_0-9]+)\s*\(/g)].some((m) => nomes.has(m[1]) && alcanca(m[1], vistos))
}
const volateis = [...new Set(fns.filter((f) => f.aberta && f.v === 'v').map((f) => f.nome))]
const semChave = volateis.filter((f) => !alcanca(f) && !(f in ISENTAS))
p.ok('nenhuma função esquecida', semChave.length === 0, `VOLATILE com grant sem a chave e sem isenção: ${semChave.join(', ')}`)
p.ok('nenhuma função esquecida', volateis.length > 60, `a lista tem ${volateis.length} funções VOLATILE com grant`)
p.ok('nenhuma função esquecida', Object.keys(ISENTAS).every((f) => nomes.has(f) && !alcanca(f)), 'toda isenta existe e não usa a chave')
p.ok('nenhuma função esquecida', !alcanca('norm_celular'), 'contraprova: função sem a chave é vista como sem a chave')
console.log(`funções VOLATILE com grant: ${volateis.length}; pela chave: ${volateis.filter((f) => alcanca(f)).length}; isentas com motivo: ${Object.keys(ISENTAS).length}`)

// ---------- 2. gravações com login: mesma chave grava 1 vez, chaves diferentes gravam 2, sem chave grava como antes ----------
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = await n(`select campanha_id n from multiplica.membro where id = $1`, [coord.id])
const pessoa = await n(`select id n from multiplica.pessoa where campanha_id = $1 and nivel = 1 and removido_em is null order by seq limit 1`, [c1])
let s = 0
const GRAVACOES = {
  gasto_incluir: { conta: `select count(*)::int n from multiplica.gasto`, sql: 'gasto_incluir($1, $2)', args: () => [{ tipo_gasto: 'material', valor_combinado: 100, pessoa }] },
  aliado_gravar: { conta: `select count(*)::int n from multiplica.aliado`, sql: 'aliado_gravar($1, $2)', args: () => [{ nome: 'Aliado de prova ' + ++s, cargo: 'vereador', base: 10, forca: 'forte', relacao: 'sem_partido' }] },
  perfil_criar: { conta: `select count(*)::int n from multiplica.perfil`, sql: 'perfil_criar($1, $2)', args: () => [{ nome: 'Perfil da chave ' + ++s, destinos: ['inicio'] }] },
  regiao_criar: { conta: `select count(*)::int n from multiplica.regiao`, sql: `regiao_criar($1, $2, 0)`, args: () => ['Região da chave ' + ++s] },
  pessoa_acao: { conta: `select count(*)::int n from multiplica.contato_feito`, sql: `pessoa_acao($1, array[$2]::uuid[], 'registrar_contato', '{"tipo":"ligacao","resultado":"respondeu"}')`, args: () => [pessoa] },
}
for (const [f, g] of Object.entries(GRAVACOES)) {
  const vai = (args, extra) => chamar(db, coord, `select multiplica.${g.sql} r`, args, extra)
  const conta = async (fn) => { const a = await n(g.conta); const r = await fn(); return [(await n(g.conta)) - a, r] }
  try {
    const args = g.args(); const k = chave()
    const [d1] = await conta(() => vai(args, k))
    const [d2, e2] = await conta(() => erroDe(vai(args, k)))
    p.ok('mesma chave', d1 === 1 && d2 === 0 && e2 === 'gravacao_repetida', `${f}: 1ª grava ${d1}, 2ª grava ${d2} e responde ${e2}`)
    const [d3] = await conta(async () => { await vai(g.args(), chave()); await vai(g.args(), chave()) })
    p.ok('chaves diferentes', d3 === 2, `${f}: 2 chaves gravam ${d3}`)
    const [d4] = await conta(async () => { await vai(g.args()); await vai(g.args()) })
    p.ok('sem a chave', d4 === 2, `${f}: sem a chave, 2 chamadas gravam ${d4}, como antes`)
  } catch (e) { p.ok('mesma chave', false, `${f}: ${e.message}`) }
}

// ---------- 3. dono da chave, prazo, falha e formato ----------
const gasto = (extra, token, valor = 100) => como(db, 'anon', coord.usuario,
  async (tx) => (await tx.query('select multiplica.gasto_incluir($1, $2) r', [coord.id, { tipo_gasto: 'material', valor_combinado: valor, pessoa }])).rows[0].r, undefined, token, extra)
const k1 = chave()
await gasto(k1)
const outra = await novaSessao(db, coord.usuario)
p.ok('dono da chave', (await erroDe(gasto(k1, outra))) === null, 'a chave de uma sessão não bloqueia outra sessão, nem da mesma conta')
const maiuscula = { 'x-multiplica-chave': k1['x-multiplica-chave'].toUpperCase() }
p.ok('dono da chave', (await erroDe(gasto(maiuscula, outra))) === 'gravacao_repetida', 'a mesma chave em maiúscula é a mesma chave')
await q(`update multiplica.gravacao_chave set quando = now() - interval '23 hours 59 minutes'`)
p.ok('prazo de 24 horas', (await erroDe(gasto(k1, outra))) === 'gravacao_repetida', '23h59 depois ainda é repetida')
await q(`update multiplica.gravacao_chave set quando = now() - interval '24 hours 1 minute'`)
p.ok('prazo de 24 horas', (await erroDe(gasto(k1, outra))) === null, '24h01 depois a chave vale de novo')
p.ok('prazo de 24 horas', (await erroDe(gasto(k1, outra))) === 'gravacao_repetida', 'e o prazo recomeça')
const k2 = chave()
const recusa = await erroDe(gasto(k2, undefined, -5))
p.ok('falha solta a chave', recusa !== null && recusa !== 'gravacao_repetida' && (await erroDe(gasto(k2))) === null, `gravação recusada (${recusa}) não gasta a chave: o reenvio corrigido grava`)
p.ok('formato', (await erroDe(gasto(chave('abc')))) === 'chave_invalida', 'chave fora do formato UUID: chave_invalida')
p.ok('formato', (await erroDe(gasto(chave('')))) === null, 'cabeçalho vazio vale como sem a chave')
const forjada = await erroDe(gasto(chave(), 'f'.repeat(64)))
p.ok('dono da chave', forjada === 'sessao_invalida', `sessão que não existe não guarda chave (${forjada})`)
const guardado = await q(`select chave_hash, dono from multiplica.gravacao_chave`)
p.ok('só o hash', guardado.length > 0 && guardado.every((g) => /^[0-9a-f]{64}$/.test(g.chave_hash) && !JSON.stringify(g).includes(k1['x-multiplica-chave'])), 'a tabela guarda só hash e hora')
p.ok('só o hash', /permission denied/.test(await erroDe(como(db, 'anon', null, (tx) => tx.query('select * from multiplica.gravacao_chave')))), 'anon não lê a tabela')
const ler = await db.transaction(async (tx) => {
  await tx.exec('set transaction read only'); await tx.exec('set local role anon')
  await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'x-multiplica-sessao': outra, ...chave() })])
  return (await tx.query('select multiplica.meus_acessos() r')).rows[0].r
})
p.ok('leitura', Array.isArray(ler), 'em transação só de leitura a chave é ignorada, sem erro')

// ---------- 4. limpeza sem tarefa agendada ----------
await q(`insert into multiplica.gravacao_chave (chave_hash, dono, quando) select encode(extensions.digest(i::text, 'sha256'), 'hex'), repeat('a', 64), now() - interval '2 days' from generate_series(1, 500) i`)
let voltas = 0
while (await n(`select count(*)::int n from multiplica.gravacao_chave where quando < now() - interval '24 hours'`) && voltas < 3000) {
  await chamar(db, coord, 'select multiplica.meus_acessos() r where $1::uuid is not null', [], chave()); voltas++
}
p.ok('limpeza', voltas < 3000, `as chaves vencidas saíram depois de ${voltas} gravações (1 limpeza a cada 100, em média)`)

// ---------- 5. convite público ----------
const slug = await n(`select slug n from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and ativo and (validade is null or validade > now()) limit 1`, [c1])
const mun = await n(`select municipio_cod n from multiplica.pessoa where id = $1`, [pessoa])
const convidar = (nome, cel, extra, ip) => como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.convite_cadastrar($1, $2) r',
  [slug, { nome, celular: cel, pais: 'BR', municipio: mun, tem_16_anos: true, consentimentos: { cadastro: true } }])).rows[0].r, ip, undefined, extra)
const total = () => n(`select count(*)::int n from multiplica.pessoa`)
const t0 = await total(); const kc = chave()
const r1 = await convidar('Prova Da Chave', '11900007001', kc); const r2 = await convidar('Prova Da Chave', '11900007001', kc)
p.ok('convite público', r1.ok && r2.erro === 'gravacao_repetida' && r2.link === r1.slug && (await total()) === t0 + 1, `2 envios iguais: 1 pessoa; o 2º responde ${r2.erro} com o link de quem enviou`)
const r3 = await convidar('Outra Da Chave', '11900007002', kc)
p.ok('convite público', r3.erro === 'gravacao_repetida' && !('link' in r3) && (await total()) === t0 + 1, 'a mesma chave com outro celular não grava e não mostra link')
const r4 = await convidar('Outra Da Chave', '11900007002', kc, '203.0.113.77')
p.ok('convite público', r4.ok, 'a mesma chave de outra origem grava')
const kd = chave()
const r5 = await convidar('Celular De Outra', '11900007001', kd); const r6 = await convidar('Celular De Outra', '11900007003', kd)
p.ok('convite público', r5.erro === 'celular_ja_na_rede' && r6.ok, 'cadastro recusado solta a chave: corrige o celular e grava')
const ke = chave()
const r7 = await convidar('X', '11900007004', ke); const r8 = await convidar('Nome Corrigido', '11900007004', ke)
p.ok('convite público', r7.ok === false && r8.ok, `nome recusado (${r7.erro}) solta a chave`)
const pedidos = () => n(`select count(*)::int n from multiplica.pedido_titular`)
const pedir = (extra) => como(db, 'anon', null, async (tx) => (await tx.query(`select multiplica.titular_pedir($1, 'BR', '11900007001', 'parar_mensagens') r`, [r1.slug])).rows[0].r, undefined, undefined, extra)
const p0 = await pedidos(); const kt = chave()
const t1 = await pedir(kt); const t2 = await pedir(kt)
p.ok('pedido do titular', t1.ok && t2.erro === 'gravacao_repetida' && (await pedidos()) === p0 + 1, '2 envios iguais: 1 pedido')
p.ok('pedido do titular', (await pedir(chave('abc'))).erro === 'chave_invalida', 'chave fora do formato responde chave_invalida')

process.exit(p.imprimir('Prova 27: chave única por gravação') ? 1 : 0)
