// Prova 10: países pela regra E.164 (sem faixa de dígitos por país) e a carga de partidos do TSE.
import { bancoCompleto, placar, como, erroDe, pasta } from './base.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const db = await bancoCompleto()
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const cel = async (pais, numero) => {
  try { return (await q(`select multiplica.norm_celular($1, $2) v`, [pais, numero]))[0].v } catch (e) { return 'erro:' + e.message }
}

// ---------- países ----------
const colunas = (await q(`select string_agg(column_name, ',' order by ordinal_position) c from information_schema.columns
  where table_schema = 'multiplica' and table_name = 'pais'`))[0].c
p.ok('países', colunas === 'iso2,nome,ddi,ordem', `pais sem faixa de dígitos (${colunas})`)
const paises = await q(`select iso2, ddi from multiplica.pais order by ordem`)
p.ok('países', paises.length === 33 && paises[0].iso2 === 'BR' && paises[0].ddi === '55' && new Set(paises.map((x) => x.iso2)).size === 33,
  `33 países com DDI, Brasil primeiro (${paises.length})`)
const listas = await como(db, 'anon', null, async (tx) => (await tx.query(`select multiplica.listas_cadastro() r`)).rows[0].r)
p.ok('países', listas.paises.every((x) => Object.keys(x).sort().join() === 'ddi,iso2,nome'), 'listas_cadastro devolve só iso2, nome e ddi')
const casos = [
  ['PT', '9123', '+3519123', 'número nacional com 4 dígitos (mínimo do E.164)'],
  ['PT', '123', 'erro:celular_tamanho_pais', 'número nacional com 3 dígitos recusado'],
  ['PT', '123456789012', '+351123456789012', 'DDI de 3 e número de 12: 15 dígitos aceitos'],
  ['PT', '1234567890123', 'erro:celular_tamanho_pais', 'DDI de 3 e número de 13: 16 dígitos recusados'],
  ['US', '12345678901234', '+112345678901234', 'DDI de 1 e número de 14: 15 dígitos aceitos'],
  ['US', '123456789012345', 'erro:celular_tamanho_pais', 'DDI de 1 e número de 15: 16 dígitos recusados'],
  ['PT', '00351 912 345 678', '+351912345678', 'forma internacional com 00'],
  ['PT', '+34 612 345 678', 'erro:celular_ddi_diferente', 'forma internacional com DDI de outro país'],
  ['PT', '91234567a', 'erro:celular_so_digitos', 'letra no número recusada'],
  ['CV', '9912', '+2389912', 'país sem faixa própria segue a mesma regra'],
]
for (const [pais, numero, esperado, desc] of casos) {
  const v = await cel(pais, numero)
  p.ok('países: E.164', v === esperado, `${desc}: ${pais} ${numero} => ${v}`)
}
await db.exec(`insert into multiplica.partido values ('PTST', 'Partido Teste', '96');
  insert into multiplica.campanha (nome, nome_urna, cargo, partido_sigla, eleicao_ano, ufs, slug)
  values ('Campanha Teste Pais', 'Teste Pais', 'depfed', 'PTST', 2026, array['SP'], 'teste-pais')`)
const camp = (await q(`select id from multiplica.campanha where slug = 'teste-pais'`))[0].id
const semCel = await erroDe(db.query(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod)
  values ($1, 'Teste Sem Celular', null, '3550308')`, [camp]))
const estrangeiro = await como(db, 'anon', null, async (tx) => (await tx.query(`select multiplica.convite_cadastrar('teste-pais', $1) r`,
  [{ nome: 'Ines Duarte Costa', pais: 'PT', celular: '912 345 678', municipio: '3550308', consentimentos: { cadastro: true } }])).rows[0].r)
const gravado = (await q(`select celular_e164, pais_iso2 from multiplica.pessoa where nome = 'Ines Duarte Costa'`))[0]
p.ok('países: E.164', estrangeiro.ok && gravado.celular_e164 === '+351912345678' && gravado.pais_iso2 === 'PT',
  `cadastro com celular de outro país grava em E.164 (${gravado?.celular_e164})`)
p.ok('países: E.164', semCel !== null, `pessoa ativa sem celular é recusada (${(semCel || 'passou').slice(0, 40)})`)

// ---------- partidos ----------
const arquivo = readFileSync(join(pasta('cargas'), '0300_partido.sql'), 'utf8')
const linhas = [...arquivo.matchAll(/^\s+\('([^']+)', '((?:[^']|'')+)', '(\d+)'\)/gm)].map((m) => ({ sigla: m[1], nome: m[2], numero: m[3] }))
const declarado = Number((arquivo.match(/Partidos com candidatura em (\d{4}): (\d+)\./) || [])[2])
const tabela = await q(`select sigla, nome, numero from multiplica.partido where sigla <> 'PTST' order by numero`)
p.ok('partidos', linhas.length === 30 && declarado === 30 && tabela.length === 30,
  `contagem: arquivo ${linhas.length}, cabeçalho ${declarado}, tabela ${tabela.length}`)
p.ok('partidos', new Set(linhas.map((x) => x.sigla)).size === linhas.length, 'nenhuma sigla repetida no arquivo')
p.ok('partidos', new Set(linhas.map((x) => x.numero)).size === linhas.length && linhas.every((x) => /^[1-9]\d$/.test(x.numero)),
  'nenhum número repetido; todos com 2 dígitos')
p.ok('partidos', /consulta_cand_2026\.zip, baixado em 2026-12-06/.test(arquivo) && /Não é o cadastro de partidos registrados/.test(arquivo),
  'o arquivo diz a fonte, a data e o limite')
const iguais = linhas.every((x) => tabela.some((t) => t.sigla === x.sigla && t.nome === x.nome.replace(/''/g, "'") && t.numero === x.numero))
p.ok('partidos', iguais, 'a tabela carregada é igual ao arquivo')

process.exit(p.imprimir('Prova 10: países e partidos') ? 1 : 0)
