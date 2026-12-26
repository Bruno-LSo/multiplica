// Prova 39 (onda B4): tempo das 8 funções com o erro tratado, antes (migração 55) e depois, com as pessoas do exemplo.
// 1 banco só, com os mesmos dados: em cada rodada as migrações 56 a 59 entram ou saem pela volta, em ordem alternada.
// Cada chamada grava e se desfaz. Critério: mediana até 20% ou 1 ms acima, como na prova 26. O tempo com 30.000 pessoas,
// no Postgres 17, está no LEIA-ME, seção 11.4. Uso: node t39_medicao_b4.mjs [rodadas, padrão 6]
import { bancoCompleto, aplicar, arquivos, acessoDe, chamar, como, placar } from './base.mjs'

const RODADAS = Number(process.argv[2] || 6), VEZES = 7
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612270000' && f < '202612280000')
const db = await bancoCompleto({ exemplo: true })
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), org = await acessoDe(db, 'partido-admin@example.com')
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
const perfil = await fn(coord, 'perfil_criar($1, $2)', [{ nome: 'Perfil da Prova', destinos: ['pessoas'] }]), regiao = await fn(coord, `regiao_criar($1, 'Região da Prova', 0)`)
const gasto = await fn(coord, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'material', valor_combinado: 100 }])
const casos = [[coord, 'perfil_criar($1, $2)', [{ nome: 'Perfil Novo', destinos: [] }]], [coord, 'perfil_mudar($1, $2, $3)', [perfil, { nome: 'Perfil Dois' }]], [coord, 'regiao_criar($1, $2, 0)', ['Região Nova']],
  [coord, 'regiao_mudar($1, $2, $3)', [regiao, { nome: 'Região Dois' }]], [coord, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'material', valor_combinado: 10 }]], [coord, 'pagamento_incluir($1, $2, $3)', [gasto, { valor: 10, forma: 'pix' }]],
  [coord, `link_criar($1, 'link-da-medida', 'nomeado', 'Link')`, []], [org, 'organizacao_ajustar($1, $2)', [{ marca_nome: 'Marca' }]]]
const med = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)], fmt = (x) => x.toFixed(2).replace('.', ',')
const uma = (a, s, args) => como(db, 'anon', a.usuario, async (tx) => { const t = performance.now(); await tx.query(`select multiplica.${s}`, [a.id, ...args]); const d = performance.now() - t; await tx.rollback(); return d })
await db.exec('analyze')
const m = casos.map(() => ({ antes: [], depois: [] }))
for (let r = 0; r < RODADAS; r++) {
  for (const lado of r % 2 ? ['antes', 'depois'] : ['depois', 'antes']) {
    await aplicar(db, lado === 'antes' ? 'voltas' : 'migracoes', lado === 'antes' ? [...novas].reverse() : novas)
    for (const [i, [a, s, args]] of casos.entries()) { await uma(a, s, args); for (let k = 0; k < VEZES; k++) m[i][lado].push(await uma(a, s, args)) }
  }
}
console.log(`\nMediana de ${RODADAS * VEZES} chamadas de cada lado, ms`)
for (const [i, [, s]] of casos.entries()) {
  const x = med(m[i].antes), y = med(m[i].depois), nome = s.split('(')[0]
  console.log(`  ${nome.padEnd(24)}${fmt(x).padStart(8)}${fmt(y).padStart(8)}`)
  p.ok('antes e depois', x > 0 && (y <= x * 1.2 || y - x < 1), `${nome}: ${fmt(x)} antes, ${fmt(y)} depois`)
}
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 39: tempo antes e depois da onda B4') ? 1 : 0)
