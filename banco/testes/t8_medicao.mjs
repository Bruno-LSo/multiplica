// Prova 9: medição com os 3.000 de exemplo. Tempo de inicio, pessoas_listar (1ª página), rede_abrir,
// mapa_dados e organizacao_resumo, chamados como authenticated. Mediana de 5 rodadas.
// Plano (auto_explain com analyze) das consultas internas das 3 chamadas mais lentas.
// Onda D: pessoas_listar com os filtros novos (dia, link, sub-rede) e as funções que mudaram, medidas no mesmo
// processo contra um banco sem as migrações 1700 a 1705 (antes e depois lado a lado), e o plano da sub-rede.
import { bancoCompleto, novoBanco, aplicar, arquivos, como, acessoDe, placar, sessaoDe } from './base.mjs'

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
// Filtros novos da onda D: 1 dia, 1 link e a sub-rede de 1 liderança.
const diaRecente = (await db.query(`select to_char((now() at time zone 'America/Sao_Paulo')::date - 3, 'YYYY-MM-DD') d`)).rows[0].d
const lidNo = (await db.query(`select pessoa_id from multiplica.membro where id = $1`, [lid.id])).rows[0].pessoa_id
const filtrosNovos = [
  ['pessoas_listar entrada de 1 dia, Acesso total c1', coord, { entrada_de: diaRecente, entrada_ate: diaRecente }],
  ['pessoas_listar 30 dias, Acesso total c1', coord, { entrada_de: '2026-11-06', entrada_ate: diaRecente }],
  ['pessoas_listar link, Acesso total c1', coord, { link: 'zona-leste-c1' }],
  ['pessoas_listar sub_rede_de, Acesso total c1', coord, { sub_rede_de: lidNo }],
  ['pessoas_listar sub_rede_de + novos_14d, c1', coord, { sub_rede_de: lidNo, chave: 'novos_14d' }],
  ['pessoas_listar sub_rede_de, Liderança c1', lid, { sub_rede_de: lidNo }],
]
for (const [nome, a, f] of filtrosNovos) casos.push([nome, a, `select multiplica.pessoas_listar($1, '${JSON.stringify(f)}'::jsonb, 1) r`])
casos.push(['rede_abrir sub-rede de 1 liderança, c1', coord, `select multiplica.rede_abrir($1, '${lidNo}') r`])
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

