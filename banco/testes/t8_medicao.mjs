// Prova 9: medição com os 3.000 de exemplo. Tempo de inicio, pessoas_listar (1ª página), rede_abrir,
// mapa_dados e organizacao_resumo, chamados como authenticated. Mediana de 5 rodadas.
// Plano (auto_explain com analyze) das consultas internas das 3 chamadas mais lentas.
import { bancoCompleto, como, acessoDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
const part = await acessoDe(db, 'partido-admin@example.com')
const frente = await acessoDe(db, 'frente-numeros@example.com')

const casos = [
  ['inicio, Acesso total c1', coord, 'select multiplica.inicio($1) r'],
  ['inicio, Liderança c1', lid, 'select multiplica.inicio($1) r'],
  ['pessoas_listar 1ª página, Acesso total c1', coord, `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`],
  ['pessoas_listar 1ª página, Liderança c1', lid, `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`],
  ['rede_abrir, Acesso total c1 (raízes)', coord, 'select multiplica.rede_abrir($1) r'],
  ['rede_abrir, Liderança c1', lid, 'select multiplica.rede_abrir($1) r'],
  ['mapa_dados, Acesso total c1', coord, 'select multiplica.mapa_dados($1) r'],
  ['mapa_dados, Liderança c1', lid, 'select multiplica.mapa_dados($1) r'],
  ['organizacao_resumo, Partido (c1 e c2)', part, 'select multiplica.organizacao_resumo($1) r'],
  ['organizacao_resumo, Frente (c2 e c3)', frente, 'select multiplica.organizacao_resumo($1) r'],
]
const rodar = (a, sql) => como(db, 'authenticated', a.usuario, (tx) => tx.query(sql, [a.id]))

const tempos = []
for (const [nome, a, sql] of casos) {
  await rodar(a, sql) // aquecimento
  const ms = []
  for (let i = 0; i < 5; i++) { const t0 = performance.now(); await rodar(a, sql); ms.push(performance.now() - t0) }
  ms.sort((x, y) => x - y)
  tempos.push({ nome, a, sql, mediana: ms[2], min: ms[0], max: ms[4] })
}
const fmt = (n) => n.toFixed(1).replace('.', ',')
console.log('\nMedição (PGlite 0.6.1, Postgres 19 em WebAssembly, 1 processo, ms):')
console.log('  ' + 'chamada'.padEnd(46) + 'mediana'.padStart(9) + 'mínimo'.padStart(9) + 'máximo'.padStart(9))
for (const t of tempos) console.log('  ' + t.nome.padEnd(46) + fmt(t.mediana).padStart(9) + fmt(t.min).padStart(9) + fmt(t.max).padStart(9))

// Plano das 3 mais lentas: auto_explain registra cada consulta interna com o tempo e o plano.
await db.exec(`load 'auto_explain';
  set auto_explain.log_min_duration = 0; set auto_explain.log_nested_statements = on;
  set auto_explain.log_analyze = on; set auto_explain.log_buffers = off; set auto_explain.log_timing = on;
  set client_min_messages = log;`)
const lentas = [...tempos].sort((x, y) => y.mediana - x.mediana).slice(0, 3)
for (const t of lentas) {
  const msgs = []
  await como(db, 'authenticated', t.a.usuario, (tx) => tx.query(t.sql, [t.a.id], { onNotice: (n) => msgs.push(n.message) }))
  const planos = msgs.filter((m) => m.startsWith('duration'))
    .map((m) => ({ ms: parseFloat(m.match(/duration: ([\d.]+) ms/)[1]), texto: m }))
    .sort((x, y) => y.ms - x.ms)
  // Folha: a consulta da conta única (corpo de pessoas_filtradas).
  const folhas = planos.filter((x) => /from pessoa p\s/.test(x.texto))
  const soma = folhas.reduce((s, x) => s + x.ms, 0)
  console.log(`\n===== ${t.nome}: ${fmt(t.mediana)} ms. Consultas internas: ${planos.length}; da conta única: ${folhas.length}, somando ${fmt(soma)} ms.`)
  for (const f of folhas.slice(0, 2)) {
    const params = (f.texto.match(/Query Parameters: (.*)/) || [])[1] || ''
    console.log(`--- duração ${fmt(f.ms)} ms; parâmetros: ${params}`)
    console.log(f.texto.split('\n').filter((l) => /^\s*(->|Aggregate|Result|Seq Scan|Index|Bitmap|Filter|Recheck|SubPlan|InitPlan|Rows Removed|Hash|Nested|Sort|Limit)/.test(l)).slice(0, 40).join('\n'))
  }
}
await db.exec(`set client_min_messages = notice; set auto_explain.log_min_duration = -1;`)
