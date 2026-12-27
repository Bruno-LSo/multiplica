// Prova 42 (onda B5): tempo das leituras tocadas antes (migração 59) e depois, com as pessoas do exemplo.
// 1 banco só, com os mesmos dados: em cada rodada as migrações 60 a 63 entram ou saem pela volta, em ordem alternada.
// Critério: mediana até 20% ou 1 ms acima, como na prova 26. O tempo com 30.000 pessoas, no Postgres 17, está no LEIA-ME,
// seção 11.5. Uso: node t42_medicao_b5.mjs [rodadas, padrão 6]
import { bancoCompleto, aplicar, arquivos, acessoDe, como, placar } from './base.mjs'

const RODADAS = Number(process.argv[2] || 6), VEZES = 5
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612280000' && f < '202612290000')
const db = await bancoCompleto({ exemplo: true })
// a medida é da 59 para a 63: as migrações seguintes saem antes, da mais nova para a mais antiga
await aplicar(db, 'voltas', arquivos('migracoes').filter((f) => f > '202612290000').reverse())
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const n = Number((await db.query('select count(*) n from multiplica.pessoa where removido_em is null')).rows[0].n)
p.ok('massa', novas.length === 4 && n >= 1000, `${novas.length} migrações, ${n} pessoas`)
const casos = [['Acesso total', coord, 'inicio($1)'], ['Liderança', lider, 'inicio($1)'], ['Acesso total', coord, 'meta_listar($1)'], ['Acesso total', coord, `pessoas_listar($1, '{}', 1)`],
  ['Acesso total', coord, `pessoas_listar($1, '{"consentimento":"mensagens"}', 1)`], ['Acesso total', coord, `mapa_dados($1, 'rede_total', null, '{"situacao":"pendente"}')`],
  ['Acesso total', coord, `rede_abrir($1, null, '{}', true)`], ['Acesso total', coord, `planilha_pagina($1, 'pessoas', '{}')`], ['Acesso total', coord, 'gasto_listar($1)']]
const med = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)], fmt = (x) => x.toFixed(1).replace('.', ',')
const uma = async (a, s) => { const t = performance.now(); await como(db, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s}`, [a.id])); return performance.now() - t }
await db.exec('analyze')
const m = casos.map(() => ({ antes: [], depois: [] }))
for (let r = 0; r < RODADAS; r++) {
  for (const lado of r % 2 ? ['antes', 'depois'] : ['depois', 'antes']) {
    await aplicar(db, lado === 'antes' ? 'voltas' : 'migracoes', lado === 'antes' ? [...novas].reverse() : novas)
    for (const [i, [, a, s]] of casos.entries()) { await uma(a, s); for (let k = 0; k < VEZES; k++) m[i][lado].push(await uma(a, s)) }
    if (lado === 'depois' && r % 2) await aplicar(db, 'voltas', [...novas].reverse()) // a próxima rodada começa pela ida
    if (lado === 'antes' && r % 2 === 0) await aplicar(db, 'migracoes', novas) // e a seguinte, pela volta
  }
}
console.log(`\n${n} pessoas. Mediana de ${RODADAS * VEZES} chamadas de cada lado, ms`)
for (const [i, [quem, , s]] of casos.entries()) {
  const x = med(m[i].antes), y = med(m[i].depois)
  console.log(`  ${`${quem}: ${s}`.slice(0, 74).padEnd(76)}${fmt(x).padStart(8)}${fmt(y).padStart(8)}`)
  p.ok('antes e depois', x > 0 && (y <= x * 1.2 || y - x < 1), `${quem}, ${s}: ${fmt(x)} antes, ${fmt(y)} depois`)
}
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 42: tempo antes e depois da onda B5') ? 1 : 0)
