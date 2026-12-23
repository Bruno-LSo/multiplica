// Prova 19: ida e volta das migrações da onda A5 (1800 a 1803) partindo do estado de produção.
// Produção (lida no Arquivologia em 06/12/2026, só select no catálogo): 25 migrações e 4 cargas aplicadas,
// 39 tabelas e 150 funções no schema multiplica, 0 organizações e 1 conta. A prova monta esse estado, confere o md5
// das funções, das colunas e das restrições com o de produção, põe dados já gravados (o exemplo, com contas sem nome
// de exibição e organizações com cada exibição), aplica as novas, volta as novas e compara a foto. Aplica de novo e
// compara com a 1ª ida. Por fim usa as funções novas, confere que a volta para com Partido em nada, volta e compara.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, como, erroDe, pasta } from './base.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const PROD = { tabelas: 39, funcoes: 150, md5_funcoes: '7df58f5ec381661ad7c0beca6fd2a5d4', md5_colunas: '01ab0b7cc8f0bee92349d0d81e81f4c8',
  md5_restricoes: '964b26e5a01fe8d589f997a7d084325f' }
const p = placar()
const migs = arquivos('migracoes')
const antigas = migs.filter((f) => f < '202612061800')
const novas = migs.filter((f) => f >= '202612061800' && f < '202612070000') // as 4 da onda A5; a da H0 fica na prova 21
const cargas = arquivos('cargas')
p.ok('estado de produção', antigas.length === 25 && cargas.length === 4 && novas.length === 4,
  `${antigas.length} migrações e ${cargas.length} cargas em produção; ${novas.length} novas (${novas.map((f) => f.slice(8, 12)).join(', ')})`)

const db = await novoBanco()
const q = async (sql, args) => (await db.query(sql, args)).rows
await aplicar(db, 'migracoes', antigas)
await aplicar(db, 'cargas', cargas)
const local = (await q(`select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica' and c.relkind = 'r')::int tabelas,
 (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica')::int funcoes,
 (select md5(string_agg(f.proname || '=' || md5(f.prosrc), '|' order by f.proname, md5(f.prosrc)))
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica') md5_funcoes,
 (select md5(string_agg(c.relname || '.' || a.attname || ' ' || t.typname || ' ' || a.atttypmod || ' ' || a.attnotnull, '|' order by c.relname, a.attname))
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace join pg_type t on t.oid = a.atttypid
   where n.nspname = 'multiplica' and a.attnum > 0 and not a.attisdropped and c.relkind = 'r') md5_colunas,
 (select md5(string_agg(cl.relname || '.' || c.conname || '=' || pg_get_constraintdef(c.oid), '|' order by cl.relname, c.conname))
    from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace where n.nspname = 'multiplica' and c.contype <> 'n') md5_restricoes`))[0]
p.ok('estado de produção', local.tabelas === PROD.tabelas && local.funcoes === PROD.funcoes, `${local.tabelas} tabelas e ${local.funcoes} funções, como em produção`)
p.ok('estado de produção', local.md5_funcoes === PROD.md5_funcoes, `md5 do nome e do código-fonte das funções igual ao de produção (${local.md5_funcoes})`)
p.ok('estado de produção', local.md5_colunas === PROD.md5_colunas, `md5 das colunas igual ao de produção (${local.md5_colunas})`)
// O PGlite (Postgres mais novo que o 17.11 do Supabase) grava NOT NULL também em pg_constraint (contype n): fica fora.
p.ok('estado de produção', local.md5_restricoes === PROD.md5_restricoes, `md5 das 239 restrições (sem as de NOT NULL) igual ao de produção (${local.md5_restricoes})`)
// Dados já gravados: o exemplo (o bloco da onda A5 não roda sem a coluna nova) e 1 Frente com nada.
await db.exec(readFileSync(join(pasta('exemplo'), '0100_exemplo.sql'), 'utf8'))
await q(`insert into multiplica.organizacao (tipo, nome, exibicao, slug) values ('frente', 'Frente Gravada Exemplo', 'nada', 'frente-gravada-exemplo')`)
const gravado = (await q(`select (select count(*) from multiplica.conta)::int contas,
  (select string_agg(distinct tipo || ':' || exibicao, ',' order by tipo || ':' || exibicao) from multiplica.organizacao) org`))[0]
