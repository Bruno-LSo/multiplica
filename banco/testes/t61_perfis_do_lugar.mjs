// Prova 61 (onda B14): migração 79. plataforma_perfis devolve todos os perfis da organização ou da candidatura, também os
// que ninguém usa ainda; só a administração da plataforma chama; o perfil com a permissão financeira não aparece; todo
// perfil devolvido serve em plataforma_acesso_incluir. A migração vai e volta, e a 2ª ida é igual à 1ª.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, como, erroDe } from './base.mjs'

const p = placar(), CORTE = '202701040900'
const nova = arquivos('migracoes').filter((f) => f.startsWith(CORTE))
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
const q = async (sql, args) => (await db.query(sql, args)).rows
const foto = async () => new Set((await q(`select f.oid::regprocedure::text || ' ' || f.provolatile::text || ' ' || f.prosecdef || ' ' || coalesce(f.proconfig::text, '')
  || ' anon=' || has_function_privilege('anon', f.oid, 'execute') || ' publico=' || has_function_privilege('public', f.oid, 'execute') || ' ' || md5(replace(pg_get_functiondef(f.oid), chr(13), '')) l
  from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'`)).map((x) => x.l))
const dif = (a, b) => [...[...a].filter((x) => !b.has(x)).map((x) => '-' + x), ...[...b].filter((x) => !a.has(x)).map((x) => '+' + x)]

/* ---------- ida, volta e 2ª ida ---------- */
const antes = await foto()
await db.query('insert into multiplica.plataforma_admin (conta_id) select id from multiplica.conta where email = $1 on conflict do nothing', ['partido-admin@example.com'])
await aplicar(db, 'migracoes', nova); const ida = await foto(), d = dif(antes, ida)
p.ok('só acréscimo', nova.length === 1 && d.length === 1 && d[0].startsWith('+') && /plataforma_perfis\(uuid\) v true .*anon=true publico=false/.test(d[0]), d.join().slice(0, 140))
await aplicar(db, 'voltas', nova)
p.ok('a volta devolve o anterior', dif(antes, await foto()).length === 0, 'nenhuma função a mais nem a menos')
await aplicar(db, 'migracoes', nova)
p.ok('2ª ida igual à 1ª', dif(ida, await foto()).length === 0, 'mesmo texto e mesmas permissões')

/* ---------- quem chama ---------- */
const [{ conta_id: adm }] = await q('select conta_id from multiplica.plataforma_admin limit 1')
const pedir = (conta, alvo) => como(db, 'anon', conta, async (tx) => (await tx.query('select multiplica.plataforma_perfis($1) r', [alvo])).rows[0].r)
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const [{ campanha_id: c1 }] = await q('select campanha_id from multiplica.membro where id = $1', [coord.id])
p.ok('permissão', (await erroDe(pedir(coord.usuario, c1))) === 'sem_permissao', 'o Acesso total de uma candidatura não chama')
p.ok('alvo', (await erroDe(pedir(adm, '00000000-0000-4000-8000-000000000000'))) === 'alvo_nao_existe' && (await erroDe(pedir(adm, null))) === 'alvo_nao_existe', 'lugar que não existe é recusado')

/* ---------- todos os perfis de cada lugar, contra a tabela ---------- */
const lugares = await q(`select id, 'organizacao' que from multiplica.organizacao union all select id, 'campanha' from multiplica.campanha`)
let iguais = 0, semGente = 0
for (const l of lugares) {
  const r = await pedir(adm, l.id)
  const t = await q(`select id from multiplica.perfil where ${l.que}_id = $1 and not (financeiro and tipo = 'personalizado') order by id`, [l.id])
  const usados = await q('select distinct perfil_id from multiplica.membro where campanha_id = $1 or organizacao_id = $1', [l.id])
  if (r.map((x) => x.id).sort().join() === t.map((x) => x.id).join() && r.every((x) => Object.keys(x).sort().join() === 'fixo,id,nome,tipo')) iguais++
  semGente += r.filter((x) => !usados.some((u) => u.perfil_id === x.id)).length
}
p.ok('todos os perfis', iguais === lugares.length && semGente > 0, `${iguais} de ${lugares.length} lugares iguais à tabela; ${semGente} perfis sem ninguém agora aparecem`)

/* ---------- organização recém-criada: os 2 perfis, e o 2º serve ---------- */
const [{ id: org }] = await q(`insert into multiplica.organizacao (nome, tipo, slug) values ('Frente Prova Nova', 'frente', 'frente-prova-nova') returning id`).catch(async () => [{ id: null }])
const alvo = org || lugares.find((l) => l.que === 'organizacao').id
const perfis = await pedir(adm, alvo)
p.ok('perfis fixos', perfis.length >= 2 && perfis.some((x) => x.tipo === 'acesso_total') && perfis.some((x) => x.tipo !== 'acesso_total'), perfis.map((x) => x.nome).join(', '))
const outro = perfis.find((x) => x.tipo !== 'acesso_total')
const inc = await como(db, 'anon', adm, async (tx) => (await tx.query('select multiplica.plataforma_acesso_incluir($1, $2, $3, $4) r', [alvo, 'Bia Prova Exemplo', 'bia.perfil@example.com', outro.id])).rows[0].r)
p.ok('serve para incluir', !!inc.acesso && (await q('select perfil_id from multiplica.membro where id = $1', [inc.acesso]))[0].perfil_id === outro.id, `acesso incluído com ${outro.nome}`)

/* ---------- o perfil com a permissão financeira não aparece ---------- */
const [{ id: caixa }] = await q(`insert into multiplica.perfil (campanha_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro) values ($1, 'Caixa Prova', 'personalizado', '{inicio,gastos}', false, false, true) returning id`, [c1])
p.ok('financeiro oculto', !(await pedir(adm, c1)).some((x) => x.id === caixa || /Caixa/.test(x.nome)), 'o nome do perfil não vai à plataforma')
process.exit(p.imprimir('Prova 61: todos os perfis do lugar para a administração da plataforma') ? 1 : 0)
