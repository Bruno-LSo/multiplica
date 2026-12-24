// Prova 20 (onda A5): medição com os 3.000 de exemplo, antes (25 migrações, o estado de produção) e depois
// (com 1800 a 1803 e as seguintes) no mesmo processo. pessoas_listar (1ª página e busca por texto), rede_abrir e inicio.
// Critério da tarefa: piora acima de 20% é defeito (com a mesma folga de 1 ms da prova 8, para o ruído de
// chamadas de poucos milissegundos). Mostra também o plano da busca por texto (auto_explain com analyze).
import { bancoCompleto, novoBanco, aplicar, arquivos, como, acessoDe, placar } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const dbAntes = await novoBanco()
await aplicar(dbAntes, 'migracoes', arquivos('migracoes').filter((f) => f < '202612061800'))
await aplicar(dbAntes, 'cargas')
await aplicar(dbAntes, 'exemplo')
// Estatísticas em dia nos 2 bancos, como o autovacuum deixa em produção: sem elas, o plano é um palpite.
for (const x of [db, dbAntes]) await x.exec('analyze')
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
const comNome = (await db.query(`select count(*)::int n from multiplica.pessoa where nome_exibicao is not null`)).rows[0].n
const total = (await db.query(`select count(*)::int n from multiplica.pessoa`)).rows[0].n
console.log(`pessoas: ${total}; com nome de exibição (depois): ${comNome}`)

const casos = [
  ['pessoas_listar 1ª página, Acesso total c1', coord, `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`],
  ['pessoas_listar 1ª página, Liderança c1', lid, `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`],
  ['pessoas_listar texto "prado", Acesso total c1', coord, `select multiplica.pessoas_listar($1, '{"texto": "prado"}'::jsonb, 1) r`],
  ['pessoas_listar texto "ana", Acesso total c1', coord, `select multiplica.pessoas_listar($1, '{"texto": "ana"}'::jsonb, 1) r`],
  ['pessoas_listar texto "prado", Liderança c1', lid, `select multiplica.pessoas_listar($1, '{"texto": "prado"}'::jsonb, 1) r`],
  ['rede_abrir, Acesso total c1 (raízes)', coord, 'select multiplica.rede_abrir($1) r'],
  ['rede_abrir, Liderança c1', lid, 'select multiplica.rede_abrir($1) r'],
  ['inicio, Acesso total c1', coord, 'select multiplica.inicio($1) r'],
  ['inicio, Liderança c1', lid, 'select multiplica.inicio($1) r'],
]
const fmt = (n) => n.toFixed(1).replace('.', ',')
// Estimador pareado: 61 pares de chamadas alternadas (antes, depois; depois, antes), mediana de cada lado.
// A alternância 1 a 1 cancela a variação de carga da máquina, que no estimador por blocos mudou o caso que falha
// a cada rodada (mesma configuração de -10% a +51%). O critério de 20% e a folga de 1 ms continuam os mesmos.
const uma = async (base, a, sql) => { const t0 = performance.now(); await como(base, 'authenticated', a.usuario, (tx) => tx.query(sql, [a.id])); return performance.now() - t0 }
const med = (v) => { const s = [...v].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const pareado = async (a, sql) => {
  for (let i = 0; i < 3; i++) { await uma(dbAntes, a, sql); await uma(db, a, sql) }
  const am = [], dm = []
  for (let i = 0; i < 61; i++) {
    if (i % 2) { am.push(await uma(dbAntes, a, sql)); dm.push(await uma(db, a, sql)) } else { dm.push(await uma(db, a, sql)); am.push(await uma(dbAntes, a, sql)) }
  }
  return [med(am), med(dm)]
}
const p = placar()
console.log('\nAntes (25 migrações) e depois (com 1800 a 1803 e as seguintes), mediana de 61 pares de chamadas alternadas, ms:')
console.log('  ' + 'chamada'.padEnd(48) + 'antes'.padStart(9) + 'depois'.padStart(9) + 'variação'.padStart(10))
for (const [nome, a, sql] of casos) {
  const [antes, depois] = await pareado(a, sql)
  const v = (depois / antes - 1) * 100
  console.log('  ' + nome.padEnd(48) + fmt(antes).padStart(9) + fmt(depois).padStart(9) + (fmt(v) + '%').padStart(10))
  p.ok('antes e depois', v <= 20 || depois - antes < 1, `${nome}: ${fmt(antes)} ms antes, ${fmt(depois)} ms depois (${fmt(v)}%)`)
}
// A mesma busca dá o mesmo total nos 2 bancos quando o texto não está em nenhum nome de exibição.
const tot = async (base) => (await como(base, 'authenticated', coord.usuario, (tx) => tx.query(`select multiplica.pessoas_listar($1, '{"texto": "prado"}'::jsonb, 1) r`, [coord.id]))).rows[0].r.total
const [ta, td] = [await tot(dbAntes), await tot(db)]
p.ok('busca', ta === td && ta > 0, `"prado": ${ta} antes e ${td} depois`)
await dbAntes.close()

// Plano da busca por texto: o índice de trigramas segue em nome_busca.
const idx = (await db.query(`select indexdef from pg_indexes where schemaname = 'multiplica' and indexname = 'pessoa_busca_trgm_idx'`)).rows[0]?.indexdef
p.ok('índice', /gin \(nome_busca extensions\.gin_trgm_ops\)|gin \(nome_busca gin_trgm_ops\)/.test(idx || ''), `índice mantido: ${idx}`)
await db.exec(`load 'auto_explain';
  set auto_explain.log_min_duration = 0; set auto_explain.log_nested_statements = on;
  set auto_explain.log_analyze = on; set auto_explain.log_buffers = off; set auto_explain.log_timing = on;
  set client_min_messages = log;`)
for (const texto of ['prado', 'paulinha']) {
  const msgs = []
  await como(db, 'authenticated', coord.usuario, (tx) => tx.query(`select multiplica.pessoas_listar($1, $2::jsonb, 1) r`, [coord.id, JSON.stringify({ texto })], { onNotice: (n) => msgs.push(n.message) }))
  const f = msgs.filter((m) => m.startsWith('duration') && /from conta_pessoas\(/.test(m))
    .map((m) => ({ ms: parseFloat(m.match(/duration: ([\d.]+) ms/)[1]), texto: m })).sort((x, y) => y.ms - x.ms)[0]
  console.log(`\n===== plano de pessoas_listar com texto "${texto}" (conta única): ${fmt(f.ms)} ms`)
  console.log(f.texto.split('\n').filter((l) => /^\s*(->|Aggregate|Result|Seq Scan|Index|Bitmap|Filter|Recheck|SubPlan|InitPlan|Rows Removed|Hash|Nested|Sort|Limit|Index Cond)/.test(l)).slice(0, 30).join('\n'))
}
// Plano só da condição da busca, fora da função, para ver qual índice o planejador escolhe com 3.000 pessoas.
await db.exec(`set client_min_messages = notice; set auto_explain.log_min_duration = -1;`)
const c1 = (await db.query(`select campanha_id c from multiplica.membro where id = $1`, [coord.id])).rows[0].c
const plano = (await db.query(`explain (costs off) select id from multiplica.pessoa p
  where p.campanha_id = $1 and p.removido_em is null and p.nome_busca like '%' || multiplica.like_seguro(multiplica.sem_acento('paulinha')) || '%'`, [c1])).rows.map((r) => r['QUERY PLAN'])
console.log('\nplano da condição da busca, 3.000 pessoas:\n  ' + plano.join('\n  '))

process.exit(p.imprimir('Prova 20: antes e depois da onda A5') ? 1 : 0)
