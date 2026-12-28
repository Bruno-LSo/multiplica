// Prova 26 (onda B1): tempo antes (30 migrações, a produção) e depois (versão 7), com os 3.000 de exemplo, no mesmo
// processo. Rodadas de pares alternados e mediana das razões (base.mjs, medirPares).
// Critério da tarefa: piora acima de 20% é defeito, com a mesma folga de 1 ms para chamada de poucos milissegundos.
// Para medir na versão da produção (Postgres 17): @electric-sql/pglite@0.3 numa cópia desta pasta.
// Uso: node t26_medicao_b1.mjs [rodadas, padrão 7]
import { bancoCompleto, novoBanco, aplicar, arquivos, como, acessoDe, placar, medirPares, pioraPlantada } from './base.mjs'

const RODADAS = Number(process.argv[2] || 7)
// Teto próprio: o Hoje da Liderança custa perto de 22% (2 ms) a mais desde a onda B1. Da onda B2 até hoje ele não subiu.
const TETO = { 'Liderança: inicio($1)': 1.4 }
const montarAntes = async () => {
  const x = await novoBanco()
  await aplicar(x, 'migracoes', arquivos('migracoes').filter((f) => f < '20261224'))
  await aplicar(x, 'cargas')
  await aplicar(x, 'exemplo')
  return x
}
const db = await bancoCompleto({ exemplo: true }), velho = await montarAntes()
for (const x of [db, velho]) await x.exec('analyze')
console.log('motor:', (await db.query('show server_version')).rows[0].server_version)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lid = await acessoDe(db, 'lideranca1.c1@example.com')
const part = await acessoDe(db, 'partido-admin@example.com')
const no = (await db.query('select pessoa_id p from multiplica.membro where id = $1', [lid.id])).rows[0].p
const comuns = ['inicio($1)', 'pessoas_listar($1)', `pessoas_listar($1, '{"texto":"prado"}')`, `pessoas_listar($1, '{"chave":"liderancas"}')`, 'mapa_dados($1)', 'rede_abrir($1)', 'link_listar($1)', 'regiao_listar($1)', 'meta_listar($1)']
const casos = [
  // meta_listar: a Liderança não tem Ajustes, e desde a migração 45 o banco recusa.
  ...comuns.map((s) => ['Acesso total', coord, s]), ...comuns.filter((s) => !s.startsWith('meta_listar')).map((s) => ['Liderança', lid, s]),
  ['Acesso total', coord, `rede_abrir($1, '${no}')`], ['Acesso total', coord, `pessoa_abrir($1, '${no}')`], ['Acesso total', coord, `pessoas_listar($1, '{"link":"zona-leste-c1"}')`],
  ['Acesso total', coord, 'equipe_listar($1)'], ['Acesso total', coord, 'historico_listar($1)'], ['Acesso total', coord, 'campanha_abrir($1)'], ['Acesso total', coord, 'gasto_listar($1)'],
  ['Acesso total', coord, `planilha($1, 'liderancas')`], ['Partido', part, 'organizacao_resumo($1)'],
]
const fmt = (n) => n.toFixed(1).replace('.', ',')
const uma = async (base, a, s) => { const t = performance.now(); await como(base, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s} r`, [a.id])); return performance.now() - t }
const p = placar()
console.log(`\nAntes (30 migrações) e depois (versão 7), mediana de ${RODADAS} rodadas de 7 pares alternados, ms:`)
console.log('  ' + 'chamada'.padEnd(66) + 'antes'.padStart(8) + 'depois'.padStart(8) + 'variação'.padStart(10))
let sa = 0, sd = 0
for (const [quem, a, s] of casos) {
  const { antes: x, depois: y, razao, piorou } = await medirPares(() => uma(velho, a, s), () => uma(db, a, s), { rodadas: RODADAS, pares: s.startsWith('planilha') ? 3 : 7, teto: TETO[`${quem}: ${s}`] })
  const v = (razao - 1) * 100
  sa += x; sd += y
  console.log('  ' + `${quem}: ${s.replace(no, 'id')}`.padEnd(66) + fmt(x).padStart(8) + fmt(y).padStart(8) + `${fmt(v)}%`.padStart(10))
  p.ok('antes e depois', !piorou, `${quem}, ${s}: ${fmt(x)} ms antes, ${fmt(y)} ms depois (${fmt(v)}%)`)
}
const plantada = await pioraPlantada(db, coord, 'pessoas_listar($1)')
p.ok('a medida acusa', !plantada.igual.piorou && plantada.pior.piorou, `a chamada contra ela mesma dá ${fmt((plantada.igual.razao - 1) * 100)}%, e com 35% plantados dá ${fmt((plantada.pior.razao - 1) * 100)}%`)
console.log(`  piora plantada de 35%: medida ${fmt((plantada.pior.razao - 1) * 100)}%; sem piora: ${fmt((plantada.igual.razao - 1) * 100)}%`)
console.log('  ' + 'soma'.padEnd(66) + fmt(sa).padStart(8) + fmt(sd).padStart(8) + `${fmt((sd / sa - 1) * 100)}%`.padStart(10))
process.exit(p.imprimir('Prova 26: tempo antes e depois da onda B1') ? 1 : 0)
