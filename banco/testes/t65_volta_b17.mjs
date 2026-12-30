// Prova 65 (onda B17): as migrações 80 a 83 vão e voltam sozinhas, com cadastro gravado, e a 2ª ida é igual à 1ª. O banco
// começa com 79 migrações. Confere as regras permanentes e que, na volta, o final antigo do link continua a abrir o convite.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, como } from './base.mjs'

const p = placar(), CORTE = '202701050900'
const novas = arquivos('migracoes').filter((f) => f >= CORTE && f < '202701060000')
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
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
p.ok('estrutura', novas.length === 4 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações, cada uma com a volta`)
const inicio = await foto(), cad = await cadastro()
await aplicar(db, 'migracoes', novas); const ida = await foto(), d = dif(inicio, ida)
const nomes = (sinal) => new Set(d.filter((x) => x.startsWith(`${sinal}funcao `)).map((x) => x.match(/multiplica\.(\w+)\(/)[1]))
const [mais, menos] = [nomes('+'), nomes('-')]
p.ok('só acréscimo', [...menos].every((x) => mais.has(x)) && !d.some((x) => /^-(coluna|tabela|indice|gatilho|termo|metrica)/.test(x)), 'nenhuma função, coluna, tabela, índice nem gatilho sai')
p.ok('só acréscimo', [...mais].filter((x) => !menos.has(x)).sort().join() === 'acesso_ganho,codigo_cabe_na_origem,eleicao_proxima,link_final_mudar,nome_no_email', `funções novas: ${[...mais].filter((x) => !menos.has(x)).sort()}`)
p.ok('só acréscimo', [...menos].sort().join() === 'conta_garantir,email_enviar,email_modelo,link_ativo,listas_cadastro,organizacao_campanha_incluir,organizacao_candidatura_criar,senha_codigo_pedir', `funções trocadas: ${[...menos].sort()}`)
p.ok('só acréscimo', d.filter((x) => x.startsWith('-regra')).every((x) => /email_envio_tipo_check|link_tipo_check|link_campanha_obrigatoria/.test(x)) && d.filter((x) => x.startsWith('+coluna')).length === 3, '3 colunas novas; 3 regras passam a aceitar mais')
const pub = /anon=true publico=false/
p.ok('regra permanente', d.filter((x) => x.startsWith('+funcao')).every((x) => ['listas_cadastro', 'organizacao_campanha_incluir', 'organizacao_candidatura_criar', 'senha_codigo_pedir', 'link_final_mudar'].includes(x.match(/multiplica\.(\w+)\(/)[1]) ? pub.test(x) && / v true /.test(x) : /anon=false publico=false/.test(x)), 'aberta à tela: VOLATILE, SECURITY DEFINER e sem public; as outras, fechadas')
p.ok('regra permanente', [...ida].filter((x) => x.startsWith('tabela ')).every((x) => / rls=true anon=false/.test(x)), 'toda tabela fechada à tela, com RLS')
const repetidos = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica' group by 1 having count(*) > 1`)
p.ok('regra permanente', repetidos.length === 0, `nome de função sem repetição: ${repetidos.map((x) => x.proname)}`)
p.ok('regra permanente', (await q(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica'`))[0].n === 242, '242 funções: 237 e mais 5')
p.ok('cadastro intacto', (await cadastro()).replace(/"l":"\w+"/, '') === cad.replace(/"l":"\w+"/, ''), 'pessoas, gastos e termos iguais depois da ida')
p.ok('cadastro intacto', (await q('select count(*)::int n from multiplica.link where atual is not null'))[0].n === 0, 'nenhum link muda na ida')
await aplicar(db, 'voltas', [...novas].reverse())
p.ok('a volta devolve o anterior', dif(inicio, await foto()).length === 0 && (await cadastro()) === cad, `sem uso: ${dif(inicio, await foto()).slice(0, 3).join()}`)
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('2ª ida igual à 1ª', dif(ida, await foto()).length === 0, `dentro de uma transação ${dif(ida, await foto()).slice(0, 2)}`)

/* ---------- volta depois de usar ---------- */
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), frente = await acessoDe(db, 'frente-admin@example.com')
const [{ slug: v1 }] = await q(`select c.slug from multiplica.campanha c join multiplica.membro m on m.campanha_id = c.id where m.id = '${coord.id}'`), [{ slug: o1 }] = await q(`select o.slug from multiplica.organizacao o join multiplica.membro m on m.organizacao_id = o.id where m.id = '${frente.id}'`)
await chamar(db, coord, 'select multiplica.link_final_mudar($1, $2) r', ['final-de-prova']); await chamar(db, frente, 'select multiplica.link_final_mudar($1, $2) r', ['frente-de-prova'])
await db.exec(`insert into multiplica.email_envio (envio, tipo, para_hash, situacao) values (gen_random_uuid(), 'acesso_novo', repeat('a', 64), 'nao_configurado')`)
await aplicar(db, 'voltas', [...novas].reverse())
const abrir = (s) => como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.convite_abrir($1) r', [s])).rows[0].r)
const abertos = []
for (const s of [v1, 'final-de-prova', o1, 'frente-de-prova']) abertos.push((await abrir(s)).ok)
p.ok('volta depois de usar', abertos.every((x) => x === true), 'o final antigo e o atual abrem, da candidatura e da Frente')
const sobra = dif(inicio, await foto())
p.ok('volta depois de usar', sobra.every((x) => /email_envio_tipo_check/.test(x)) && (await q(`select count(*)::int n from multiplica.email_envio where tipo = 'acesso_novo'`))[0].n === 1, 'o registro do envio fica, e a regra do tipo volta sem conferir a linha antiga')
await aplicar(db, 'migracoes', novas)
p.ok('volta depois de usar', dif(ida, await foto()).length === 0 && (await abrir(v1)).ok === true, `a ida depois da volta com uso funciona ${dif(ida, await foto()).slice(0, 2)}`)
process.exit(p.imprimir('Prova 65: ida e volta das migrações 80 a 83') ? 1 : 0)
