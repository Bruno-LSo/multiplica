// Prova 72 (onda B22): as migrações 86 a 88 vão e voltam sozinhas, com cadastro gravado, e a 2ª ida é igual à 1ª. O banco começa com
// 85 migrações. Confere o que entra, o que muda e as permissões; o cadastro intacto; e a volta depois de usar.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, como } from './base.mjs'

const p = placar(), CORTE = '202701080900'
const novas = arquivos('migracoes').filter((f) => f >= CORTE && f < '202701090000')
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
const q = async (sql, a) => (await db.query(sql, a)).rows
const foto = async () => new Map((await q(`
  select 'funcao ' || f.oid::regprocedure::text k, f.provolatile::text || f.prosecdef || coalesce(f.proconfig::text, '') || coalesce(f.proacl::text, '') regra, md5(replace(pg_get_functiondef(f.oid), chr(13), '')) texto
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'coluna ' || table_name || '.' || column_name, data_type || is_nullable || coalesce(column_default, ''), '' from information_schema.columns where table_schema = 'multiplica'
  union all select 'tabela ' || c.relname, c.relrowsecurity::text || coalesce(c.relacl::text, ''), '' from pg_class c where c.relnamespace = 'multiplica'::regnamespace and c.relkind = 'r'
  union all select 'regra ' || conrelid::regclass || ' ' || conname, pg_get_constraintdef(oid), '' from pg_constraint where connamespace = 'multiplica'::regnamespace
  union all select 'gatilho ' || tgrelid::regclass || ' ' || tgname, pg_get_triggerdef(oid), '' from pg_trigger where not tgisinternal and tgrelid::regclass::text like 'multiplica.%'
  union all select 'indice ' || indexname, indexdef, '' from pg_indexes where schemaname = 'multiplica'`)).map((x) => [x.k, x]))
const mudou = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k)))
const cadastro = async () => JSON.stringify(await q(`select ${['campanha', 'pessoa', 'perfil', 'conta', 'membro', 'cenario', 'aliado', 'link'].map((t) => `(select md5(string_agg(x::text, '|' order by x::text)) from multiplica.${t} x) ${t}`).join(', ')}, (select count(*) from multiplica.auditoria) a`))
const nomes = (l, tipo) => l.map((k) => k.match(new RegExp(`^${tipo} (?:multiplica\\.)?"?(\\w+)`))?.[1]).filter(Boolean).sort().join()

p.ok('estrutura', novas.length === 3 && novas.every((f) => arquivos('voltas').includes(f)), `${novas.length} migrações, cada uma com a volta`)
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
await q(`update multiplica.sessao set origem_hash = md5('a') || md5('b')`)
const inicio = await foto(), cad = await cadastro()
await aplicar(db, 'migracoes', novas)
const ida = await foto(), d = mudou(inicio, ida), entram = d.filter((k) => !inicio.has(k)), saem = d.filter((k) => !ida.has(k)), mudam = d.filter((k) => inicio.has(k) && ida.has(k))
p.ok('o que muda', nomes(entram, 'funcao') === 'cadeiras_distribuir,cenario_quociente,email_enviar,email_mascarado,origem_entrou,plataforma_emails,regra_eleitoral_de' && nomes(saem, 'funcao') === 'email_enviar,plataforma_emails,quociente_distribuir', `funções: entram ${nomes(entram, 'funcao')}; saem ${nomes(saem, 'funcao')}`)
p.ok('o que muda', mudam.map((k) => k.match(/^funcao (?:multiplica\.)?(\w+)\(/)?.[1]).sort().join() === 'cenario_conta,senha_codigo_pedir' && mudam.every((k) => inicio.get(k).regra === ida.get(k).regra), `mudam de texto, com a mesma permissão: ${mudam}`)
p.ok('o que muda', saem.every((k) => k.startsWith('funcao')) && nomes(entram, 'tabela') === 'conta_origem,regra_eleitoral', 'nenhuma tabela, coluna, regra, gatilho ou índice sai; entram 2 tabelas')
p.ok('o que muda', (await q(`select count(*)::int n from multiplica.conta_origem`))[0].n === (await q(`select count(distinct (conta_id, origem_hash))::int n from multiplica.sessao where origem_hash is not null`))[0].n, 'as sessões abertas já valem como origem conhecida')
p.ok('cadastro intacto', await cadastro() === cad, 'candidaturas, pessoas, perfis, contas, acessos, cenários, aliados, links e auditoria')
await aplicar(db, 'voltas', [...novas].reverse())
p.ok('a volta devolve o anterior', mudou(inicio, await foto()).length === 0 && await cadastro() === cad, `sem uso: ${mudou(inicio, await foto())}`)
await db.exec('begin'); await aplicar(db, 'migracoes', novas); await db.exec('commit')
p.ok('2ª ida igual à 1ª', mudou(ida, await foto()).length === 0, 'dentro de uma transação')

const par = { vagas: 3, nossa: 2, listas: [{ nome: 'A', votos: 900, candidatos: [300, 100] }, { nome: 'B', votos: 850, candidatos: [250, 100] }, { nome: 'C', votos: 700, candidatos: [90, 80] }] }
const { id } = await chamar(db, coord, 'select multiplica.cenario_gravar($1, $2) r', [{ tipo: 'quociente', nome: 'Com candidatos', parametros: par }])
await como(db, 'anon', null, (tx) => tx.query(`select multiplica.senha_codigo_pedir('coordenacao.c1@example.com')`))
const envios = async () => JSON.stringify(await q('select id, envio, tipo, para_hash, situacao from multiplica.email_envio order by id')), antes = await envios()
await aplicar(db, 'voltas', [...novas].reverse())
const c = (await chamar(db, coord, 'select multiplica.cenario_listar($1) r')).find((x) => x.id === id), r = await chamar(db, coord, 'select multiplica.cenario_calcular($1, $2) r', [{ cenario: id }])
p.ok('volta depois de usar', JSON.stringify(c.parametros.listas[2].candidatos) === '[90,80]' && r.nossa_cadeiras >= 0 && !('por_cadeira' in r), 'o cenário com candidatos fica, e a conta antiga abre')
p.ok('volta depois de usar', await envios() === antes && antes !== '[]', 'o registro de e-mails fica')
await aplicar(db, 'migracoes', novas)
p.ok('volta depois de usar', (await chamar(db, coord, 'select multiplica.cenario_calcular($1, $2) r', [{ cenario: id }])).por_cadeira.length === 3, 'aplicada de novo, a conta nova lê o mesmo cenário')
process.exit(p.imprimir('Prova 72: ida e volta das migrações 86 a 88') ? 1 : 0)