// Antes e depois da onda D, no mesmo processo: um banco com as 19 migrações de produção e o mesmo exemplo.
const dbAntes = await novoBanco()
await aplicar(dbAntes, 'migracoes', arquivos('migracoes').filter((f) => f < '202612061700'))
await aplicar(dbAntes, 'cargas')
await aplicar(dbAntes, 'exemplo')
// Estatísticas em dia nos 2 bancos, como o autovacuum deixa em produção: sem elas, o plano é um palpite.
for (const x of [db, dbAntes]) await x.exec('analyze')
const comparaveis = [
  ['inicio, Acesso total c1', coord, 'select multiplica.inicio($1) r'],
  ['inicio, Liderança c1', lid, 'select multiplica.inicio($1) r'],
  ['pessoas_listar 1ª página, Acesso total c1', coord, `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`],
  ['pessoas_listar 1ª página, Liderança c1', lid, `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`],
  ['pessoas_listar fonte + novos_14d, c1', coord, null],
  ['rede_abrir, Acesso total c1', coord, 'select multiplica.rede_abrir($1) r'],
  ['rede_abrir, Liderança c1', lid, 'select multiplica.rede_abrir($1) r'],
  ['rede_abrir sub-rede de 1 liderança, c1', coord, `select multiplica.rede_abrir($1, '${lidNo}') r`],
  ['link_listar, Acesso total c1', coord, 'select multiplica.link_listar($1) r'],
  ['link_listar, Liderança c1', lid, 'select multiplica.link_listar($1) r'],
  ['regiao_listar, Acesso total c1', coord, 'select multiplica.regiao_listar($1) r'],
  ['gasto_listar, Acesso total c1', coord, 'select multiplica.gasto_listar($1) r'],
  ['mapa_dados, Acesso total c1', coord, 'select multiplica.mapa_dados($1) r'],
  ['planilha pessoas, Acesso total c1', coord, `select multiplica.planilha($1, 'pessoas') r`],
]
const fonte = (await db.query(`select fonte_inicial f from multiplica.pessoa where fonte_inicial <> id group by 1 order by count(*) desc limit 1`)).rows[0].f
comparaveis[4][2] = `select multiplica.pessoas_listar($1, '{"fonte": "${fonte}", "chave": "novos_14d"}'::jsonb, 1) r`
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
const pAD = placar()
console.log('\nAntes (19 migrações) e depois (todas, de 1700 a 1705 e da onda A5), mediana de 61 pares de chamadas alternadas, ms:')
console.log('  ' + 'chamada'.padEnd(46) + 'antes'.padStart(9) + 'depois'.padStart(9) + 'variação'.padStart(10))
for (const [nome, a, sql] of comparaveis) {
  const [antes, depois] = await pareado(a, sql)
  const v = (depois / antes - 1) * 100
  // Critério da tarefa (lentidão acima de 20% é defeito): pessoas_listar e rede_abrir. As outras saem para informação.
  const criterio = /^(pessoas_listar|rede_abrir)/.test(nome)
  console.log('  ' + nome.padEnd(46) + fmt(antes).padStart(9) + fmt(depois).padStart(9) + (fmt(v) + '%').padStart(10) + (criterio ? '' : '  (informação)'))
  if (criterio) pAD.ok('antes e depois', v <= 20 || depois - antes < 1, `${nome}: ${fmt(antes)} ms antes, ${fmt(depois)} ms depois (${fmt(v)}%)`)
}
await dbAntes.close()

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
  // Folha: a consulta que embute a conta única (conta_pessoas).
  const folhas = planos.filter((x) => /from conta_pessoas\(/.test(x.texto))
  const soma = folhas.reduce((s, x) => s + x.ms, 0)
  console.log(`\n===== ${t.nome}: ${fmt(t.mediana)} ms. Consultas internas: ${planos.length}; da conta única: ${folhas.length}, somando ${fmt(soma)} ms.`)
  for (const f of folhas.slice(0, 2)) {
    const params = (f.texto.match(/Query Parameters: (.*)/) || [])[1] || ''
    console.log(`--- duração ${fmt(f.ms)} ms; parâmetros: ${params}`)
    console.log(f.texto.split('\n').filter((l) => /^\s*(->|Aggregate|Result|Seq Scan|Index|Bitmap|Filter|Recheck|SubPlan|InitPlan|Rows Removed|Hash|Nested|Sort|Limit)/.test(l)).slice(0, 40).join('\n'))
  }
}
// Plano da consulta da conta única com sub_rede_de (filtro novo da lista e de rede_abrir).
{
  const msgs = []
  await como(db, 'authenticated', coord.usuario, (tx) => tx.query(`select multiplica.pessoas_listar($1, '${JSON.stringify({ sub_rede_de: lidNo })}'::jsonb, 1) r`, [coord.id], { onNotice: (n) => msgs.push(n.message) }))
  const f = msgs.filter((m) => m.startsWith('duration') && /from conta_pessoas\(/.test(m))
    .map((m) => ({ ms: parseFloat(m.match(/duration: ([\d.]+) ms/)[1]), texto: m })).sort((x, y) => y.ms - x.ms)[0]
  console.log(`\n===== plano de pessoas_listar com sub_rede_de (conta única): ${fmt(f.ms)} ms`)
  console.log(f.texto.split('\n').filter((l) => /^\s*(->|Aggregate|Result|Seq Scan|Index|Bitmap|Filter|Recheck|SubPlan|InitPlan|Rows Removed|Hash|Nested|Sort|Limit|Index Cond)/.test(l)).slice(0, 30).join('\n'))
}
await db.exec(`set client_min_messages = notice; set auto_explain.log_min_duration = -1;`)
const falhaAD = pAD.imprimir('Prova 8: antes e depois da onda D')
process.exit(p.imprimir('Prova 8: medição do login') || falhaAD ? 1 : 0)
