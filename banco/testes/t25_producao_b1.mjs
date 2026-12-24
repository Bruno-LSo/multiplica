// Prova 25 (onda B1): da produção (30 migrações, com dados gravados) para a versão 7, 1 migração por vez.
// 1. Cada migração: a sonda dela falha antes e passa depois; a volta devolve texto, volatilidade, grant, tabela, índice,
//    gatilho e dado de referência; a 2ª ida é igual à 1ª.
// 2. As 11 voltas em sequência devolvem o estado de produção. Aplicar as 11 numa transação só dá o mesmo resultado.
// 3. Chamada antiga: cada função que já existia responde às mesmas chamadas da web, com os mesmos campos e valores. Só
//    mudam os números das decisões (candidatura fora da conta, dias do calendário) e as regras que a tarefa manda mudar.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, erroDe, novoAcesso, como, pasta } from './base.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = '202612231600_sessao_em_leitura.sql', FIM = '202612250000'
const p = placar()
const novas = arquivos('migracoes').filter((f) => f > BASE && f < FIM)
const montar = async () => {
  const db = await novoBanco()
  await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f <= BASE))
  await aplicar(db, 'cargas')
  await aplicar(db, 'exemplo')
  return db
}
const [db, velho] = await Promise.all([montar(), montar()])
const q = async (sql, args) => (await db.query(sql, args)).rows
p.ok('estado de produção', novas.length === 11 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações novas, cada uma com a volta`)

async function foto(base = db) {
  const r = await base.query(`
    select 'funcao ' || f.oid::regprocedure::text || ' ' || f.provolatile::text || ' ' || f.prosecdef || ' acl=' || coalesce((select string_agg(a::text, ',' order by a::text) from unnest(f.proacl) a), 'padrão')
           || ' ' || md5(replace(pg_get_functiondef(f.oid), chr(13), '')) l
      from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica' and f.prokind = 'f'
    union all select 'tabela ' || c.relname || ' ' || c.relkind::text || ' rls=' || c.relrowsecurity || ' acl=' || coalesce(c.relacl::text, '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica'
    union all select 'indice ' || indexdef from pg_indexes where schemaname = 'multiplica'
    union all select 'gatilho ' || pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica' and not t.tgisinternal
    union all select 'coluna ' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica' and a.attnum > 0 and not a.attisdropped and c.relkind = 'r'
    union all select 'metrica ' || m::text from multiplica.metrica m
    union all select 'resumo ' || d::text from multiplica.resumo_dia d where entradas > 0`)
  return new Set(r.rows.map((x) => x.l))
}
const dif = (a, b) => [...[...a].filter((x) => !b.has(x)).map((x) => '-' + x), ...[...b].filter((x) => !a.has(x)).map((x) => '+' + x)]

// ---------- sondas: 1 por migração. Falsa antes, verdadeira depois ----------
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = (await q('select campanha_id id from multiplica.membro where id = $1', [coord.id]))[0].id
const pessoa = (await q(`select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 order by seq limit 1`, [c1]))[0].id
const plat = await acessoDe(db, 'tesouraria.c1@example.com')
for (const b of [db, velho]) await b.query('insert into multiplica.plataforma_admin (conta_id) values ($1)', [plat.usuario])
const semDados = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas'] })
const daEquipe = await novoAcesso(db, { campanha: c1 }, { destinos: ['equipe', 'historico'], ver: true })
const c4 = await acessoDe(db, 'coordenacao.c4@example.com')
const f = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const passa = async (fn) => { try { return !!(await fn()) } catch { return false } }
let tel = 0
const entra = async () => (await q(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod, indicado_por) values ($1, 'Sonda Exemplo Teste', $2, '3550308', $3) returning id`, [c1, `1194444${String(tel++).padStart(4, '0')}`, pessoa]))[0].id
const somaResumo = async () => (await q('select coalesce(sum(entradas), 0)::int n from multiplica.resumo_dia'))[0].n
const indice = async (n) => (await q(`select 1 from pg_indexes where schemaname = 'multiplica' and indexname = any($1)`, [n])).length === n.length
const SONDAS = {
  conta_da_rede: async () => Number((await f(coord, 'inicio($1)')).numeros.find((n) => n.chave === 'rede_total').valor) === (await q(`select count(*)::int n from multiplica.pessoa where campanha_id = $1 and removido_em is null and papel <> 'candidato'`, [c1]))[0].n,
  filtro_unico: async () => Number((await f(coord, `mapa_dados($1, 'rede_total', null, '{"chaves":["liderancas","novos_7d"]}')`)).total) === Number((await f(coord, `rede_abrir($1, null, '{"chaves":["liderancas","novos_7d"]}', true)`)).total),
  liderancas_por_atividade: async () => (await f(coord, 'liderancas_listar($1)')).linhas.length === 50,
  dado_pessoal: async () => (await erroDe(f(semDados, `pessoas_listar($1, '{"texto":"ana"}')`))) === 'sem_permissao',
  perfil_criado: async () => (await f(daEquipe, 'equipe_listar($1)')).length > 0,
  historico_planilhas: async () => (await f(daEquipe, `planilha($1, 'historico')`)).cortada === false,
  soma_da_plataforma: async () => (await como(db, 'anon', plat.usuario, async (tx) => (await tx.query('select multiplica.plataforma_resumo() r')).rows[0].r)).totais.candidaturas === 4,
  convites: async () => (await f(coord, `link_dias($1, 'ana-ribeiro-exemplo')`)).dias.length === 30,
  convite_de_candidatura: async () => {
    await q(`update multiplica.link set validade = now() - interval '1 hour' where slug = 'frente-exemplo'`)
    const e = await erroDe(f(c4, `organizacao_campanha_incluir($1, 'frente-exemplo')`))
    await q(`update multiplica.link set validade = null where slug = 'frente-exemplo'`)
    await q(`delete from multiplica.organizacao_campanha oc using multiplica.membro m where m.id = $1 and oc.campanha_id = m.campanha_id`, [c4.id])
    return e === 'link_vencido'
  },
  indices: () => indice(['pessoa_conta_dia_idx', 'pessoa_link_slug_idx', 'pessoa_celular_trgm_idx', 'link_da_candidatura_idx', 'link_dono_idx']),
  resumo_dia_parado: async () => { const a = await somaResumo(); const id = await entra(); await q('update multiplica.pessoa set removido_em = now() where id = $1', [id]); const b = await somaResumo(); const id2 = await entra(); const c = await somaResumo(); void id2; return a === b && b === c },
}
const fotos = [await foto()]
for (const [i, arq] of novas.entries()) {
  const nome = arq.slice(13, -4), sonda = SONDAS[nome]
  if (!sonda) { p.ok('sonda', false, `sem sonda para ${arq}`); continue }
  const antes = await passa(sonda)
  const f0 = await foto()
  await aplicar(db, 'migracoes', [arq])
  const f1 = await foto(), depois = await passa(sonda), f1b = await foto()
  p.ok('falha antes, passa depois', !antes && depois, `${31 + i} ${nome}: antes ${antes}, depois ${depois}`)
  await aplicar(db, 'voltas', [arq])
  // A sonda do resumo_dia inclui pessoa: a volta refaz a tabela com ela, então a foto de antes sai do que há em pessoa.
  const d = dif(f0, await foto()).filter((x) => nome !== 'resumo_dia_parado' || !/^[-+]resumo /.test(x))
  p.ok('a volta devolve o anterior', d.length === 0, `${31 + i} ${nome}: ${d.length} diferença(s): ${d.slice(0, 3).join(' | ').slice(0, 300)}`)
  if (nome === 'resumo_dia_parado') {
    const c = (await q(`select (select coalesce(sum(entradas), 0) from multiplica.resumo_dia)::int r, (select count(*) from multiplica.pessoa where removido_em is null)::int p`))[0]
    p.ok('a volta devolve o anterior', c.r === c.p, `resumo_dia refeita: ${c.r} entradas, ${c.p} pessoas ativas`)
  }
  p.ok('a volta devolve o anterior', !(await passa(sonda)), `${31 + i} ${nome}: com a volta, a sonda falha de novo`)
  await aplicar(db, 'migracoes', [arq])
  const d2 = dif(f1b, await foto()).filter((x) => !/^[-+]resumo /.test(x))
  p.ok('2ª ida igual à 1ª', d2.length === 0, `${31 + i} ${nome}: ${d2.slice(0, 2).join(' | ').slice(0, 200)}`)
  void f1
  fotos.push(await foto())
}
const semResumo = (s) => new Set([...s].filter((x) => !x.startsWith('resumo ')))
await aplicar(db, 'voltas', [...novas].reverse())
p.ok('as 11 em sequência', dif(semResumo(fotos[0]), semResumo(await foto())).length === 0, 'as 11 voltas, da última à primeira, devolvem o estado de produção')
await db.exec('begin')
for (const arq of novas) await db.exec(readFileSync(join(pasta('migracoes'), arq), 'utf8'))
await db.exec('commit')
p.ok('as 11 em sequência', dif(semResumo(fotos.at(-1)), semResumo(await foto())).length === 0, 'as 11 numa transação só dão o mesmo estado')

