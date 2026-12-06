// Prova 9: medição com os 3.000 de exemplo. Tempo de inicio, pessoas_listar (1ª página), rede_abrir,
// mapa_dados e organizacao_resumo, chamados como authenticated. Mediana de 5 rodadas.
// Plano (auto_explain com analyze) das consultas internas das 3 chamadas mais lentas.
import { bancoCompleto, como, acessoDe, placar, sessaoDe } from './base.mjs'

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

// Login: entrar (custo do bcrypt) e conta_atual() por chamada, com 50.000 sessões gravadas.
const p = placar()
await db.query(`insert into multiplica.sessao (token_hash, conta_id, criada_em, usada_em, expira_em)
  select encode(extensions.digest('carga-' || g, 'sha256'), 'hex'), $1, now(), now(), now() + interval '7 days'
    from generate_series(1, 50000) g`, [coord.usuario])
await db.exec('analyze multiplica.sessao; analyze multiplica.conta;')
const nSess = (await db.query(`select count(*)::int n from multiplica.sessao`)).rows[0].n
const ini = (await db.query(`select multiplica.plataforma_iniciar('Medicao Teste Exemplo', 'medicao@example.com') r`)).rows[0].r
const msE = []
for (let i = 0; i < 7; i++) {
  const t0 = performance.now()
  const r = await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.entrar($1, $2) r', ['medicao@example.com', ini.senha_inicial])).rows[0].r, `198.18.9.${i + 1}`)
  msE.push(performance.now() - t0)
  if (!r.ok) throw new Error('entrar falhou na medição')
}
msE.sort((x, y) => x - y)
console.log(`\nentrar (senha certa, bcrypt custo 10), 7 rodadas: mediana ${fmt(msE[3])} ms, mínimo ${fmt(msE[0])}, máximo ${fmt(msE[6])}`)
const tok = await sessaoDe(db, coord.usuario)
const N = 2000
const porChamada = await db.transaction(async (tx) => {
  await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'x-multiplica-sessao': tok })])
  const r = await tx.query(`select multiplica.conta_atual() u`)
  if (r.rows[0].u !== coord.usuario) throw new Error('conta_atual devolveu outra conta')
  const notas = []
  await tx.query(`do $$ declare t0 timestamptz := clock_timestamp(); begin
      for i in 1..${N} loop perform multiplica.conta_atual(); end loop;
      raise notice '%', extract(epoch from clock_timestamp() - t0) * 1000; end $$`, [], { onNotice: (n) => notas.push(n.message) })
  return parseFloat(notas[0]) / N
})
console.log(`conta_atual(): ${N} chamadas com ${nSess.toLocaleString('pt-BR')} sessões gravadas: ${porChamada.toFixed(3).replace('.', ',')} ms por chamada`)
p.ok('medição do login', porChamada < 2, `conta_atual() abaixo de 2 ms por chamada (${porChamada.toFixed(3).replace('.', ',')} ms)`)
p.ok('medição do login', msE[3] < 1000, `entrar abaixo de 1 s (mediana ${fmt(msE[3])} ms)`)
const plano = (await db.query(`explain (analyze, costs off, timing off, summary off)
  select s.conta_id, s.usada_em, c.trocar_senha from multiplica.sessao s join multiplica.conta c on c.id = s.conta_id
   where s.token_hash = encode(extensions.digest($1, 'sha256'), 'hex') and s.encerrada_em is null and s.expira_em > now()
     and s.usada_em > now() - interval '12 hours' and c.ativo`, [tok])).rows.map((r) => r['QUERY PLAN'])
console.log('plano da busca da sessão (a mesma consulta de conta_atual):\n  ' + plano.join('\n  '))
p.ok('medição do login', plano.some((l) => /Index Scan using sessao_pkey/.test(l)) && !plano.some((l) => /Seq Scan on sessao/.test(l)), 'a busca usa o índice da chave de sessao, sem varrer a tabela')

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
process.exit(p.imprimir('Prova 8: medição do login') ? 1 : 0)
