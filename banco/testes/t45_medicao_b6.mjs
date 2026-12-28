// Prova 45 (onda B6): tempo das leituras tocadas antes (migração 63) e depois, com as pessoas do exemplo.
// 2 bancos com os mesmos dados, o velho sem a migração 64 e as seguintes, em pares de chamadas alternados.
// Critério: até 20% ou 1 ms acima, sobre a mediana das razões das rodadas, como na prova 26. O tempo com 30.000 pessoas, no Postgres 17, está no LEIA-ME,
// seção 12. Uso: node t45_medicao_b6.mjs [rodadas, padrão 8]
import { bancoCompleto, novoBanco, aplicar, arquivos, acessoDe, chamar, como, novoAcesso, placar, medirPares, pioraPlantada } from './base.mjs'

const RODADAS = Number(process.argv[2] || 8), PARES = 7
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612290000' && f < '202612300000')
const db = await bancoCompleto({ exemplo: true }), velho = await novoBanco()
await aplicar(velho, 'migracoes', arquivos('migracoes').filter((f) => f < '202612290000')); await aplicar(velho, 'cargas'); await aplicar(velho, 'exemplo')
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const n = Number((await db.query('select count(*) n from multiplica.pessoa where removido_em is null')).rows[0].n)
p.ok('massa', novas.length === 1 && n >= 1000, `${novas.length} migrações, ${n} pessoas`)
const [{ c: c1 }] = (await db.query('select campanha_id c from multiplica.membro where id = $1', [coord.id])).rows
const [{ id: regiao }] = (await db.query(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1])).rows
const novoPreso = (x) => novoAcesso(x, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'planilhas', 'equipe'], ver: true, preso: true }, { regiao })
const preso = await novoPreso(db), presoVelho = await novoPreso(velho)
const funda = async (a) => (await chamar(db, a, `select multiplica.planilha($1, 'pessoas') r`)).linhas.sort((x, y) => y.nivel - x.nivel)[0].id
const casos = []
for (const [quem, novo, antigo] of [['Acesso total', coord, coord], ['Liderança', lider, lider], ['Preso à região', preso, presoVelho]]) {
  const id = await funda(novo), a = [antigo, novo]
  casos.push([quem, a, 'inicio($1)'], [quem, a, `pessoas_listar($1, '{}', 1)`], [quem, a, `liderancas_listar($1, '{}', 1)`], [quem, a, `rede_abrir($1, '${id}')`], [quem, a, `pessoa_abrir($1, '${id}')`])
  if (novo !== lider) casos.push([quem, a, `planilha_pagina($1, 'pessoas', '{}')`], [quem, a, 'equipe_listar($1)'])
}
const fmt = (x) => x.toFixed(1).replace('.', ',')
const uma = async (base, a, s) => { const t = performance.now(); await como(base, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s}`, [a.id])); return performance.now() - t }
for (const x of [db, velho]) await x.exec('analyze')
console.log(`\n${n} pessoas. Mediana de ${RODADAS} rodadas de ${PARES} pares alternados, ms`)
for (const [quem, a, s] of casos) {
  const { antes: x, depois: y, piorou } = await medirPares(() => uma(velho, a[0], s), () => uma(db, a[1], s), { rodadas: RODADAS, pares: s.startsWith('planilha') ? 3 : PARES })
  console.log(`  ${`${quem}: ${s}`.slice(0, 74).padEnd(76)}${fmt(x).padStart(8)}${fmt(y).padStart(8)}`)
  p.ok('antes e depois', x > 0 && !piorou, `${quem}, ${s}: ${fmt(x)} antes, ${fmt(y)} depois`)
}
const plantada = await pioraPlantada(db, coord, 'pessoas_listar($1)')
p.ok('a medida acusa', !plantada.igual.piorou && plantada.pior.piorou, `a chamada contra ela mesma dá ${fmt((plantada.igual.razao - 1) * 100)}%, e com 35% plantados dá ${fmt((plantada.pior.razao - 1) * 100)}%`)
console.log(`  piora plantada de 35%: medida ${fmt((plantada.pior.razao - 1) * 100)}%; sem piora: ${fmt((plantada.igual.razao - 1) * 100)}%`)
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 45: tempo antes e depois da onda B6') ? 1 : 0)
