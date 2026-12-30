// Prova 62 (onda B17): migração 80. O ano da eleição sai do cargo: município em 2028, 2032; os outros em 2026, 2030.
// Conselho e eleição interna ficam no ano do dia. Confere a função em todo cargo, dia a dia, contra uma 2ª conta feita aqui e contra a do modo exemplo; a criação sem ano,
// com ano e com ano fora da faixa; e que candidatura que já existe não muda.
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe } from './base.mjs'
import { eleicaoProxima } from '../../web/js/exemplo/eleicao.js'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0])[0]

/* ---------- a função ---------- */
const casos = [['prefeito', '2026-12-30', 2028], ['vereador', '2026-12-30', 2028], ['governador', '2026-12-30', 2030], ['presidente', '2027-01-01', 2030],
  ['depfed', '2026-10-04', 2026], ['depfed', '2026-10-05', 2030], ['depest', '2027-06-01', 2030], ['conselho', '2027-06-01', 2027], ['interna', '2026-12-30', 2026], ['prefeito', '2028-10-01', 2028], ['prefeito', '2028-10-02', 2032], ['senador', '2025-03-10', 2026]]
for (const [c, dia, ano] of casos) p.ok('datas de virada', await um('select multiplica.eleicao_proxima($1, $2)', [c, dia]) === ano, `${c} em ${dia}: ${ano}`)
// 2ª conta: a menor data de eleição, do calendário inteiro, que não ficou para trás
const dias = await q(`select g.chave c, g.abrangencia a, d::date::text d, multiplica.eleicao_proxima(g.chave, d::date) ano from multiplica.cargo g, generate_series('2024-01-01'::date, '2032-12-31', '1 day') d`)
const domingos = (resto) => [2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036].filter((a) => a % 4 === resto)
  .map((a) => { for (let i = 1; ; i++) { const d = `${a}-10-0${i}`; if (new Date(`${d}T12:00:00Z`).getUTCDay() === 0) return d } })
const municipal = domingos(0), geral = domingos(2)
const cargos = new Set(dias.map((x) => x.c))
p.ok('todo cargo, todo dia', cargos.size >= 7 && dias.length === cargos.size * 3288 && dias.every((x) => x.ano === (x.a === 'entidade' ? Number(x.d.slice(0, 4)) : Number((x.a === 'municipio' ? municipal : geral).find((d) => d >= x.d).slice(0, 4)))), `${dias.length} pares de cargo e dia, ${cargos.size} cargos`)
p.ok('modo exemplo', dias.every((x) => eleicaoProxima(x.a, x.d) === x.ano), 'a conta do modo exemplo é igual à do banco')
p.ok('datas de virada', await um(`select multiplica.eleicao_proxima('sindico')`) === null, 'cargo que não existe não tem ano')

/* ---------- a tela recebe o ano pronto ---------- */
const listas = await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.listas_cadastro() r')).rows[0].r)
const espera = Object.fromEntries((await q('select chave c, multiplica.eleicao_proxima(chave) a from multiplica.cargo')).map((x) => [x.c, x.a]))
p.ok('listas_cadastro', Object.keys(listas.eleicoes).length === cargos.size && Object.entries(espera).every(([c, a]) => listas.eleicoes[c] === a), JSON.stringify(listas.eleicoes))

/* ---------- a criação ---------- */
const frente = await acessoDe(db, 'frente-admin@example.com')
const anos = async () => JSON.stringify(await q('select id, eleicao_ano from multiplica.campanha order by id')), antes = await anos()
let n = 0
const criar = (d) => chamar(db, frente, `select multiplica.organizacao_candidatura_criar($1, $2, 'Bia Prova Exemplo', $3) r`,
  [{ nome: 'Pessoa de Prova', nome_urna: 'Prova', ufs: ['SP'], slug: `prova-do-ano-${++n}`, ...d }, `ano.${n}@example.com`])
const anoDe = async (r) => um('select eleicao_ano from multiplica.campanha where id = $1', [r.campanha_id])
const municipio = await um(`select cod_ibge from multiplica.municipio where uf = 'SP' order by 1 limit 1`)
for (const c of cargos) {
  const m = dias.find((x) => x.c === c).a === 'municipio' ? { municipio } : {}
  p.ok('criação sem ano', await anoDe(await criar({ cargo: c, ...m })) === espera[c], `${c}: ${espera[c]}`)
}
const hoje = await um('select extract(year from multiplica.dia_br(now()))::int')
p.ok('ano informado', await anoDe(await criar({ cargo: 'vereador', municipio, eleicao_ano: hoje + 6 })) === hoje + 6, 'vale o ano que a pessoa digitou')
p.ok('ano informado', await anoDe(await criar({ cargo: 'governador', eleicao_ano: hoje })) === hoje, 'também fora do ano calculado')
for (const ruim of [2023, 2101, 'abc']) p.ok('ano informado', !!(await erroDe(criar({ cargo: 'governador', eleicao_ano: ruim }))), `recusa ${ruim}`)
p.ok('candidatura que existe', JSON.stringify((await q('select id, eleicao_ano from multiplica.campanha order by id')).filter((x) => antes.includes(x.id))) === antes, 'nenhuma mudou')
for (const papel of ['anon', 'authenticated']) p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, null, (tx) => tx.query(`select multiplica.eleicao_proxima('prefeito')`)))), `${papel}: a função é interna`)
process.exit(p.imprimir('Prova 62: ano da eleição pelo cargo') ? 1 : 0)