p.ok('dados já gravados', gravado.contas > 0 && gravado.org === 'frente:nada,frente:responsavel,partido:marca', `contas sem nome de exibição (${gravado.contas}) e organizações com cada exibição (${gravado.org})`)

async function foto(comDados = true) {
  const linhas = await q(`
    select 'tabela ' || c.relname || ' ' || c.relkind::text || ' rls=' || c.relrowsecurity || ' acl=' || coalesce(c.relacl::text, '') l
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica'
    union all
    select 'coluna ' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || ' nn=' || a.attnotnull
           || ' def=' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') || ' acl=' || coalesce(a.attacl::text, '')
      from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
      left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where n.nspname = 'multiplica' and a.attnum > 0 and not a.attisdropped and c.relkind in ('r', 'v', 'c')
    union all
    select 'restricao ' || r.conrelid::regclass || ' ' || r.conname || ' ' || pg_get_constraintdef(r.oid)
      from pg_constraint r join pg_namespace n on n.oid = r.connamespace where n.nspname = 'multiplica'
    union all
    select 'indice ' || pg_get_indexdef(i.indexrelid)
      from pg_index i join pg_class c on c.oid = i.indexrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica'
    union all
    select 'funcao ' || f.proname || '(' || pg_get_function_identity_arguments(f.oid) || ') md5=' || md5(pg_get_functiondef(f.oid))
           || ' definer=' || f.prosecdef || ' vol=' || f.provolatile::text || ' acl=' || coalesce(f.proacl::text, '')
      from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica' and f.prokind = 'f'
    union all
    select 'gatilho ' || pg_get_triggerdef(t.oid)
      from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'multiplica' and not t.tgisinternal
    union all
    select 'politica ' || pl.polname || ' ' || pl.polrelid::regclass from pg_policy pl
      join pg_class c on c.oid = pl.polrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica'
    union all
    select 'tipo ' || t.typname || ' ' || t.typtype::text from pg_type t join pg_namespace n on n.oid = t.typnamespace
     where n.nspname = 'multiplica' and t.typtype in ('c', 'e', 'd') and (t.typtype <> 'c' or exists (
       select 1 from pg_class c where c.oid = t.typrelid and c.relkind = 'c'))
    union all
    select 'schema acl=' || coalesce(nspacl::text, '') from pg_namespace where nspname = 'multiplica'
    order by 1`)
  const dados = []
  if (comDados) {
    for (const { relname } of await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'multiplica' and c.relkind = 'r' order by 1`)) {
      const r = (await q(`select count(*)::int n, coalesce(md5(string_agg(x::text, '|' order by x::text)), '') h from multiplica.${relname} x`))[0]
      dados.push(`dados ${relname} n=${r.n} md5=${r.h}`)
    }
  }
  return [...linhas.map((r) => r.l), ...dados]
}
const comparar = (a, b) => {
  const sa = new Set(a), sb = new Set(b)
  return { so_a: a.filter((x) => !sb.has(x)), so_b: b.filter((x) => !sa.has(x)) }
}
const mostrar = (d) => { for (const l of [...d.so_a.map((x) => '- ' + x), ...d.so_b.map((x) => '+ ' + x)].slice(0, 20)) console.log('  ' + l) }

let erros = 0
const passo = async (nome, fn) => { try { await fn(); p.ok('ida e volta', true, nome) } catch (e) { erros++; p.ok('ida e volta', false, `${nome}: ${e.message}`) } }
const voltasNovas = [...novas].reverse()
const busca = async () => (await q(`select md5(string_agg(id::text || nome_busca, '|' order by id)) h from multiplica.pessoa`))[0].h
// A sessão de teste (gravada por base.mjs a cada conta que chama) não é dado do banco em prova: sai da foto.
const semSessao = (f) => f.filter((x) => !x.startsWith('dados sessao '))
const antes = semSessao(await foto())
const buscaAntes = await busca()

// Ida.
await passo(`aplicar as ${novas.length} novas`, () => aplicar(db, 'migracoes', novas))
const ida1 = semSessao(await foto())
const d1 = comparar(antes, ida1)
console.log(`ida: ${d1.so_b.length} linhas novas na foto, ${d1.so_a.length} mudadas ou retiradas`)
const publico = (await q(`select count(*)::int n from pg_proc f join pg_namespace n on n.oid = f.pronamespace
  where n.nspname = 'multiplica' and exists (select 1 from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a where a.grantee = 0)`))[0].n
p.ok('ida e volta', publico === 0, `depois da ida, nenhuma função do schema executa para PUBLIC (${publico})`)
const dadosIda = d1.so_a.filter((x) => x.startsWith('dados '))
p.ok('ida e volta', dadosIda.every((x) => /^dados (pessoa|conta) /.test(x)),
  `a ida só muda o texto das linhas das tabelas que ganham coluna (${dadosIda.map((x) => x.split(' ')[1]).join(', ')})`)
const nLinhas = (f) => f.filter((x) => x.startsWith('dados ')).map((x) => x.replace(/ md5=.*/, '')).join('|')
p.ok('ida e volta', nLinhas(antes) === nLinhas(ida1), 'nenhuma linha some nem entra na ida')
p.ok('ida e volta', (await busca()) === buscaAntes, 'nome_busca não muda na ida')
const dep = (await q(`select (select count(*) from multiplica.conta where nome_exibicao is not null)::int c,
  (select count(*) from multiplica.pessoa where nome_exibicao is not null)::int p,
  (select string_agg(exibicao, ',' order by slug) from multiplica.organizacao) e`))[0]
p.ok('ida e volta', dep.c === 0 && dep.p === 0 && dep.e === 'responsavel,nada,marca', `contas e pessoas sem nome de exibição; exibição das organizações gravadas igual (${dep.e})`)
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const minha = await como(db, 'anon', coord.usuario, async (tx) => (await tx.query('select multiplica.conta_minha() r')).rows[0].r)
p.ok('ida e volta', minha.nome === minha.nome_completo && minha.nome_exibicao === null, 'conta gravada antes: aparece com o nome completo')

// Volta.
await passo(`voltar as ${novas.length} novas na ordem inversa`, () => aplicar(db, 'voltas', voltasNovas))
const volta = semSessao(await foto())
const dv = comparar(antes, volta)
p.ok('ida e volta', dv.so_a.length === 0 && dv.so_b.length === 0, `foto depois da volta igual à de produção com dados: ${antes.length} linhas, ${dv.so_a.length} faltando, ${dv.so_b.length} sobrando`)
mostrar(dv)
const tipos = antes.reduce((m, l) => { const k = l.split(' ')[0]; m[k] = (m[k] || 0) + 1; return m }, {})
console.log('foto comparada: ' + Object.entries(tipos).map(([k, v]) => `${k} ${v}`).join('; '))

// Ida de novo.
await passo('aplicar as novas de novo', () => aplicar(db, 'migracoes', novas))
const ida2 = semSessao(await foto())
const d2 = comparar(ida1, ida2)
p.ok('ida e volta', d2.so_a.length === 0 && d2.so_b.length === 0, `segunda ida igual à primeira: ${ida1.length} linhas, ${d2.so_a.length + d2.so_b.length} diferenças`)
mostrar(d2)

// Uso entre a ida e a volta.
const partA = await acessoDe(db, 'partido-admin@example.com')
const c1 = (await q(`select id, numero from multiplica.campanha where slug = 'ana-ribeiro-exemplo'`))[0]
await passo('usar as funções novas (nome da conta, nome da pessoa, busca, Partido com nada, ajuste da candidatura)', async () => {
  await como(db, 'anon', coord.usuario, (tx) => tx.query(`select multiplica.conta_nome_mudar('Coordenação Ana') r`))
  const pes = (await q(`select id from multiplica.pessoa where campanha_id = $1 and papel = 'apoiador' and removido_em is null order by seq limit 1`, [c1.id]))[0].id
  await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[pes], 'nome_exibicao', { nome_exibicao: 'Apelido Volta' }])
  const b = await chamar(db, coord, 'select multiplica.pessoas_listar($1, $2, 1) r', [{ texto: 'apelido volta' }])
  if (b.total !== 1) throw new Error('busca pelo nome de exibição: ' + b.total)
  await chamar(db, partA, 'select multiplica.organizacao_ajustar($1, $2) r', [{ exibicao: 'nada' }])
  await chamar(db, partA, 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [c1.id, { numero: '9799' }])
  await chamar(db, partA, 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [c1.id, { numero: c1.numero }])
})
const usadas = (await q(`select (select count(*) from multiplica.conta where nome_exibicao is not null)::int c,
  (select count(*) from multiplica.pessoa where nome_exibicao is not null)::int p,
  (select count(*) from multiplica.organizacao where tipo = 'partido' and exibicao = 'nada')::int o`))[0]
p.ok('ida e volta', usadas.c === 1 && usadas.p === 1 && usadas.o === 1, `colunas e escolhas novas com dado antes da volta: ${JSON.stringify(usadas)}`)
// A volta da 1801 para com Partido em nada, sem mudar nada (a 1803 e a 1802 já voltaram).
const parcial = voltasNovas.slice(0, 2)
await passo('voltar a 1803 e a 1802', () => aplicar(db, 'voltas', parcial))
const parou = await erroDe(aplicar(db, 'voltas', [voltasNovas[2]]))
p.ok('ida e volta', /partido_com_nada/.test(parou || ''), `a volta da 1801 para com Partido em nada (${(parou || 'sem erro').slice(0, 80)})`)
p.ok('ida e volta', (await q(`select count(*)::int n from pg_constraint where conname = 'organizacao_regra_partido_frente_exibicao'`))[0].n === 1
  && (await q(`select exibicao from multiplica.organizacao where slug = 'partido-exemplo-a'`))[0].exibicao === 'nada', 'a volta parada não mudou a restrição nem a escolha')
await q(`update multiplica.organizacao set exibicao = 'marca' where slug = 'partido-exemplo-a'`)
await passo('voltar a 1801 e a 1800 depois de o Partido voltar para a marca', () => aplicar(db, 'voltas', voltasNovas.slice(2)))
const dc = comparar(await foto(false), antes.filter((x) => !x.startsWith('dados ')))
p.ok('ida e volta', dc.so_a.length === 0 && dc.so_b.length === 0, `catálogo depois da volta com uso igual ao de produção (${dc.so_a.length + dc.so_b.length} diferenças)`)
mostrar(dc)
const dd = comparar(semSessao(await foto()).filter((x) => x.startsWith('dados ') && !x.startsWith('dados auditoria ')), antes.filter((x) => x.startsWith('dados ') && !x.startsWith('dados auditoria ')))
p.ok('ida e volta', dd.so_a.length === 0 && dd.so_b.length === 0, `dados depois da volta com uso iguais aos de antes, fora o histórico (${dd.so_a.length + dd.so_b.length} diferenças)`)
mostrar(dd)
p.ok('ida e volta', (await busca()) === buscaAntes, 'nome_busca volta a ter só o nome completo')
await passo('aplicar as novas pela terceira vez', () => aplicar(db, 'migracoes', novas))
const ida3 = comparar(await foto(false), ida1.filter((x) => !x.startsWith('dados ')))
p.ok('ida e volta', ida3.so_a.length === 0 && ida3.so_b.length === 0, `terceira ida com o catálogo igual à primeira (${ida3.so_a.length + ida3.so_b.length} diferenças)`)
p.ok('ida e volta', erros === 0, `${erros} erros na ida, na volta, no uso e nas idas seguintes`)

process.exit(p.imprimir('Prova 19: ida e volta da onda A5 a partir de produção') ? 1 : 0)
