// Prova 47 (onda B7): a migração 65 vai e volta sozinha, com cadastro gravado, e a 2ª ida é igual à 1ª.
// O banco começa com 64 migrações. A volta devolve historico_pagina da 64 e tira a função nova.
import { novoBanco, aplicar, arquivos, placar } from './base.mjs'

const p = placar()
const CORTE = '202612300000', FIM = '202612310000'
const novas = arquivos('migracoes').filter((f) => f > CORTE && f < FIM)
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas')
await aplicar(db, 'exemplo')
const q = async (sql) => (await db.query(sql)).rows
const foto = async () => new Set((await q(`
  select 'funcao ' || f.oid::regprocedure::text || ' ' || f.provolatile::text || ' ' || f.prosecdef || ' ' || coalesce(f.proconfig::text, '') || ' anon=' || has_function_privilege('anon', f.oid, 'execute')
         || ' publico=' || has_function_privilege('public', f.oid, 'execute') || ' ' || md5(replace(pg_get_functiondef(f.oid), chr(13), '')) l
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'indice ' || indexdef from pg_indexes where schemaname = 'multiplica'
  union all select 'metrica ' || m::text from multiplica.metrica m`)).map((x) => x.l))
const dif = (a, b) => [...[...a].filter((x) => !b.has(x)).map((x) => '-' + x), ...[...b].filter((x) => !a.has(x)).map((x) => '+' + x)]
const cadastro = async () => JSON.stringify(await q(`select (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.pessoa x) p, (select md5(string_agg(x::text, '|' order by x.slug)) from multiplica.link x) l,
  (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.perfil x) f, (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.auditoria x) a`))
p.ok('estrutura', novas.length === 1 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migração, com a volta`)
const inicio = await foto(), cad = await cadastro()
await aplicar(db, 'migracoes', novas); const ida = await foto(), d0 = dif(inicio, ida)
p.ok('a ida muda só o previsto', d0.filter((x) => x[0] === '+').length === 2 && d0.filter((x) => x[0] === '-').length === 1, `1 função muda e 1 entra: ${d0.map((x) => x.slice(0, 60)).join(' ; ')}`)
p.ok('regra permanente', ![...ida].some((x) => /^funcao .* publico=true/.test(x)), 'nenhuma função aberta a public')
p.ok('regra permanente', !d0.some((x) => x[0] === '+' && / (s|i) .*anon=true/.test(x)), 'função com login é VOLATILE')
const repetidos = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica' group by 1 having count(*) > 1`)
p.ok('regra permanente', repetidos.length === 0, `nome de função sem repetição: ${repetidos.map((x) => x.proname)}`)
p.ok('regra permanente', ['historico_fora'].every((n) => [...ida].filter((x) => x.startsWith('funcao multiplica.' + n + '(') || x.startsWith('funcao ' + n + '(')).every((x) => x.includes('anon=false'))), 'a nova não abre à tela')
await aplicar(db, 'voltas', novas)
p.ok('a volta devolve o anterior', dif(inicio, await foto()).length === 0, dif(inicio, await foto()).slice(0, 2).join())
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('2ª ida igual à 1ª', dif(ida, await foto()).length === 0, 'dentro de uma transação')
p.ok('cadastro intacto', (await cadastro()) === cad, 'pessoas, links, perfis e histórico')
process.exit(p.imprimir('Prova 47: ida e volta da migração 65') ? 1 : 0)
