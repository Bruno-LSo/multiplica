// Prova 35 (onda B3): cada migração da 51 à 55 volta sozinha, com cadastro gravado, e a 2ª ida é igual à 1ª.
// O banco começa como o de produção: 50 migrações, a lista antiga de palavras e a população em 0.
import { novoBanco, aplicar, arquivos, placar } from './base.mjs'

const p = placar()
const CORTE = '202612260000', FIM = '202612270000'
const novas = arquivos('migracoes').filter((f) => f > CORTE && f < FIM)
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas')
await db.exec(`delete from multiplica.palavra_reservada where palavra in ('404', 'erro', 'exemplo', 'ferramentas', 'fontes', 'integracao', 'publicacao', 'testes');
  update multiplica.municipio set populacao = 0 where cod_ibge = '5101837'`)
await aplicar(db, 'exemplo')
const q = async (sql) => (await db.query(sql)).rows
const foto = async () => new Set((await q(`
  select 'funcao ' || f.oid::regprocedure::text || ' ' || f.provolatile::text || ' ' || f.prosecdef || ' ' || coalesce(f.proconfig::text, '') || ' anon=' || has_function_privilege('anon', f.oid, 'execute')
         || ' publico=' || has_function_privilege('public', f.oid, 'execute') || ' ' || md5(replace(pg_get_functiondef(f.oid), chr(13), '')) l
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'palavra ' || palavra from multiplica.palavra_reservada
  union all select 'municipio ' || m::text from multiplica.municipio m`)).map((x) => x.l))
const dif = (a, b) => [...[...a].filter((x) => !b.has(x)).map((x) => '-' + x), ...[...b].filter((x) => !a.has(x)).map((x) => '+' + x)]
const cadastro = async () => JSON.stringify(await q(`select (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.pessoa x) p, (select md5(string_agg(x::text, '|' order by x.slug)) from multiplica.link x) l,
  (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.perfil x) f, (select count(*) from multiplica.auditoria) a`))
p.ok('estrutura', novas.length === 5 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações, cada uma com a volta`)
const inicio = await foto(), cad = await cadastro()
const MUDA = [2, 1, 1, 8, 1] // funções, palavras ou municípios que cada uma toca
for (const [i, f] of novas.entries()) {
  const antes = await foto()
  await aplicar(db, 'migracoes', [f]); const ida = await foto(), d0 = dif(antes, ida)
  p.ok('a ida muda só o previsto', d0.filter((x) => x[0] === '+').length === MUDA[i], `${f}: ${d0.length}`)
  await aplicar(db, 'voltas', [f]); const d1 = dif(antes, await foto())
  p.ok('a volta devolve o anterior', d1.length === 0, `${f}: ${d1.slice(0, 2)}`)
  await aplicar(db, 'migracoes', [f]); const d2 = dif(ida, await foto())
  p.ok('2ª ida igual à 1ª', d2.length === 0, `${f}: ${d2.slice(0, 2)}`)
}
const final = await foto()
p.ok('regra permanente', ![...final].some((x) => /^funcao .* publico=true/.test(x)), 'nenhuma função aberta a public')
await aplicar(db, 'voltas', [...novas].reverse())
p.ok('as 5 juntas', dif(inicio, await foto()).length === 0, 'as 5 voltas em sequência devolvem a migração 50')
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('as 5 juntas', dif(final, await foto()).length === 0, 'as 5 de novo, numa transação só, dão o mesmo banco')
p.ok('as 5 juntas', (await cadastro()) === cad, 'pessoas, links, perfis e histórico intactos')
process.exit(p.imprimir('Prova 35: ida e volta das migrações 51 a 55') ? 1 : 0)
