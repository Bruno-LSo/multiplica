// Prova 32 (onda B2): cada migração da 42 à 50 volta sozinha, com dados gravados, e a 2ª ida é igual à 1ª.
// A foto compara texto, volatilidade e permissão de cada função, tabela, coluna, índice, restrição, gatilho e métrica.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, como, erroDe } from './base.mjs'

const p = placar()
const INICIO = '202612250000'
const novas = arquivos('migracoes').filter((f) => f > INICIO && f < '202612260000')
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < INICIO))
await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
const q = async (sql, args) => (await db.query(sql, args)).rows
const foto = async () => new Set((await q(`
  select 'funcao ' || f.oid::regprocedure::text || ' ' || f.provolatile::text || ' ' || f.prosecdef || ' ' || coalesce(f.proconfig::text, '') || ' anon=' || has_function_privilege('anon', f.oid, 'execute')
         || ' publico=' || has_function_privilege('public', f.oid, 'execute') || ' ' || md5(replace(pg_get_functiondef(f.oid), chr(13), '')) l
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'tabela ' || c.relname || ' ' || c.relkind::text || ' rls=' || c.relrowsecurity || ' anon=' || has_table_privilege('anon', c.oid, 'select') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica' and c.relkind = 'r'
  union all select 'indice ' || indexdef from pg_indexes where schemaname = 'multiplica'
  union all select 'restricao ' || c.conrelid::regclass::text || ' ' || c.conname || ' ' || pg_get_constraintdef(c.oid) from pg_constraint c join pg_namespace n on n.oid = c.connamespace where n.nspname = 'multiplica'
  union all select 'gatilho ' || pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica' and not t.tgisinternal
  union all select 'coluna ' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || a.attnotnull from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica' and a.attnum > 0 and not a.attisdropped and c.relkind = 'r'
  union all select 'metrica ' || m::text from multiplica.metrica m`)).map((x) => x.l))
const dif = (a, b) => [...[...a].filter((x) => !b.has(x)).map((x) => '-' + x), ...[...b].filter((x) => !a.has(x)).map((x) => '+' + x)]
const cadastro = async () => JSON.stringify((await q(`select (select count(*) from multiplica.pessoa) p, (select count(*) from multiplica.conta) c, (select count(*) from multiplica.membro) m, (select count(*) from multiplica.auditoria) a,
  (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.pessoa x) h`))[0])
p.ok('estrutura', novas.length === 9 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações, cada uma com a volta`)

const fotos = [await foto()]
for (const f of novas) {
  const antes = fotos.at(-1), cad = await cadastro()
  await aplicar(db, 'migracoes', [f]); const ida = await foto()
  p.ok('a ida muda o banco', dif(antes, ida).length > 0, f)
  await aplicar(db, 'voltas', [f]); const d = dif(antes, await foto())
  p.ok('a volta devolve o anterior', d.length === 0, `${f}: ${d.slice(0, 3).join(' || ').slice(0, 400)}`)
  await aplicar(db, 'migracoes', [f]); const d2 = dif(ida, await foto())
  p.ok('2ª ida igual à 1ª', d2.length === 0, `${f}: ${d2.slice(0, 3).join(' || ').slice(0, 400)}`)
  p.ok('cadastro intacto', (await cadastro()) === cad, f)
  fotos.push(ida)
}
const final = fotos.at(-1)
p.ok('regra permanente', ![...final].some((x) => /^funcao .* publico=true/.test(x)), 'nenhuma função aberta a public')
p.ok('regra permanente', ![...final].some((x) => /^tabela .*(rls=false|anon=true)/.test(x)), 'toda tabela com RLS e sem leitura para anon')

// ---------- as 9 voltas em sequência, depois de uso: links repetidos, pedidos e chaves gravados ----------
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = (await q('select campanha_id c from multiplica.membro where id = $1', [coord.id]))[0].c
await q(`update multiplica.campanha set campos_cadastro = '{email}' where id = $1`, [c1])
const perfil = (await q(`select id from multiplica.perfil where campanha_id = $1 and tipo = 'acesso_total'`, [c1]))[0].id
await chamar(db, coord, `select multiplica.link_criar($1, 'equipe-volta', 'equipe', 'Equipe', null, $2) r`, [perfil], { 'x-multiplica-chave': '11111111-1111-4111-8111-111111111111' })
let i = 0
const convidar = (slug, nome, email) => como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.convite_cadastrar($1, $2) r', [slug, { nome, email, celular: '1190000550' + ++i, pais: 'BR', municipio: '3550308', consentimentos: { cadastro: true } }])).rows[0].r, `198.18.7.${++i}`)
const a = await convidar('equipe-volta', 'Volta Prova Um', 'volta@example.com'); const b = await convidar('equipe-volta', 'Volta Prova Dois', 'volta@example.com')
const c = await convidar(b.slug, 'Terceiro Da Volta', 'tres@example.com')
p.ok('voltas com uso', a.ok && b.ok && c.ok && (await q(`select 1 from multiplica.link where tipo = 'repetido'`)).length === 1 && (await q('select 1 from multiplica.pedido_acesso')).length === 1, 'há link repetido, pedido e chave gravados')
const n0 = await cadastro()
const e = await erroDe(aplicar(db, 'voltas', [...novas].reverse()))
p.ok('voltas com uso', e === null && dif(fotos[0], await foto()).length === 0, `as 9 voltas em sequência devolvem o estado da migração 41 (${e})`)
p.ok('voltas com uso', JSON.parse(await cadastro()).p === JSON.parse(n0).p && (await q(`select l.tipo from multiplica.pessoa p join multiplica.link l on l.slug = p.link_slug where p.nome = 'Terceiro da Volta'`))[0]?.tipo === 'pessoal', 'nenhuma pessoa sai; quem entrou pelo link repetido passa ao link pessoal')
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('voltas com uso', dif(final, await foto()).length === 0, 'as 9 de novo, numa transação só, dão o mesmo banco')
process.exit(p.imprimir('Prova 32: ida e volta das migrações 42 a 50') ? 1 : 0)
