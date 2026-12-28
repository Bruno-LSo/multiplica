// Prova 59 (onda B12): as migrações 74 a 77 vão e voltam sozinhas, com cadastro gravado, e a 2ª ida é igual à 1ª.
// O banco começa com 73 migrações. Confere também a mensagem do final do link e a tarefa do pg_cron.
import { novoBanco, aplicar, arquivos, placar } from './base.mjs'

const p = placar()
const CORTE = '202701020900'
const novas = arquivos('migracoes').filter((f) => f >= CORTE && f < '202701030000')
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas')
await aplicar(db, 'exemplo')
// o mínimo do pg_cron: guarda e tira a tarefa pelo nome
await db.exec(`create schema cron; create table cron.job (jobname text primary key, schedule text, command text);
  create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$ insert into cron.job values (job_name, schedule, command) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning 1::bigint $$;
  create function cron.unschedule(job_name text) returns boolean language sql as $$ delete from cron.job where jobname = job_name returning true $$;`)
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
const tarefas = async () => JSON.stringify(await q('select * from cron.job'))
p.ok('estrutura', novas.length === 4 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações, cada uma com a volta`)
const inicio = await foto(), cad = await cadastro()
await aplicar(db, 'migracoes', novas); const ida = await foto(), d0 = dif(inicio, ida)
const nomes = (lista) => new Set(lista.map((x) => x.slice(1).match(/^funcao ([\w.]+)\(/)?.[1]).filter(Boolean))
const saiu = [...nomes(d0.filter((x) => x[0] === '-'))].filter((x) => !nomes(d0.filter((y) => y[0] === '+')).has(x))
p.ok('só acréscimo', saiu.length === 0 && !d0.some((x) => /^-(coluna|tabela|indice|regra|gatilho)/.test(x)), `nada sai: ${saiu}`)
p.ok('só acréscimo', d0.filter((x) => x.startsWith('+tabela ')).map((x) => x.split(' ')[1]).sort().join() === 'email_envio,email_parametro,senha_codigo', 'entram 3 tabelas')
p.ok('regra permanente', ![...ida].some((x) => /^funcao .* publico=true/.test(x)), 'nenhuma função aberta a public')
p.ok('regra permanente', !d0.some((x) => x[0] === '+' && /^.funcao .* (s|i) .*anon=true/.test(x)), 'função aberta à tela é VOLATILE')
p.ok('regra permanente', [...ida].filter((x) => x.startsWith('tabela ')).every((x) => / rls=true anon=false/.test(x)), 'toda tabela fechada à tela, com RLS')
const repetidos = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica' group by 1 having count(*) > 1`)
p.ok('regra permanente', repetidos.length === 0, `nome de função sem repetição: ${repetidos.map((x) => x.proname)}`)
p.ok('final do link', (await q(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica' and p.prosrc ~ 'Este endereço (já|é)'`))[0].n === 0 && (await q(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica' and p.prosrc like '%Este final do link%'`))[0].n === 5, 'as 5 funções dizem final do link')
p.ok('pg_cron', /multiplica_email_conferir.*\*\/30/.test(await tarefas()), 'a tarefa que confere a resposta')
p.ok('cadastro intacto', (await cadastro()) === cad, 'depois da ida')
await aplicar(db, 'voltas', [...novas].reverse())
p.ok('a volta devolve o anterior', dif(inicio, await foto()).length === 0 && (await tarefas()) === '[]', dif(inicio, await foto()).slice(0, 3).join())
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('2ª ida igual à 1ª', dif(ida, await foto()).length === 0, `dentro de uma transação ${dif(ida, await foto()).slice(0, 2)}`)
p.ok('cadastro intacto', (await cadastro()) === cad, 'depois da volta e da 2ª ida')
process.exit(p.imprimir('Prova 59: ida e volta das migrações 74 a 77') ? 1 : 0)
