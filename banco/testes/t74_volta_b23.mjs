// Prova 74 (onda B23): as migrações 89 e 90 vão e voltam sozinhas, com cadastro gravado, e a 2ª ida é igual à 1ª. O banco começa com 88 migrações.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar } from './base.mjs'

const p = placar(), CORTE = '202701090900'
const novas = arquivos('migracoes').filter((f) => f >= CORTE && f < '202701100000')
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
const q = async (sql, a) => (await db.query(sql, a)).rows
const foto = async () => new Map((await q(`
  select 'funcao ' || f.oid::regprocedure::text k, f.provolatile::text || f.prosecdef || coalesce(f.proconfig::text, '') || coalesce(f.proacl::text, '') regra, md5(replace(pg_get_functiondef(f.oid), chr(13), '')) texto
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'coluna ' || table_name || '.' || column_name, data_type || is_nullable || coalesce(column_default, ''), '' from information_schema.columns where table_schema = 'multiplica'
  union all select 'tabela ' || c.relname, c.relrowsecurity::text || coalesce(c.relacl::text, ''), '' from pg_class c where c.relnamespace = 'multiplica'::regnamespace and c.relkind = 'r'
  union all select 'regra ' || conrelid::regclass || ' ' || conname, pg_get_constraintdef(oid), '' from pg_constraint where connamespace = 'multiplica'::regnamespace
  union all select 'indice ' || indexname, indexdef, '' from pg_indexes where schemaname = 'multiplica'`)).map((x) => [x.k, x]))
const mudou = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k)))
const cadastro = async () => JSON.stringify(await q(`select ${['campanha', 'pessoa', 'perfil', 'conta', 'membro', 'link', 'sessao', 'auditoria'].map((t) => `(select md5(string_agg(x::text, '|' order by x::text)) from multiplica.${t} x) ${t}`).join(', ')}`))
const nomes = (l, tipo) => l.map((k) => k.match(new RegExp(`^${tipo} (?:multiplica\\.)?"?(\\w+)`))?.[1]).filter(Boolean).sort().join()

p.ok('estrutura', novas.length === 2 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações, cada uma com a volta`)
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
await chamar(db, coord, 'select multiplica.inicio($1) r')
await q(`insert into multiplica.senha_codigo (conta_id, codigo_hash, tentativas) values ($1, extensions.crypt('123456', extensions.gen_salt('bf', 4)), 2)`, [coord.usuario])
const codigos = async () => JSON.stringify(await q('select conta_id, codigo_hash, tentativas, criado_em, usado_em from multiplica.senha_codigo'))
const inicio = await foto(), cad = await cadastro(), cods = await codigos()
await aplicar(db, 'migracoes', novas)
const ida = await foto(), d = mudou(inicio, ida), entram = d.filter((k) => !inicio.has(k)), saem = d.filter((k) => !ida.has(k)), mudam = d.filter((k) => inicio.has(k) && ida.has(k))
p.ok('o que muda', saem.length === 0 && nomes(entram, 'funcao') === 'acesso_abrir,acesso_conferir' && nomes(entram, 'tabela') === 'acesso_bilhete', `só entra: ${nomes(entram, 'funcao')}; ${nomes(entram, 'tabela')}`)
p.ok('o que muda', nomes(mudam, 'funcao') === 'meus_acessos,senha_codigo_pedir,senha_codigo_usar' && mudam.length === 3 && mudam.every((k) => inicio.get(k).regra === ida.get(k).regra), `mudam de texto, com a mesma permissão: ${mudam}`)
p.ok('cadastro intacto', await cadastro() === cad && await codigos() === cods, 'candidaturas, pessoas, perfis, contas, acessos, links, sessões, auditoria e códigos abertos')
await chamar(db, coord, 'select multiplica.acesso_abrir($1) r')
await aplicar(db, 'voltas', [...novas].reverse())
p.ok('a volta devolve o anterior', mudou(inicio, await foto()).length === 0 && await cadastro() === cad && await codigos() === cods, `com 1 bilhete gravado: ${mudou(inicio, await foto())}`)
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('2ª ida igual à 1ª', mudou(ida, await foto()).length === 0, 'dentro de uma transação')
p.ok('2ª ida igual à 1ª', (await chamar(db, coord, 'select multiplica.acesso_abrir($1) r')).bilhete.length === 64, 'e entrega bilhete')
process.exit(p.imprimir('Prova 74: ida e volta das migrações 89 e 90') ? 1 : 0)
