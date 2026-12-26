// Prova 36 (onda B3): tempo de inicio e meus_acessos antes (migração 50) e depois, com as pessoas do exemplo.
// 1 banco só, com os mesmos dados: em cada rodada as migrações 51 a 55 entram ou saem pela volta, em ordem alternada.
// Critério: mediana até 20% ou 1 ms acima, como na prova 26. O tempo com 30.000 pessoas, no Postgres 17, está no LEIA-ME,
// seção 11.3. Uso: node t36_medicao_b3.mjs [rodadas, padrão 6]
import { bancoCompleto, aplicar, arquivos, acessoDe, como, novoAcesso, placar } from './base.mjs'

const RODADAS = Number(process.argv[2] || 6), VEZES = 7
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612260000' && f < '202612270000')
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = (await q('select campanha_id c from multiplica.membro where id = $1', [coord.id]))[0].c
const n = Number((await q('select count(*) n from multiplica.pessoa where campanha_id = $1 and removido_em is null', [c1]))[0].n)
p.ok('massa', n >= 1000, `${n} pessoas`)
// 40 pedidos de acesso abertos: mais do que uma equipe recebe de uma vez
const lider = (await q(`select id from multiplica.perfil where campanha_id = $1 and tipo = 'lideranca'`, [c1]))[0].id
const slug = (await q(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' limit 1`, [c1]))[0].slug
const pedidos = () => q(`insert into multiplica.pedido_acesso (campanha_id, pessoa_id, link_slug, perfil_id) select campanha_id, id, $2, $3 from multiplica.pessoa where campanha_id = $1 and removido_em is null and nivel > 1 order by seq desc limit 40`, [c1, slug, lider])
const regiao = (await q(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1]))[0].id
const casos = [['Acesso total', coord, 'inicio($1)'], ['Liderança', await acessoDe(db, 'lideranca1.c1@example.com'), 'inicio($1)'],
  ['preso à região, com Equipe', await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'equipe'], ver: true, preso: true }, { regiao }), 'inicio($1)'],
  ['Acesso total', coord, 'meus_acessos() r where $1::uuid is not null'], ['Partido', await acessoDe(db, 'partido-admin@example.com'), 'meus_acessos() r where $1::uuid is not null']]
const med = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)], fmt = (x) => x.toFixed(1).replace('.', ',')
const uma = async (a, s) => { const t = performance.now(); await como(db, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s}`, [a.id])); return performance.now() - t }
for (const quantos of [0, 40]) {
  if (quantos) await pedidos()
  await db.exec('analyze')
  const m = casos.map(() => ({ antes: [], depois: [] }))
  for (let r = 0; r < RODADAS; r++) {
    for (const lado of r % 2 ? ['antes', 'depois'] : ['depois', 'antes']) {
      await aplicar(db, lado === 'antes' ? 'voltas' : 'migracoes', lado === 'antes' ? [...novas].reverse() : novas)
      for (const [i, [, a, s]] of casos.entries()) { await uma(a, s); for (let k = 0; k < VEZES; k++) m[i][lado].push(await uma(a, s)) }
    }
  }
  console.log(`\n${n} pessoas, ${quantos} pedidos de acesso abertos. Mediana de ${RODADAS * VEZES} chamadas de cada lado, ms`)
  for (const [i, [quem, , s]] of casos.entries()) {
    const x = med(m[i].antes), y = med(m[i].depois), nome = s.split('(')[0]
    console.log(`  ${`${quem}: ${nome}`.padEnd(46)}${fmt(x).padStart(8)}${fmt(y).padStart(8)}${`${fmt((y / x - 1) * 100)}%`.padStart(9)}`)
    p.ok('antes e depois', y <= x * 1.2 || y - x < 1, `${quem}, ${nome}, ${quantos} pedidos: ${fmt(x)} antes, ${fmt(y)} depois`)
  }
}
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 36: tempo antes e depois da onda B3') ? 1 : 0)
