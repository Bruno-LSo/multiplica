// Prova 30 (onda B2): planilha em páginas igual à inteira (T2).
// O tempo com 30.000 e 100.000 pessoas foi medido no Postgres local (banco/LEIA-ME.md, seção 11).
import { bancoCompleto, aplicar, arquivos, placar, acessoDe, chamar, erroDe, novoAcesso } from './base.mjs'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id])
const pessoa = await um(`select id from multiplica.pessoa p where campanha_id = $1 and nivel = 1 and removido_em is null and exists (select 1 from multiplica.pessoa f where f.indicado_por = p.id) order by seq limit 1`, [c1])
const regiao = await um('select id from multiplica.regiao where campanha_id = $1 limit 1', [c1])

// ---------- 1. planilha: o mesmo resultado da versão anterior, linha a linha, no mesmo banco ----------
const TODOS = ['inicio', 'pessoas', 'mapa', 'convites', 'minha_rede', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes']
const FILTROS = [{}, { chave: 'novos_14d' }, { situacao: 'pendente' }, { indicado_por: pessoa }, { sub_rede_de: pessoa }, { texto: 'an' }]
const PERFIS = [['Acesso total', coord], ['sem dado pessoal', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS })],
  ['só a própria rede', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, ver: true, so_rede: true }, { pessoa })],
  ['só a região', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, ver: true, preso: true }, { regiao })]]
const ordena = (l) => JSON.stringify(l.map((x) => Object.fromEntries(Object.entries(x).sort())))
const colher = async () => {
  const s = {}
  for (const [nome, a] of PERFIS) for (const qual of ['pessoas', 'liderancas']) for (const f of FILTROS)
    s[`${nome}, ${qual}|${JSON.stringify(f)}`] = await fn(a, 'planilha($1, $2, $3)', [qual, f]).then((r) => r.linhas, (e) => e.message)
  return s
}
const novas = await colher()
const daqui = arquivos('migracoes').filter((f) => f >= '202612251010')
await aplicar(db, 'voltas', [...daqui].reverse())
const velhas = await colher()
await aplicar(db, 'migracoes', daqui)
// a 60 acrescenta 1 coluna, mensagens: tirando ela, a linha é a mesma de antes
const semNova = (ls) => ls.map(({ mensagens, ...l }) => l)
// a 64 tira da linha quem trouxe de fora da área: na versão antiga, a mesma linha sem esses 2 campos, e só no perfil preso à região
const daRegiao = new Set((await q('select p.id from multiplica.pessoa p where p.campanha_id = $1 and p.municipio_cod in (select multiplica.regiao_municipios($2))', [c1, regiao])).map((x) => x.id))
let tirados = 0
const naArea = (nome, ls) => (nome !== 'só a região' || typeof ls === 'string' ? ls : ls.map((l) => { if (!l.indicado_por || daRegiao.has(l.indicado_por)) return l; const { indicado_por, indicado_por_nome, ...resto } = l; tirados++; return resto }))
for (const [nome, a] of PERFIS) for (const qual of ['pessoas', 'liderancas']) {
  const dif = []; let linhas = 0
  for (const f of FILTROS) {
    const k = `${nome}, ${qual}|${JSON.stringify(f)}`, nova = novas[k], velha = naArea(nome, velhas[k])
    if (typeof nova === 'string' ? nova !== velha : ordena(semNova(nova)) !== ordena(velha) || nova.some((l) => typeof l.mensagens !== 'boolean')) dif.push(JSON.stringify(f))
    else if (typeof nova !== 'string') linhas += nova.length
    const pag = await fn(a, 'planilha_pagina($1, $2, $3)', [qual, f]).catch((e) => e.message)
    if (typeof pag === 'string' ? pag !== nova : ordena(pag.linhas) !== ordena(nova) || pag.total !== nova.length || pag.proxima !== null) dif.push('página ' + JSON.stringify(f))
  }
  p.ok('planilha igual à anterior', dif.length === 0 && linhas > 0, `${nome}, ${qual}: ${linhas} linhas iguais (diferença: ${dif.join(', ')})`)
}
p.ok('a prova alcança a mudança da 64', tirados > 0, `${tirados} linhas antigas com quem trouxe de fora da região`)

// ---------- 2. páginas de verdade: 10.000 linhas por página ----------
await q(`alter table multiplica.pessoa disable trigger user`)
await q(`insert into multiplica.pessoa (campanha_id, nome, nome_busca, celular_e164, municipio_cod, uf, papel, situacao, indicado_por, nivel, caminho, fonte_inicial, entrada_em)
  select $1, 'Pessoa De Volume', 'pessoa de volume', '+5511' || (940000000 + i), '3550308', 'SP', 'apoiador', 'pendente', $2::uuid, 2, (extensions.ltree2text(x.caminho) || '.' || (900000 + i))::extensions.ltree, $2::uuid, now() - (i / 7) * interval '1 minute'
    from generate_series(1, 20100) i cross join (select caminho from multiplica.pessoa where id = $2::uuid) x`, [c1, pessoa])
await q(`alter table multiplica.pessoa enable trigger user`)
let depois = null; const ids = []; const tam = []; let total = null
do {
  const r = await fn(coord, `planilha_pagina($1, 'pessoas', '{}', $2)`, [depois])
  if (depois === null) total = r.total; else p.ok('páginas', !('total' in r), 'só a 1ª página traz o total')
  ids.push(...r.linhas.map((l) => l.id)); tam.push(r.linhas.length); depois = r.proxima
} while (depois)
const inteira = (await fn(coord, `planilha($1, 'pessoas')`)).linhas.map((l) => l.id)
p.ok('páginas', tam.length === 3 && tam[0] === 10000 && tam[1] === 10000, `${tam.join(' + ')} linhas`)
p.ok('páginas', ids.length === total && new Set(ids).size === total && ids.join() === inteira.join(), `as páginas juntas dão as ${total} linhas da planilha inteira, na mesma ordem, sem repetir, com empate de horário`)
const aud = await q(`select detalhe from multiplica.auditoria where acao = 'planilha' and detalhe ->> 'em_paginas' = 'true' order by id desc limit 3`)
p.ok('páginas', aud.reduce((s, a) => s + a.detalhe.linhas, 0) === total, 'cada página entra no Histórico com as linhas que saíram')
for (const ruim of ['abc', '2026-01-01|x', '|', '2026-01-01'])
  p.ok('páginas', (await erroDe(fn(coord, `planilha_pagina($1, 'pessoas', '{}', $2)`, [ruim]))) === 'pagina_invalida', `cursor "${ruim}": pagina_invalida`)
p.ok('páginas', (await erroDe(fn(coord, `planilha_pagina($1, 'gastos')`))) === 'planilha_invalida', 'só pessoas e lideranças saem em páginas')
const semDestino = await novoAcesso(db, { campanha: c1 }, { destinos: ['gastos'], ver: true, financeiro: true })
p.ok('páginas', (await erroDe(fn(semDestino, `planilha_pagina($1, 'pessoas')`))) === 'sem_permissao', 'perfil sem o destino: sem_permissao')

process.exit(p.imprimir('Prova 30: planilha em páginas') ? 1 : 0)
