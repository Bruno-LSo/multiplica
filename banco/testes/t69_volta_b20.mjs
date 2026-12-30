// Prova 69 (onda B20): a migração 85 vai e volta sozinha, com cadastro gravado, e a 2ª ida é igual à 1ª. O banco começa com 84
// migrações. Confere que entram 2 funções, que só o texto de 3 muda, com as mesmas permissões, e que o ano gravado fica depois da volta.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, erroDe } from './base.mjs'

const p = placar(), CORTE = '202701070900'
const novas = arquivos('migracoes').filter((f) => f >= CORTE && f < '202701080000')
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
const q = async (sql) => (await db.query(sql)).rows
const foto = async () => new Map((await q(`
  select 'funcao ' || f.oid::regprocedure::text k, f.provolatile::text || f.prosecdef || coalesce(f.proconfig::text, '') || coalesce(f.proacl::text, '') regra, md5(replace(pg_get_functiondef(f.oid), chr(13), '')) texto
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'coluna ' || table_name || '.' || column_name, data_type || is_nullable || coalesce(column_default, ''), '' from information_schema.columns where table_schema = 'multiplica'
  union all select 'regra ' || conrelid::regclass || ' ' || conname, pg_get_constraintdef(oid), '' from pg_constraint where connamespace = 'multiplica'::regnamespace
  union all select 'gatilho ' || tgrelid::regclass || ' ' || tgname, pg_get_triggerdef(oid), '' from pg_trigger where not tgisinternal and tgrelid::regclass::text like 'multiplica.%'
  union all select 'indice ' || indexname, indexdef, '' from pg_indexes where schemaname = 'multiplica'`)).map((x) => [x.k, x]))
const mudou = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k)))
const cadastro = async () => JSON.stringify(await q(`select (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.campanha x) c, (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.pessoa x) p,
  (select md5(string_agg(x::text, '|' order by x.id)) from multiplica.perfil x) f, (select count(*) from multiplica.auditoria) a`))

p.ok('estrutura', novas.length === 1 && arquivos('voltas').includes(novas[0]), `${novas.length} migração, com a volta`)
const inicio = await foto(), cad = await cadastro()
await aplicar(db, 'migracoes', novas)
const ida = await foto(), d = mudou(inicio, ida)
p.ok('só acréscimo', d.map((k) => k.match(/^funcao (?:multiplica\.)?(\w+)\(/)?.[1]).sort().join() === 'candidatura_gravar,eleicao_ano_ler,eleicao_faixa,listas_cadastro,organizacao_candidatura_criar', `entram 2 funções, mudam 3 e mais nada: ${d}`)
const mudam = d.filter((k) => inicio.has(k))
p.ok('só acréscimo', mudam.length === 3 && mudam.every((k) => inicio.get(k).regra === ida.get(k)?.regra) && ida.size === inicio.size + 2, 'nada sai; nas 3, permissão, SECURITY DEFINER e search_path iguais')
p.ok('cadastro intacto', await cadastro() === cad, 'candidaturas, pessoas, perfis e auditoria iguais depois da ida')
await aplicar(db, 'voltas', novas)
p.ok('a volta devolve o anterior', mudou(inicio, await foto()).length === 0 && await cadastro() === cad, `sem uso: ${mudou(inicio, await foto())}`)
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('2ª ida igual à 1ª', mudou(ida, await foto()).length === 0, 'dentro de uma transação')

const partido = await acessoDe(db, 'partido-admin@example.com')
let n = 0
const criar = (ano) => chamar(db, partido, `select multiplica.organizacao_candidatura_criar($1, $2, 'Bia Prova Exemplo', $3) r`, [{ nome: 'Pessoa de Prova', nome_urna: 'Prova', cargo: 'governador', ufs: ['SP'], slug: `volta-da-faixa-${++n}`, eleicao_ano: ano }, `volta.${n}@example.com`])
const [{ ano }] = await q('select extract(year from now())::int + 5 ano'), anoDe = async (id) => (await q(`select eleicao_ano a from multiplica.campanha where id = '${id}'`))[0].a
const { campanha_id } = await criar(ano)
p.ok('volta depois de usar', await erroDe(criar(2100)) === 'ano_invalido', 'com a 85, a criação recusa 2100')
await aplicar(db, 'voltas', novas)
p.ok('volta depois de usar', await anoDe(campanha_id) === ano, 'o ano gravado fica')
p.ok('volta depois de usar', await anoDe((await criar(2100)).campanha_id) === 2100, 'a criação volta a aceitar até 2100')
process.exit(p.imprimir('Prova 69: ida e volta da migração 85') ? 1 : 0)
