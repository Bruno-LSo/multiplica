// Prova 45 (onda B6): tempo das leituras tocadas antes (migração 63) e depois, com as pessoas do exemplo.
// 1 banco só, com os mesmos dados: em cada rodada a migração 64 entra ou sai pela volta, em ordem alternada.
// Critério: mediana até 20% ou 1 ms acima, como na prova 26. O tempo com 30.000 pessoas, no Postgres 17, está no LEIA-ME,
// seção 12. Uso: node t45_medicao_b6.mjs [rodadas, padrão 6]
import { bancoCompleto, aplicar, arquivos, acessoDe, chamar, como, novoAcesso, placar } from './base.mjs'

const RODADAS = Number(process.argv[2] || 6), VEZES = 5
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612290000' && f < '202612300000')
const db = await bancoCompleto({ exemplo: true })
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const n = Number((await db.query('select count(*) n from multiplica.pessoa where removido_em is null')).rows[0].n)
p.ok('massa', novas.length === 1 && n >= 1000, `${novas.length} migrações, ${n} pessoas`)
const [{ c: c1 }] = (await db.query('select campanha_id c from multiplica.membro where id = $1', [coord.id])).rows
const [{ id: regiao }] = (await db.query(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1])).rows
const preso = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'planilhas', 'equipe'], ver: true, preso: true }, { regiao })
const funda = async (a) => (await chamar(db, a, `select multiplica.planilha($1, 'pessoas') r`)).linhas.sort((x, y) => y.nivel - x.nivel)[0].id
const casos = []
for (const [quem, a] of [['Acesso total', coord], ['Liderança', lider], ['Preso à região', preso]]) {
  const id = await funda(a)
  casos.push([quem, a, 'inicio($1)'], [quem, a, `pessoas_listar($1, '{}', 1)`], [quem, a, `liderancas_listar($1, '{}', 1)`], [quem, a, `rede_abrir($1, '${id}')`], [quem, a, `pessoa_abrir($1, '${id}')`])
  if (a !== lider) casos.push([quem, a, `planilha_pagina($1, 'pessoas', '{}')`], [quem, a, 'equipe_listar($1)'])
}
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
process.exit(p.imprimir('Prova 45: tempo antes e depois da onda B6') ? 1 : 0)
