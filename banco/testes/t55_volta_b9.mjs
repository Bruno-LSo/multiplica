// Prova 55 (onda B9): as migrações 67 a 73 vão e voltam sozinhas, com cadastro gravado, e a 2ª ida é igual à 1ª.
// O banco começa com 66 migrações. A volta devolve o texto de cada função, as tabelas, as regras e os gatilhos.
// O que a ida limpa no dado (a marca financeira de perfil com área restrita) não volta: a volta não reabre permissão.
import { novoBanco, aplicar, arquivos, placar } from './base.mjs'

const p = placar()
const CORTE = '202701010900'
const novas = arquivos('migracoes').filter((f) => f >= CORTE && f < '202701020000')
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas')
await aplicar(db, 'exemplo')
const q = async (sql) => (await db.query(sql)).rows
const foto = async () => new Set((await q(`
  select 'funcao ' || f.oid::regprocedure::text || ' ' || f.provolatile::text || ' ' || f.prosecdef || ' ' || coalesce(f.proconfig::text, '') || ' anon=' || has_function_privilege('anon', f.oid, 'execute')
         || ' publico=' || has_function_privilege('public', f.oid, 'execute') || ' ' || md5(replace(pg_get_functiondef(f.oid), chr(13), '')) l
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'coluna ' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') from information_schema.columns where table_schema = 'multiplica'
  union all select 'regra ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'multiplica'::regnamespace
  union all select 'gatilho ' || tgrelid::regclass || ' ' || pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid::regclass::text like 'multiplica.%'
  union all select 'tabela ' || c.relname || ' rls=' || c.relrowsecurity || ' anon=' || has_table_privilege('anon', c.oid, 'select') from pg_class c where c.relnamespace = 'multiplica'::regnamespace and c.relkind = 'r'
  union all select 'indice ' || indexdef from pg_indexes where schemaname = 'multiplica'
  union all select 'termo ' || t.tipo || ' ' || t.versao || ' ' || md5(t.texto) from multiplica.termo t
  union all select 'metrica ' || m::text from multiplica.metrica m`)).map((x) => x.l))
const dif = (a, b) => [...[...a].filter((x) => !b.has(x)).map((x) => '-' + x), ...[...b].filter((x) => !a.has(x)).map((x) => '+' + x)]
const cadastro = async () => JSON.stringify(await q(`select (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.pessoa x) p, (select md5(string_agg(x::text, '|' order by x.slug)) from multiplica.link x) l,
  (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.gasto x) g, (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.consentimento x) c, (select count(*) from multiplica.perfil) f`))
const pop = async () => (await q(`select sum(populacao)::int s, count(*)::int n from multiplica.municipio`))[0]
p.ok('estrutura', novas.length === 7 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações, cada uma com a volta`)
const inicio = await foto(), cad = await cadastro(), pop0 = await pop()
await aplicar(db, 'migracoes', novas); const ida = await foto(), d0 = dif(inicio, ida)
const nomes = (lista) => new Set(lista.map((x) => x.slice(1).match(/^funcao ([\w.]+)\(/)?.[1]).filter(Boolean))
const saiu = [...nomes(d0.filter((x) => x[0] === '-'))].filter((x) => !nomes(d0.filter((y) => y[0] === '+')).has(x))
p.ok('só acréscimo', saiu.length === 0 && !d0.some((x) => /^-(coluna|tabela|indice)/.test(x)), `nenhuma função, coluna, tabela ou índice sai: ${saiu}`)
p.ok('só acréscimo', d0.some((x) => x.startsWith('+tabela populacao_base')) , 'entra a tabela do ano da população')
p.ok('regra permanente', ![...ida].some((x) => /^funcao .* publico=true/.test(x)), 'nenhuma função aberta a public')
p.ok('regra permanente', !d0.some((x) => x[0] === '+' && /^.funcao .* (s|i) .*anon=true/.test(x) && !/convite_abrir|convite_vinculo/.test(x)), `função com login é VOLATILE: ${d0.filter((x) => x[0] === '+' && /^.funcao .* (s|i) .*anon=true/.test(x)).map((x) => x.slice(0, 60))}`)
p.ok('regra permanente', [...ida].filter((x) => x.startsWith('tabela ')).every((x) => / rls=true anon=false/.test(x)), 'toda tabela fechada à tela, com RLS')
const repetidos = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica' group by 1 having count(*) > 1`)
p.ok('regra permanente', repetidos.length === 0, `nome de função sem repetição: ${repetidos.map((x) => x.proname)}`)
p.ok('cadastro intacto', (await cadastro()) === cad, 'pessoas, links, gastos e consentimentos depois da ida')
const pop1 = await pop()
await aplicar(db, 'voltas', [...novas].reverse())
p.ok('a volta devolve o anterior', dif(inicio, await foto()).length === 0, dif(inicio, await foto()).slice(0, 3).join())
const pop2 = await pop()
p.ok('a volta devolve o anterior', pop2.s === 203098893 && pop2.n === 5571 && pop1.s === 214211951 && pop0.n === 5571, `população: ${pop1.s} na ida e ${pop2.s} na volta, a soma da base em uso na versão 14`)
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('2ª ida igual à 1ª', dif(ida, await foto()).length === 0, `dentro de uma transação ${dif(ida, await foto()).slice(0, 2)}`)
p.ok('cadastro intacto', (await cadastro()) === cad && (await pop()).s === pop1.s, 'depois da volta e da 2ª ida')
process.exit(p.imprimir('Prova 55: ida e volta das migrações 67 a 73') ? 1 : 0)
