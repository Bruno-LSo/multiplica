// Prova 42 (onda B5): tempo das leituras tocadas antes (migração 59) e depois (63), com as pessoas do exemplo.
// 2 bancos com os mesmos dados, o velho sem as migrações 60 a 63, em pares de chamadas alternados. Até a onda B16 era 1 banco
// só, com cada lado medido num bloco: a carga da máquina que mudava entre os blocos virava diferença, e a prova oscilava.
// Critério: até 20% ou 1 ms acima, sobre a mediana das razões das rodadas, como na prova 26. O tempo com 30.000 pessoas, no Postgres 17, está no LEIA-ME,
// seção 11.5. Uso: node t42_medicao_b5.mjs [rodadas, padrão 8]
import { novoBanco, aplicar, arquivos, acessoDe, como, placar, medirPares, pioraPlantada } from './base.mjs'

const RODADAS = Number(process.argv[2] || 8), PARES = 7
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612280000' && f < '202612290000')
const ate = async (corte) => { const x = await novoBanco(); await aplicar(x, 'migracoes', arquivos('migracoes').filter((f) => f < corte)); await aplicar(x, 'cargas'); await aplicar(x, 'exemplo'); await x.exec('analyze'); return x }
const velho = await ate('202612280000'), db = await ate('202612290000')
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const n = Number((await db.query('select count(*) n from multiplica.pessoa where removido_em is null')).rows[0].n)
p.ok('massa', novas.length === 4 && n >= 1000, `${novas.length} migrações, ${n} pessoas`)
const casos = [['Acesso total', coord, 'inicio($1)'], ['Liderança', lider, 'inicio($1)'], ['Acesso total', coord, 'meta_listar($1)'], ['Acesso total', coord, `pessoas_listar($1, '{}', 1)`],
  ['Acesso total', coord, `pessoas_listar($1, '{"consentimento":"mensagens"}', 1)`], ['Acesso total', coord, `mapa_dados($1, 'rede_total', null, '{"situacao":"pendente"}')`],
  ['Acesso total', coord, `rede_abrir($1, null, '{}', true)`], ['Acesso total', coord, `planilha_pagina($1, 'pessoas', '{}')`], ['Acesso total', coord, 'gasto_listar($1)']]
const fmt = (x) => x.toFixed(1).replace('.', ',')
const uma = async (base, a, s) => { const t = performance.now(); await como(base, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s}`, [a.id])); return performance.now() - t }
console.log(`\n${n} pessoas. Mediana de ${RODADAS} rodadas de ${PARES} pares alternados, ms`)
for (const [quem, a, s] of casos) {
  const { antes: x, depois: y, piorou } = await medirPares(() => uma(velho, a, s), () => uma(db, a, s), { rodadas: RODADAS, pares: PARES })
  console.log(`  ${`${quem}: ${s}`.slice(0, 74).padEnd(76)}${fmt(x).padStart(8)}${fmt(y).padStart(8)}`)
  p.ok('antes e depois', x > 0 && !piorou, `${quem}, ${s}: ${fmt(x)} antes, ${fmt(y)} depois`)
}
const plantada = await pioraPlantada(db, coord, 'pessoas_listar($1)')
p.ok('a medida acusa', !plantada.igual.piorou && plantada.pior.piorou, `a chamada contra ela mesma dá ${fmt((plantada.igual.razao - 1) * 100)}%, e com 35% plantados dá ${fmt((plantada.pior.razao - 1) * 100)}%`)
console.log(`  piora plantada de 35%: medida ${fmt((plantada.pior.razao - 1) * 100)}%; sem piora: ${fmt((plantada.igual.razao - 1) * 100)}%`)
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 42: tempo antes e depois da onda B5') ? 1 : 0)
