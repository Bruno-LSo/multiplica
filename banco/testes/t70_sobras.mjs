// Prova 70 (onda B22): a regra das sobras pelo texto oficial (migração 86). Os casos montados à mão, com a conta escrita, estão em
// web/testes/casos-sobras.mjs. Confere também: a conta do modo exemplo igual à do banco, os percentuais lidos da tabela,
// os votos que faltam por força bruta, as entradas recusadas e o acesso à tabela.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe } from './base.mjs'
import { CASOS, diferencas, sorteados } from '../../web/testes/casos-sobras.mjs'
import { distribuirCadeiras, regraDe } from '../../web/js/exemplo/cadeiras.js'

const db = await bancoCompleto({ exemplo: true }), p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const calcular = (parametros) => chamar(db, coord, 'select multiplica.cenario_calcular($1, $2) r', [{ tipo: 'quociente', parametros }])

for (const c of CASOS) { const e = diferencas(await calcular(c.par), c); p.ok('casos à mão', !e.length, `${c.nome} ${e.join('; ')}`) }

// 1 conta só: o modo exemplo repete a do banco, cadeira por cadeira
const cadeirasDe = (par) => distribuirCadeiras(par.listas.map((l) => l.votos), par.vagas, par.listas.map((l) => (l.candidatos ? [...l.candidatos].sort((a, b) => b - a) : null)), regraDe(2026))
const fases = { quociente: 0, exigencias: 0, final: 0 }
let sobe = 0
for (const [k, par] of sorteados(90).entries()) {
  const r = await calcular(par), d = cadeirasDe(par)
  const mesma = r.por_cadeira.length === d.por_cadeira.length && r.por_cadeira.every((x, i) => { const y = d.por_cadeira[i]; return x.lista === y.lista && x.fase === y.fase && x.votos_candidato === y.votos_candidato && Math.abs((x.media ?? 0) - (y.media ?? 0)) < 1e-6 })
  r.por_cadeira.forEach((x) => fases[x.fase]++)
  // com os votos que faltam a lista ganha 1 cadeira; com 1 a menos, não
  const com = (x) => cadeirasDe({ ...par, listas: par.listas.map((l, i) => (i === par.nossa ? { ...l, votos: l.votos + x } : l)) }).cadeiras[par.nossa]
  const certa = r.falta_proxima === null ? [1, 2, 3, 4, 5, 6, 7, 8].every((n) => com(Math.floor(r.quociente * n / 4)) <= r.nossa_cadeiras) : com(r.falta_proxima) > r.nossa_cadeiras && com(r.falta_proxima - 1) <= r.nossa_cadeiras
  if (r.falta_proxima !== null) sobe++
  p.ok('banco = modo exemplo', mesma && certa && JSON.stringify(r.listas.map((l) => l.cadeiras)) === JSON.stringify(d.cadeiras) && r.listas.every((l, i) => l.cadeiras === l.pelo_quociente + l.pelas_sobras && l.na_fase_final === r.por_cadeira.filter((x) => x.lista === i && x.fase === 'final').length), `cenário sorteado ${k + 1}: ${par.vagas} vagas, ${par.listas.length} listas; falta ${r.falta_proxima}`)
}
p.ok('banco = modo exemplo', fases.quociente > 100 && fases.exigencias > 30 && fases.final > 100 && sobe > 45, `os sorteados passam pelas 3 fases: ${JSON.stringify(fases)}`)

// percentuais da tabela, pela eleição da candidatura
const [{ r: vale }] = await q('select to_jsonb(r) r from multiplica.regra_eleitoral r')
const js = regraDe(2026)
p.ok('parâmetros', vale.desde_eleicao === js.desde_eleicao && Number(vale.candidato_quociente_pct) === js.candidato_quociente && Number(vale.lista_sobras_pct) === js.lista_sobras && Number(vale.candidato_sobras_pct) === js.candidato_sobras && vale.fonte === js.fonte && vale.fonte_url === js.fonte_url, '10, 80 e 20, com a fonte e o ano, iguais no modo exemplo')
const caso = CASOS[1].par, [{ ano }] = await q('select eleicao_ano ano from multiplica.campanha where id = (select campanha_id from multiplica.membro where id = $1)', [coord.id])
await q(`insert into multiplica.regra_eleitoral values ($1, 10, 80, 15, 'Regra de prova', 'https://exemplo.com.br')`, [ano + 1])
p.ok('parâmetros', (await calcular(caso)).nossa_cadeiras === 6, 'regra de eleição futura não muda a conta de agora')
await q('update multiplica.regra_eleitoral set desde_eleicao = $1 where desde_eleicao = $2', [ano, ano + 1])
const outra = await calcular(caso)
p.ok('parâmetros', outra.nossa_cadeiras === 5 && outra.minimo_sobras === 150 && outra.regra.fonte === 'Regra de prova', 'com 15% no lugar de 20%, o candidato de 150 votos leva a vaga: o número vem da tabela')
await q(`delete from multiplica.regra_eleitoral where fonte = 'Regra de prova'`)
const [{ r: antiga }] = await q('select (multiplica.regra_eleitoral_de(2000)).desde_eleicao r')
p.ok('parâmetros', antiga === 2024, 'eleição anterior à 1ª regra usa a 1ª')

// entradas
const com = (candidatos) => calcular({ vagas: 2, listas: [{ nome: 'A', votos: 100, candidatos }, { nome: 'B', votos: 50 }] })
for (const x of [[60, 41], [-1], [1.5], ['5'], 'x', { a: 1 }, Array(201).fill(0), [null]]) p.ok('entradas', await erroDe(com(x)) === 'cenario_invalido', `candidatos recusados: ${JSON.stringify(x).slice(0, 30)}`)
p.ok('entradas', (await com([])).listas[0].candidatos_informados === false && (await com(null)).listas[0].candidatos_informados === false && (await com([60, 40])).listas[0].candidatos_informados, 'vazio ou nulo conta como não informado')
p.ok('entradas', JSON.stringify((await com([10, 60])).por_cadeira) === JSON.stringify((await com([60, 10])).por_cadeira), 'a ordem digitada não muda a conta')

for (const papel of ['anon', 'authenticated']) for (const s of ['* from multiplica.regra_eleitoral', 'multiplica.regra_eleitoral_de(2026)', `multiplica.cenario_quociente('{}', 2026::smallint)`])
  p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, null, (tx) => tx.query(`select ${s}`)))), `${papel}: ${s}`)
const t = performance.now(); await calcular({ vagas: 94, nossa: 2, listas: sorteados(3)[2].listas }); const ms = performance.now() - t
p.ok('tempo', ms < 1500, `94 vagas em ${ms.toFixed(0)} ms`)
process.exit(p.imprimir('Prova 70: sobras pelo texto oficial') ? 1 : 0)
