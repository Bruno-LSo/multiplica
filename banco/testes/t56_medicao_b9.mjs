// Prova 56 (onda B9): tempo das funções tocadas, antes (66 migrações) e depois, com as pessoas do exemplo.
// 2 bancos com os mesmos dados e pares de chamadas alternados (base.mjs, medirPares). Limite: 20% ou 1 ms, sem teto próprio.
// O tempo com 30.000 pessoas, no Postgres 17, está no LEIA-ME. Uso: node t56_medicao_b9.mjs [rodadas, padrão 5]
import { bancoCompleto, novoBanco, aplicar, arquivos, acessoDe, chamar, como, novoAcesso, placar, medirPares, pioraPlantada } from './base.mjs'

const RODADAS = Number(process.argv[2] || 5)
const p = placar(), t0 = performance.now()
const db = await bancoCompleto({ exemplo: true }), velho = await novoBanco()
await aplicar(velho, 'migracoes', arquivos('migracoes').filter((f) => f < '202701010900')); await aplicar(velho, 'cargas'); await aplicar(velho, 'exemplo')
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const [{ c: c1 }] = (await db.query('select campanha_id c from multiplica.membro where id = $1', [coord.id])).rows
const [{ id: regiao }] = (await db.query(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1])).rows
const [{ id: pessoa }] = (await db.query(`select id from multiplica.pessoa where campanha_id = $1 and removido_em is null and papel <> 'candidato' order by id limit 1`, [c1])).rows
const slug = 'zona-leste-c1'
const perfil = { destinos: ['inicio', 'pessoas', 'planilhas', 'equipe', 'historico', 'convites'], ver: true, editar: true, preso: true }
const presoVelho = await novoAcesso(velho, { campanha: c1 }, perfil, { regiao }), preso = await novoAcesso(db, { campanha: c1 }, perfil, { regiao })
const daRegiao = (await chamar(db, preso, 'select multiplica.pessoas_listar($1) r')).linhas[0].id
const n = Number((await db.query('select count(*) n from multiplica.pessoa where removido_em is null')).rows[0].n)
p.ok('massa', n >= 1000, `${n} pessoas`)
const leituras = ['meus_acessos()', 'inicio($1)', 'pessoas_listar($1)', `pessoa_abrir($1, '${pessoa}')`, 'gestao_resumo($1)', 'planilhas_contar($1)', `planilha_pagina($1, 'pessoas', '{}')`, 'equipe_listar($1)', 'historico_listar($1)', 'link_listar($1)']
const casos = [...leituras, 'perfil_listar($1)', `link_dias($1, '${slug}')`, 'campanha_abrir($1)', 'gasto_listar($1)'].map((s) => ['Acesso total', coord, coord, s])
  .concat(leituras.map((s) => ['Preso à região', presoVelho, preso, s.replace(pessoa, daRegiao)]), ['inicio($1)', 'link_listar($1)', 'pessoas_listar($1)'].map((s) => ['Liderança', lider, lider, s]))
  .concat([['Público', coord, coord, `convite_abrir('${slug}')`]])
const fmt = (x) => x.toFixed(1).replace('.', ',')
const uma = async (base, a, s) => { const t = performance.now(); await como(base, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s}`, s.includes('$1') ? [a.id] : [])); return performance.now() - t }
for (const x of [db, velho]) await x.exec('analyze')
console.log(`\n${n} pessoas. Mediana de ${RODADAS} rodadas de 7 pares alternados, ms`)
for (const [quem, a, d, s] of casos) {
  const { antes, depois, razao, piorou } = await medirPares(() => uma(velho, a, s), () => uma(db, d, s), { rodadas: RODADAS, pares: s.startsWith('planilha_pagina') ? 3 : 7 })
  console.log(`  ${`${quem}: ${s}`.slice(0, 74).padEnd(76)}${fmt(antes).padStart(8)}${fmt(depois).padStart(8)}${`${fmt((razao - 1) * 100)}%`.padStart(9)}`)
  p.ok('antes e depois', antes > 0 && !piorou, `${quem}, ${s}: ${fmt(antes)} antes, ${fmt(depois)} depois`)
}
const plantada = await pioraPlantada(db, coord, 'pessoas_listar($1)')
p.ok('a medida acusa', !plantada.igual.piorou && plantada.pior.piorou, `sem piora ${fmt((plantada.igual.razao - 1) * 100)}%, com 35% plantados ${fmt((plantada.pior.razao - 1) * 100)}%`)
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 56: tempo antes e depois da onda B9') ? 1 : 0)
