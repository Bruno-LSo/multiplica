// Prova 53 (onda B9): a população dos municípios é a estimativa anual do IBGE mais recente, com o ano num lugar só.
// O total do país e o de 3 UFs vêm de 2 caminhos: a soma dos municípios no banco e o total que o IBGE publica por UF e para o
// Brasil (SIDRA, tabela 6579, consulta de 27/12/2026, escrito aqui à mão).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { novoBanco, bancoCompleto, aplicar, arquivos, placar, acessoDe, chamar, erroDe, pasta } from './base.mjs'

const p = placar(), db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const OFICIAL = { ano: 2026, brasil: 214211951, SP: 46179008, RJ: 17225410, MT: 3950330 }
const base = (await q('select * from multiplica.populacao_base order by ano desc'))[0]
p.ok('a base', base.ano === OFICIAL.ano && base.municipios === 5571 && Number(base.soma) === OFICIAL.brasil, `ano ${base.ano}, ${base.municipios} municípios, soma ${base.soma}`)
p.ok('soma por 2 caminhos', Number(await um('select sum(populacao) from multiplica.municipio')) === OFICIAL.brasil, 'Brasil: soma dos municípios igual ao total oficial')
for (const uf of ['SP', 'RJ', 'MT']) p.ok('soma por 2 caminhos', Number(await um('select sum(populacao) from multiplica.municipio where uf = $1', [uf])) === OFICIAL[uf], `${uf}: soma dos municípios igual ao total oficial da UF`)
p.ok('a base', (await um('select count(*)::int from multiplica.municipio where coalesce(populacao, 0) <= 0')) === 0, 'nenhum município sem população')
const dados = JSON.parse(readFileSync(join(pasta('cargas'), 'populacao.json'), 'utf8'))
const doBanco = await q('select cod_ibge c, populacao n from multiplica.municipio')
p.ok('1 comando gera tudo', dados.ano === base.ano && doBanco.every((x) => dados.municipios[x.c] === x.n), 'a carga, a migração e populacao.json trazem os mesmos 5.571 valores')
p.ok('1 comando gera tudo', readFileSync(join(pasta('../web/exemplo'), 'populacao.json'), 'utf8') === readFileSync(join(pasta('cargas'), 'populacao.json'), 'utf8'), 'a cópia do modo exemplo é igual')

// a tela lê daqui
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const sp = await chamar(db, coord, `select multiplica.populacao_listar($1, 'sp') r`)
p.ok('a tela lê do banco', sp.ano === 2026 && sp.uf === 'SP' && Object.keys(sp.municipios).length === 645 && Object.values(sp.municipios).reduce((a, b) => a + b, 0) === OFICIAL.SP, `SP: ${Object.keys(sp.municipios).length} municípios, com o ano e a fonte: ${sp.fonte}`)
p.ok('a tela lê do banco', await erroDe(chamar(db, coord, `select multiplica.populacao_listar($1, 'XX') r`)) === 'uf_invalida' && await erroDe(chamar(db, { ...coord, usuario: null }, `select multiplica.populacao_listar($1, 'SP') r`)) === 'sessao_invalida', 'UF fora da lista e chamada sem sessão: recusadas')
// trocar o ano é trocar a linha: nada mais diz o ano
await q(`insert into multiplica.populacao_base values (2027, '2027-08-27', 'IBGE, Estimativas de População', 'https://sidra.ibge.gov.br/tabela/6579', 5571, 1)`)
p.ok('a tela lê do banco', (await chamar(db, coord, `select multiplica.populacao_listar($1, 'SP') r`)).ano === 2027, 'com a linha do ano seguinte, a resposta muda de ano')

// a ida e a volta sobre um banco com a população de antes, como a produção
const prod = await novoBanco(), M = arquivos('migracoes'), nova = M.find((f) => /_populacao_2026\.sql$/.test(f))
await aplicar(prod, 'migracoes', M.filter((f) => f < nova)); await aplicar(prod, 'cargas')
await aplicar(prod, 'voltas', [nova]).catch(() => {})
const foto = async () => (await prod.query(`select md5(string_agg(cod_ibge || populacao, ',' order by cod_ibge)) h, sum(populacao)::int8 s, count(*)::int n from multiplica.municipio`)).rows[0]
const antes = await foto()
p.ok('ida e volta', antes.n === 5571 && Number(antes.s) === 203080756 + 5877 + (124665 - 110635) + (9760 - 11530), `antes: Censo 2022 e as 3 estimativas de 2025, ${antes.s} pessoas`)
await aplicar(prod, 'migracoes', [nova]); const depois = await foto()
p.ok('ida e volta', Number(depois.s) === OFICIAL.brasil && depois.n === 5571, `depois: ${depois.s}`)
await aplicar(prod, 'voltas', [nova])
p.ok('ida e volta', (await foto()).h === antes.h && (await prod.query('select count(*)::int n from multiplica.populacao_base')).rows[0].n === 0, 'a volta devolve os 5.571 valores de antes')
await prod.exec(`delete from multiplica.municipio where cod_ibge = '5101837'`)
p.ok('ida e volta', /não confere/.test(await erroDe(aplicar(prod, 'migracoes', [nova]))), 'com 1 município a menos, a migração para e nada fica gravado')
process.exit(p.imprimir('Prova 53: população, estimativa anual do IBGE') ? 1 : 0)
