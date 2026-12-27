// Prova 29 (onda B2): campos e funções que as telas pediram (W7 e pedidos 8 a 12).
// As contagens novas são conferidas por outro caminho: a própria planilha e as funções que cada cartão chama hoje.
import { bancoCompleto, placar, acessoDe, chamar, erroDe, novoAcesso } from './base.mjs'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = (await q('select campanha_id from multiplica.membro where id = $1', [coord.id]))[0].campanha_id
const pessoa = (await q('select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 and removido_em is null and exists (select 1 from multiplica.pessoa f where f.indicado_por = pessoa.id) order by seq limit 1', [c1]))[0].id
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
await fn(coord, `gasto_incluir($1, '{"tipo_gasto":"material","valor_combinado":1500.5}')`)
const g = await fn(coord, `gasto_incluir($1, $2)`, [{ tipo_gasto: 'material', valor_combinado: 300, pessoa }])
await fn(coord, `meta_gravar($1, $2)`, [{ alvo_tipo: 'pessoa', alvo_id: pessoa, pessoas: 50 }])
await fn(coord, `meta_gravar($1, '{"alvo_tipo":"municipio","alvo_id":"3550308","pessoas":10}')`)

const TODOS = ['inicio', 'pessoas', 'mapa', 'convites', 'minha_rede', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes']
const PLAN = ['pessoas', 'liderancas', 'numeros', 'links', 'gastos', 'metas', 'cenarios', 'aliados', 'equipe', 'perfis', 'historico']
const emails = (await q(`select distinct c.email, pf.tipo from multiplica.membro m join multiplica.conta c on c.id = m.usuario join multiplica.perfil pf on pf.id = m.perfil_id where m.ativo order by 1`))
const acessos = []
for (const e of emails) acessos.push([e.email, await acessoDe(db, e.email)])
const regiao = (await q('select id from multiplica.regiao where campanha_id = $1 limit 1', [c1]))[0]?.id
for (const [nome, pf, ex] of [
  ['todos os destinos, sem financeiro', { destinos: TODOS, ver: true, editar: true }], ['só planilhas, sem dado pessoal', { destinos: ['planilhas'] }],
  ['só início', { destinos: ['inicio'] }], ['só ajustes', { destinos: ['ajustes'] }], ['só a própria rede', { destinos: TODOS, ver: true, so_rede: true, financeiro: true }, { pessoa }],
  ['só a região', { destinos: TODOS, ver: true, preso: true, financeiro: true }, { regiao }], ['nada', { destinos: [] }]]) acessos.push([nome, await novoAcesso(db, { campanha: c1 }, pf, ex)])

for (const [nome, a] of acessos) {
  // ---------- contagem das planilhas contra as próprias planilhas ----------
  const cont = await fn(a, 'planilhas_contar($1)')
  const ruins = []
  for (const k of PLAN) {
    let real = null
    try { const r = await fn(a, 'planilha($1, $2)', [k]); real = r.total ?? r.linhas.length } catch (e) { if (!['sem_permissao', 'planilha_invalida', 'campanha_obrigatoria', 'fora_do_escopo'].includes(e.message)) real = e.message }
    // Cada planilha baixada entra no histórico: a contagem veio antes.
    if (k === 'historico' && real !== null && cont[k] !== undefined && real >= cont[k]) continue
    if ((cont[k] ?? null) !== real) ruins.push(`${k}: ${cont[k]} contra ${real}`)
  }
  p.ok('planilhas_contar', ruins.length === 0, `${nome}: ${ruins.join('; ')}`)
  // ---------- cartões de Gestão contra as funções de cada cartão ----------
  const org = !!(await q('select organizacao_id from multiplica.membro where id = $1', [a.id]))[0]?.organizacao_id
  const ger = await fn(a, 'gestao_resumo($1)')
  const CARTOES = {
    [org ? 'acessos' : 'equipe']: async () => (await fn(a, 'equipe_listar($1)')).filter((x) => x.ativo).length, perfis: async () => (await fn(a, 'perfil_listar($1)')).length,
    historico: async () => (await fn(a, `historico_listar($1)`)).total, metas: async () => (await fn(a, 'meta_listar($1)')).length,
    simular: async () => (await fn(a, 'cenario_listar($1)')).length, aliados: async () => (await fn(a, 'aliado_listar($1)')).length,
    gastos: async () => Number((await fn(a, 'gasto_listar($1)')).totais.saldo),
    ajustes: async () => (await fn(a, 'campanha_abrir($1)')).situacao, frente: async () => JSON.stringify((await fn(a, 'campanha_abrir($1)')).organizacoes),
    marca: async () => (await fn(a, 'organizacao_resumo($1)')).exibicao,
  }
  const maus = []
  for (const [k, ler] of Object.entries(CARTOES)) {
    if (k === 'marca' && !org) continue
    const real = await ler().catch((e) => (e.message === 'sem_permissao' ? undefined : e.message))
    const r = ger[k]; const meu = r === undefined ? undefined : k === 'frente' ? JSON.stringify(r) : r.valor !== undefined ? Number(r.valor) : r.situacao ?? r.exibicao
    if (meu !== real) maus.push(`${k}: ${meu} contra ${real}`)
  }
  p.ok('gestao_resumo', maus.length === 0 && Object.keys(ger).every((k) => k in CARTOES), `${nome}: ${maus.join('; ')}`)
  // ---------- meus_acessos ----------
  const meus = await chamar(db, a, 'select multiplica.meus_acessos() r where $1::uuid is not null')
  const pf = (await q('select pf.ver_dados_pessoais v, pf.editar e from multiplica.membro m join multiplica.perfil pf on pf.id = m.perfil_id where m.id = $1', [a.id]))[0]
  const eu = meus.find((x) => x.acesso === a.id)
  p.ok('meus_acessos', eu.dado_pessoal === pf.v && eu.editar === pf.e && meus.every((x) => typeof x.dado_pessoal === 'boolean' && typeof x.editar === 'boolean' && Array.isArray(x.destinos)), `${nome}: dado_pessoal ${eu.dado_pessoal}, editar ${eu.editar}`)
}
p.ok('gestao_resumo', g !== null, 'com gasto e meta na conta')

// ---------- rótulos, milhar e situação ----------
const met = Object.fromEntries((await chamar(db, coord, 'select multiplica.metricas() r where $1::uuid is not null')).map((m) => [m.chave, m.rotulo]))
for (const [k, v] of Object.entries({ cidades: 'Municípios com pessoas', liderancas_ativas: 'Lideranças com entrada em 14 dias', confirmados: 'Celular confirmado pela equipe', pedidos_abertos: 'Pedidos de exclusão' }))
  p.ok('rótulos', met[k] === v, `${k}: ${met[k]}`)
for (const [n, t] of [[7, '7'], [999, '999'], [1000, '1.000'], [30000, '30.000'], [1234567, '1.234.567']])
  p.ok('milhar', (await q('select multiplica.milhar($1) r', [n]))[0].r === t, `${n} vira ${t}`)
await q(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod, indicado_por, canal)
  select $1, 'Pessoa Milhar ' || chr(65 + i % 26), '+5511' || (930000000 + i), '3550308', $2, 'link' from generate_series(1, 1200) i`, [c1, pessoa])
// desde a 61, chamar e dar boas-vindas contam só quem autorizou mensagens
await q(`insert into multiplica.consentimento (pessoa_id, tipo, termo_versao) select id, 'mensagens', 1 from multiplica.pessoa where campanha_id = $1 and nome like 'Pessoa Milhar %'`, [c1])
const acoes = (await fn(coord, 'inicio($1)')).acoes
const comMil = acoes.filter((a) => a.valor >= 1000)
p.ok('milhar', comMil.length >= 2 && comMil.every((a) => /\d\.\d{3}/.test(a.texto) && !/\d{4}/.test(a.texto) && typeof a.valor === 'number'), `tarefas de inicio: ${comMil.map((a) => a.texto).join(' | ')}`)
const orgAdm = acessos.find(([n]) => n === 'frente-admin@example.com')[1]
const antes = (await fn(orgAdm, 'organizacao_resumo($1)')).candidaturas
await q(`update multiplica.campanha set situacao = 'suspensa' where id = $1`, [antes[0].campanha_id])
const depois = (await fn(orgAdm, 'organizacao_resumo($1)')).candidaturas
p.ok('situação da candidatura', antes.every((x) => x.situacao === 'ativa') && depois.find((x) => x.campanha_id === antes[0].campanha_id).situacao === 'suspensa', 'organizacao_resumo diz a situação de cada candidatura')
p.ok('sem acesso', (await erroDe(fn({ id: pessoa, usuario: coord.usuario }, 'gestao_resumo($1)'))) === 'sem_permissao' && (await erroDe(fn({ id: pessoa, usuario: coord.usuario }, 'planilhas_contar($1)'))) === 'sem_permissao', 'as 2 funções novas recusam acesso que não é da conta')

process.exit(p.imprimir('Prova 29: contrato das telas') ? 1 : 0)
