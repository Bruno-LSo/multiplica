// Prova 68 (onda B20): migração 85. A criação e "Mudar dados" aceitam a mesma faixa de ano, do ano de hoje a 8 anos à frente, com o mesmo
// erro e a mesma mensagem, e a tela recebe a faixa pronta. Confere também o modo exemplo, que as 2 funções são internas e que a
// faixa vem de 1 lugar só: trocada a função, os 3 caminhos mudam juntos.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe } from './base.mjs'
import { eleicaoFaixa } from '../../web/js/exemplo/eleicao.js'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0])[0]
const hoje = await um('select extract(year from multiplica.dia_br(now()))::int')
const partido = await acessoDe(db, 'partido-admin@example.com'), ana = await um(`select id from multiplica.campanha where slug like 'ana-%'`)
const pi = await um(`select multiplica.plataforma_iniciar('Plataforma Faixa Exemplo', 'plataforma.faixa@example.com') r`)
await q('update multiplica.conta set trocar_senha = false where id = $1', [pi.conta])
let n = 0
const criar = (d) => chamar(db, partido, `select multiplica.organizacao_candidatura_criar($1, $2, 'Bia Prova Exemplo', $3) r`,
  [{ nome: 'Pessoa de Prova', nome_urna: 'Prova', cargo: 'governador', ufs: ['SP'], slug: `prova-da-faixa-${++n}`, ...d }, `faixa.${n}@example.com`])
const mudar = (d) => chamar(db, partido, 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [ana, d])
const plat = (d) => como(db, 'anon', pi.conta, async (tx) => (await tx.query('select multiplica.plataforma_candidatura_mudar($1, $2) r', [ana, d])).rows[0].r)
const listas = () => como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.listas_cadastro() r')).rows[0].r)
const anoDe = (id) => um('select eleicao_ano from multiplica.campanha where id = $1', [id])
const texto = async (f) => { try { await f; return null } catch (e) { return [e.message, e.detail, e.hint].filter(Boolean).join(' ') } }
const anos = async () => JSON.stringify(await q('select id, eleicao_ano from multiplica.campanha order by id')), contas = () => um('select count(*)::int from multiplica.conta')

/* ---------- a tela recebe a faixa ---------- */
const faixa = (await listas()).eleicao_faixa
p.ok('listas_cadastro', faixa.de === hoje && faixa.ate === hoje + 8 && Object.keys(faixa).length === 2, JSON.stringify(faixa))
p.ok('modo exemplo', JSON.stringify(eleicaoFaixa(await um('select multiplica.dia_br(now())::date::text'))) === JSON.stringify({ de: faixa.de, ate: faixa.ate }), 'a faixa do modo exemplo é a do banco')
p.ok('listas_cadastro', Object.values((await listas()).eleicoes).every((a) => a >= faixa.de && a <= faixa.ate), 'o ano sugerido de todo cargo cabe na faixa')

/* ---------- os 3 caminhos, com a mesma resposta ---------- */
const antes = await anos(), nContas = await contas()
for (const ruim of [hoje - 1, hoje + 9, 2023, 2100, 0, 2028.5, '', ' ', 'abc', true, [hoje], { ano: hoje }]) {
  const e = await Promise.all([criar, mudar, plat].map(() => null)), t = []
  for (const [i, f] of [criar, mudar, plat].entries()) { e[i] = await erroDe(f({ eleicao_ano: ruim })); t.push(await texto(f({ eleicao_ano: ruim }))) }
  p.ok('mesma faixa', e.every((x) => x === 'ano_invalido') && t.every((x) => x === t[0] && x.includes(`O ano da eleição vai de ${hoje} a ${hoje + 8}.`)), `recusa ${JSON.stringify(ruim)}: criação ${e[0]}, organização ${e[1]}, plataforma ${e[2]}`)
}
p.ok('mesma faixa', await anos() === antes && await contas() === nContas, 'nenhuma recusa criou candidatura ou conta, nem mudou ano')
for (const bom of [hoje, hoje + 1, hoje + 8, String(hoje + 2)]) {
  const novo = await anoDe((await criar({ eleicao_ano: bom })).campanha_id)
  await mudar({ eleicao_ano: bom }); const org = await anoDe(ana)
  await plat({ eleicao_ano: bom })
  p.ok('mesma faixa', novo === Number(bom) && org === Number(bom) && await anoDe(ana) === Number(bom), `aceita ${JSON.stringify(bom)} nos 3`)
}
for (const d of [{}, { eleicao_ano: null }]) p.ok('criação sem ano', await anoDe((await criar(d)).campanha_id) === await um(`select multiplica.eleicao_proxima('governador')`), `${JSON.stringify(d)}: vale a próxima eleição do cargo`)
p.ok('criação sem ano', await erroDe(criar({ cargo: 'sindico' })) === 'dados_invalidos', 'cargo que não existe segue recusado')

/* ---------- candidatura que já existe ---------- */
await q('update multiplica.campanha set eleicao_ano = 2024 where id = $1', [ana])
await mudar({ numero: '9704' })
p.ok('candidatura que existe', await anoDe(ana) === 2024, 'ano fora da faixa fica, e outro dado muda')

/* ---------- 1 lugar só ---------- */
await db.exec('begin')
await db.exec(`create or replace function multiplica.eleicao_faixa(out de integer, out ate integer) language sql stable set search_path = multiplica, pg_temp as $$ select ${hoje + 20}, ${hoje + 21} $$`)
const nova = (await listas()).eleicao_faixa
p.ok('1 lugar só', nova.de === hoje + 20 && (await mudar({ eleicao_ano: hoje + 20 })).dados.eleicao_ano === hoje + 20 && await anoDe((await criar({ eleicao_ano: hoje + 21 })).campanha_id) === hoje + 21, 'trocada a função, a tela, a criação e a mudança seguem a faixa nova')
await db.exec('rollback')

for (const papel of ['anon', 'authenticated']) for (const f of ['eleicao_faixa()', `eleicao_ano_ler('2028')`])
  p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, null, (tx) => tx.query(`select multiplica.${f}`)))), `${papel}: ${f} é interna`)
process.exit(p.imprimir('Prova 68: a mesma faixa de ano na criação e em Mudar dados') ? 1 : 0)
