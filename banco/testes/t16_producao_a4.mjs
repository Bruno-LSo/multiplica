// Prova 16: ida e volta das migrações da onda D (1700 a 1705) partindo do estado de produção.
// Produção (lida no Arquivologia em 06/12/2026, só select no catálogo): 19 migrações e 4 cargas aplicadas,
// 39 tabelas e 128 funções no schema multiplica, nenhuma função da onda D. A prova monta esse estado, confere
// o md5 das funções e das colunas com o de produção, põe dados (o exemplo), tira a foto do catálogo e dos dados,
// aplica as novas, volta as novas e compara a foto. Aplica de novo e compara com a primeira ida. Por fim usa as
// funções novas (gravando nas colunas novas), volta e confere que a volta roda sem erro e o catálogo fica igual.
import { novoBanco, aplicar, arquivos, placar, como, acessoDe, chamar, pasta } from './base.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const PROD = { tabelas: 39, funcoes: 128, md5_funcoes: '02cf4580f6198343c059712dc2361eeb', md5_colunas: 'fa333bf39e771f6086fa7198cb4fa4d9' }
const p = placar()
const migs = arquivos('migracoes')
const antigas = migs.filter((f) => f < '202612061700')
const novas = migs.filter((f) => f >= '202612061700' && f < '202612061800') // as 6 da onda A4; as da onda A5 ficam na prova 17
const cargas = arquivos('cargas')
p.ok('estado de produção', antigas.length === 19 && cargas.length === 4 && novas.length === 6,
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
   where n.nspname = 'multiplica' and a.attnum > 0 and not a.attisdropped and c.relkind = 'r') md5_colunas`))[0]
// O texto de pg_get_functiondef e o de format_type mudam com o search_path da sessão (ltree aparece com ou sem
// "extensions."); por isso a comparação com produção usa o nome com o código-fonte (prosrc) e o nome do tipo.
p.ok('estado de produção', local.tabelas === PROD.tabelas && local.funcoes === PROD.funcoes,
  `estado local igual ao de produção em número de objetos: ${local.tabelas} tabelas e ${local.funcoes} funções`)
p.ok('estado de produção', local.md5_funcoes === PROD.md5_funcoes, `md5 do nome e do código-fonte das ${local.funcoes} funções igual ao de produção (${local.md5_funcoes})`)
p.ok('estado de produção', local.md5_colunas === PROD.md5_colunas, `md5 das colunas (nome, tipo, tamanho e not null) igual ao de produção (${local.md5_colunas})`)
// Dados: o exemplo usa só colunas que existem até a 1605 (campanhas, pessoas, links, gastos, metas, aliados, cenários).
await db.exec(readFileSync(join(pasta('exemplo'), '0100_exemplo.sql'), 'utf8'))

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
const antes = await foto()

// Ida.
await passo(`aplicar as ${novas.length} novas`, () => aplicar(db, 'migracoes', novas))
const ida1 = await foto()
const d1 = comparar(antes, ida1)
console.log(`ida: ${d1.so_b.length} linhas novas na foto, ${d1.so_a.length} mudadas ou retiradas`)
const publico = (await q(`select count(*)::int n from pg_proc f join pg_namespace n on n.oid = f.pronamespace
  where n.nspname = 'multiplica' and exists (select 1 from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a where a.grantee = 0)`))[0].n
p.ok('ida e volta', publico === 0, `depois da ida, nenhuma função do schema executa para PUBLIC (${publico})`)
const dadosIda = d1.so_a.filter((x) => x.startsWith('dados '))
p.ok('ida e volta', dadosIda.every((x) => /^dados (meta|campanha|aliado|cenario) /.test(x)),
  `a ida só muda dados das tabelas que ganham coluna (${dadosIda.map((x) => x.split(' ')[1]).join(', ')}); nenhuma linha some`)
const n = (await q(`select (select count(*) from multiplica.meta)::int m, (select count(*) from multiplica.aliado)::int a, (select count(*) from multiplica.cenario)::int c`))[0]
const nDe = (t) => Number(antes.find((x) => x.startsWith(`dados ${t} `)).match(/n=(\d+)/)[1])
const nAntes = [nDe('meta'), nDe('aliado'), nDe('cenario')]
p.ok('ida e volta', [n.m, n.a, n.c].join() === nAntes.join(), `metas, aliados e cenários seguem os mesmos depois da ida (${n.m}, ${n.a}, ${n.c})`)

// Volta.
await passo(`voltar as ${novas.length} novas na ordem inversa`, () => aplicar(db, 'voltas', voltasNovas))
const volta = await foto()
const dv = comparar(antes, volta)
p.ok('ida e volta', dv.so_a.length === 0 && dv.so_b.length === 0, `foto depois da volta igual à de produção com dados: ${antes.length} linhas, ${dv.so_a.length} faltando, ${dv.so_b.length} sobrando`)
mostrar(dv)
const tipos = antes.reduce((m, l) => { const k = l.split(' ')[0]; m[k] = (m[k] || 0) + 1; return m }, {})
console.log('foto comparada: ' + Object.entries(tipos).map(([k, v]) => `${k} ${v}`).join('; '))

// Ida de novo.
await passo('aplicar as novas de novo', () => aplicar(db, 'migracoes', novas))
const ida2 = await foto()
// meta.criado_em nasce com a hora de cada ida (default now()): a linha "dados meta" sai desta comparação e
// as metas são comparadas sem essa coluna.
const semMeta = (f) => f.filter((x) => !x.startsWith('dados meta '))
const d2 = comparar(semMeta(ida1), semMeta(ida2))
p.ok('ida e volta', d2.so_a.length === 0 && d2.so_b.length === 0, `segunda ida igual à primeira: ${ida1.length - 1} linhas, ${d2.so_a.length + d2.so_b.length} diferenças`)
const metaIda2 = (await q(`select count(*)::int n, md5(string_agg(x::text, '|' order by x::text)) h, count(*) filter (where criado_em is null)::int nulos
  from (select m.id, m.campanha_id, m.alvo_tipo, m.alvo_id, m.pessoas, m.ate, m.criado_em from multiplica.meta m) y,
  lateral (select y.id, y.campanha_id, y.alvo_tipo, y.alvo_id, y.pessoas, y.ate) x`))[0]
const metaProd = antes.find((x) => x.startsWith('dados meta '))
p.ok('ida e volta', metaProd === `dados meta n=${metaIda2.n} md5=${metaIda2.h}` && metaIda2.nulos === 0,
  `metas da segunda ida iguais às de produção nas 6 colunas antigas (${metaProd.slice(11)}); criado_em preenchido em todas`)
mostrar(d2)

// Uso entre a ida e a volta: as funções gravam nas colunas novas; a volta roda e o catálogo volta ao de produção.
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
await passo('usar as funções novas (meta, ajustes, aliado, cenário, gasto, link)', async () => {
  const pessoa = (await q(`select id from multiplica.pessoa where campanha_id = (select campanha_id from multiplica.membro where id = $1)
    and papel = 'apoiador' order by seq limit 1`, [coord.id]))[0].id
  const m = await chamar(db, coord, 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'pessoa', alvo_id: pessoa, pessoas: 12 }])
  await chamar(db, coord, 'select multiplica.meta_tirar($1, $2) r', [m.meta])
  await chamar(db, coord, 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'campanha', pessoas: 3000, ate: '2026-10-04' }])
  await chamar(db, coord, 'select multiplica.campanha_ajustar($1, $2) r', [{ convite_texto: 'Venha com a gente.' }])
  const a = await chamar(db, coord, 'select multiplica.aliado_gravar($1, $2) r', [{ nome: 'Aliado Volta', municipio: '3550308', forca: 'forte', relacao: 'sem_partido', base: 10 }])
  await chamar(db, coord, 'select multiplica.aliado_tirar($1, $2) r', [a.id])
  const c = await chamar(db, coord, 'select multiplica.cenario_gravar($1, $2) r', [{ nome: 'Cenário Volta', tipo: 'meta', parametros: { votos: 100 } }])
  await chamar(db, coord, 'select multiplica.cenario_gravar($1, $2) r', [{ id: c.id, nome: 'Cenário Volta 2', tipo: 'meta', parametros: { votos: 200 } }])
  await chamar(db, coord, 'select multiplica.cenario_tirar($1, $2) r', [c.id])
})
const usadas = (await q(`select (select count(*) from multiplica.meta where criado_por is not null or removido_em is not null)::int m,
  (select count(*) from multiplica.campanha where convite_texto is not null or meta_ate is not null)::int c,
  (select count(*) from multiplica.aliado where removido_em is not null)::int a, (select count(*) from multiplica.cenario where removido_em is not null)::int e`))[0]
p.ok('ida e volta', usadas.m >= 1 && usadas.c >= 1 && usadas.a >= 1 && usadas.e >= 1, `colunas novas com dado antes da volta: ${JSON.stringify(usadas)}`)
await passo('voltar as novas depois do uso', () => aplicar(db, 'voltas', voltasNovas))
const dc = comparar(await foto(false), antes.filter((x) => !x.startsWith('dados ')))
p.ok('ida e volta', dc.so_a.length === 0 && dc.so_b.length === 0, `catálogo depois da volta com uso igual ao de produção (${dc.so_a.length + dc.so_b.length} diferenças)`)
mostrar(dc)
const restos = (await q(`select (select count(*) from multiplica.aliado)::int a, (select count(*) from multiplica.cenario)::int c, (select count(*) from multiplica.meta)::int m`))[0]
p.ok('ida e volta', restos.a === n.a && restos.c === n.c && restos.m === n.m,
  `a volta apaga só as linhas tiradas ou novas da onda D: aliados ${restos.a}, cenários ${restos.c}, metas ${restos.m} (antes ${n.a}, ${n.c}, ${n.m})`)
await passo('aplicar as novas pela terceira vez', () => aplicar(db, 'migracoes', novas))
const ida3 = comparar(await foto(false), ida1.filter((x) => !x.startsWith('dados ')))
p.ok('ida e volta', ida3.so_a.length === 0 && ida3.so_b.length === 0, `terceira ida com o catálogo igual à primeira (${ida3.so_a.length + ida3.so_b.length} diferenças)`)
p.ok('ida e volta', erros === 0, `${erros} erros na ida, na volta, no uso e nas idas seguintes`)

process.exit(p.imprimir('Prova 16: ida e volta da onda D a partir de produção') ? 1 : 0)