// ---------- 3. chamada antiga: antes e depois, no mesmo dado ----------
// velho fica com 30 migrações. novo recebe os mesmos dados e as 41. entrada_em é igualada pelo id.
const novo = await montar()
await aplicar(novo, 'migracoes', novas)
await novo.query('insert into multiplica.plataforma_admin (conta_id) values ($1)', [plat.usuario])
const ent = (await velho.query('select id, entrada_em::text e from multiplica.pessoa')).rows
await novo.query(`update multiplica.pessoa p set entrada_em = x.e::timestamptz from unnest($1::uuid[], $2::text[]) x (id, e) where p.id = x.id`, [ent.map((x) => x.id), ent.map((x) => x.e)])
const lid = await acessoDe(velho, 'lideranca1.c1@example.com'), part = await acessoDe(velho, 'partido-admin@example.com')
const c2 = (await velho.query(`select id from multiplica.campanha where slug like 'bruno%'`)).rows[0].id
const ANTIGAS = [
  ...[coord, lid].flatMap((a) => ['inicio($1)', 'pessoas_listar($1)', `pessoas_listar($1, '{"chave":"liderancas"}', 2)`, `pessoas_listar($1, '{"texto":"prado"}', 1)`, 'mapa_dados($1)', `mapa_dados($1, 'liderancas')`,
    `mapa_dados($1, 'cidades', null)`, 'rede_abrir($1)', 'regiao_listar($1)', 'meta_listar($1)', 'link_listar($1)', `planilha($1, 'pessoas')`, `planilha($1, 'liderancas')`, `planilha($1, 'numeros')`, `planilha($1, 'links')`].map((s) => [a, s])),
  ...['equipe_listar($1)', 'perfil_listar($1)', 'campanha_abrir($1)', 'gasto_listar($1)', 'titular_listar($1)', 'aliado_listar($1)', 'cenario_listar($1)', 'historico_listar($1)', `planilha($1, 'gastos')`, `planilha($1, 'equipe')`, `planilha($1, 'historico')`].map((s) => [coord, s]),
  [coord, 'rede_abrir($1, $2)', [pessoa]], [coord, 'pessoa_abrir($1, $2)', [pessoa]], [coord, `pessoa_acao($1, array[$2]::uuid[], 'baixar_planilha')`, [pessoa]],
  [part, 'organizacao_resumo($1)'], [part, 'link_listar($1)'], [part, 'equipe_listar($1)'], [part, `mapa_dados($1, 'rede_total', $2)`, [c2]], [part, 'pessoas_listar($1, $2)', [{ campanha: c2 }]], [part, `planilha($1, 'numeros')`],
  [plat, 'metricas()'], [plat, 'plataforma_resumo()'], [plat, 'plataforma_historico()'],
]
// Por nome, como o PostgREST chama: a assinatura antiga cai na nova.
const NOMEADAS = ['rede_abrir(p_acesso => $1)', `mapa_dados(p_acesso => $1, p_indicador => 'novos_7d')`, `pessoas_listar(p_acesso => $1, p_filtro => '{}', p_pagina => 1)`]
for (const s of NOMEADAS) ANTIGAS.push([coord, s])
const resp = (base, [a, s, args = []]) => como(base, 'anon', a.usuario, async (tx) => (await tx.query(`select multiplica.${s} r`, /\$1/.test(s) ? [a.id, ...args] : [])).rows[0].r)
// Campos que a decisão muda de valor, e datas da montagem de cada banco.
const LIVRE = /^(valor|total|atual|pessoas|rede|novos_7d|novos_14d|cidades|cadastros|n|descricao|texto|quando|criado_em|validade|desde|pedido_em|prazo_em|aprovado_em|aceito_em|revogado_em|mudado_em|data|dia|visitas|id|pedido|linhas|perfil_id|alvo_id)$/
const comparar = (a, b, k = '', dentro = '') => {
  const ruins = []
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return [`${dentro}: deixou de ser lista`]
    if (a.length !== b.length && !['linhas', 'municipios', 'dias', 'ultimas', 'fontes', 'acoes'].includes(k)) ruins.push(`${dentro}: ${a.length} e ${b.length} itens`)
    // Lista em que a candidatura saiu ou a janela andou: compara os itens de mesmo id ou chave.
    const de = (x) => !x || typeof x !== 'object' || x.acao ? undefined : x.candidatura ? x.candidatura + x.chave : x.id ?? x.slug ?? x.cod ?? x.chave ?? x.campanha_id
    const por = new Map(b.map((x) => [de(x), x]))
    a.forEach((x, i) => { const y = de(x) !== undefined ? por.get(de(x)) : b[i]; if (y !== undefined) ruins.push(...comparar(x, y, k, `${dentro}[]`)) })
  } else if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object') return [`${dentro}: deixou de ser objeto`]
    for (const x of Object.keys(a)) { if (!(x in b)) ruins.push(`${dentro}.${x}: campo sumiu`); else ruins.push(...comparar(a[x], b[x], x, `${dentro}.${x}`)) }
  } else if (typeof a !== typeof b && a !== null && b !== null) ruins.push(`${dentro}: ${typeof a} virou ${typeof b}`)
  else if (!LIVRE.test(k) && JSON.stringify(a) !== JSON.stringify(b)) ruins.push(`${dentro}: ${JSON.stringify(a)} e ${JSON.stringify(b)}`)
  return ruins
}
for (const c of ANTIGAS) {
  let r
  try { r = [...new Set(comparar(await resp(velho, c), await resp(novo, c)))] } catch (e) { r = ['erro ' + e.message] }
  p.ok('chamada antiga', r.length === 0, `${c[1]}: ${r.length} diferença(s): ${r.slice(0, 3).join(' | ').slice(0, 320)}`)
}
// Os números mudam só pelo tamanho das decisões: a candidatura (1 pessoa) no total.
const va = await resp(velho, [coord, 'inicio($1)']), vn = await resp(novo, [coord, 'inicio($1)'])
const val = (r, k) => Number(r.numeros.find((n) => n.chave === k).valor)
p.ok('chamada antiga', val(va, 'rede_total') - val(vn, 'rede_total') === 1 && val(va, 'liderancas') === val(vn, 'liderancas') && val(va, 'cidades') === val(vn, 'cidades'), `rede ${val(va, 'rede_total')} e ${val(vn, 'rede_total')}: sai só a candidatura`)
const sobrecarga = (await novo.query(`select proname from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica' group by 1 having count(*) > 1`)).rows
p.ok('chamada antiga', sobrecarga.length === 0, `nenhum nome de função repetido: o PostgREST resolve todas (${sobrecarga.map((x) => x.proname).join(', ')})`)
process.exit(p.imprimir('Prova 25: da produção para a versão 7') ? 1 : 0)
