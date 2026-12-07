// Prova 13: ida e volta das migrações novas partindo do estado de produção.
// Produção (lida no Arquivologia em 06/12/2026): 13 migrações e 3 cargas aplicadas, 35 tabelas e 99 funções no
// schema multiplica, membro vazia, sem multiplica.conta. A prova monta esse estado, cria 1 Partido e 1 Frente
// (para haver perfis de organização a mudar e a desfazer), tira a foto do catálogo, aplica as novas, volta as novas
// e compara a foto, objeto por objeto. Depois aplica de novo e compara com a primeira ida.
import { novoBanco, aplicar, arquivos, placar, como, acessoDe, erroDe } from './base.mjs'

const p = placar()
const migs = arquivos('migracoes')
const antigas = migs.filter((f) => f < '202612061600')
const novas = migs.filter((f) => f >= '202612061600' && f < '202612061700') // as 6 da onda A3; as da onda A4 ficam na prova 14
const cargasProd = ['0100_uf_municipio.sql', '0200_referencia.sql', '0300_partido.sql']
const cargasNovas = arquivos('cargas').filter((f) => !cargasProd.includes(f))
p.ok('estado de produção', antigas.length === 13 && novas.length === 6, `13 migrações em produção e ${novas.length} novas (${novas.map((f) => f.slice(8, 12)).join(', ')})`)

const db = await novoBanco()
const q = async (sql, args) => (await db.query(sql, args)).rows
await aplicar(db, 'migracoes', antigas)
await aplicar(db, 'cargas', cargasProd)
const prod = (await q(`select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica' and c.relkind = 'r')::int t,
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica')::int f`))[0]
p.ok('estado de produção', prod.t === 35 && prod.f === 99, `estado local igual ao de produção em número de objetos: ${prod.t} tabelas e ${prod.f} funções`)
const sigla = (await q(`select sigla from multiplica.partido order by sigla limit 1`))[0].sigla
await q(`insert into multiplica.organizacao (tipo, nome, partido_sigla, exibicao, marca_nome, slug) values ('partido', 'Partido Prova', $1, 'marca', 'Partido Prova', 'partido-prova')`, [sigla])
await q(`insert into multiplica.organizacao (tipo, nome, exibicao, marca_nome, responsavel_nome, slug) values ('frente', 'Frente Prova', 'responsavel', 'Frente Prova', 'Helena Prado Siqueira', 'frente-prova')`)

// Foto do catálogo: cada objeto vira uma linha de texto; dados das tabelas pelo md5 das linhas.
async function foto() {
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
  for (const { relname } of await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'multiplica' and c.relkind = 'r' order by 1`)) {
    const r = (await q(`select count(*)::int n, coalesce(md5(string_agg(x::text, '|' order by x::text)), '') h from multiplica.${relname} x`))[0]
    dados.push(`dados ${relname} n=${r.n} md5=${r.h}`)
  }
  return [...linhas.map((r) => r.l), ...dados]
}
const comparar = (a, b) => {
  const sa = new Set(a), sb = new Set(b)
  return { so_a: a.filter((x) => !sb.has(x)), so_b: b.filter((x) => !sa.has(x)) }
}

const antes = await foto()
const authAntes = (await q(`select count(*)::int n from pg_proc f join pg_namespace n on n.oid = f.pronamespace
  where n.nspname = 'multiplica' and (f.prosrc ilike '%auth.uid()%' or f.prosrc ilike '%auth.users%')`))[0].n
p.ok('auth fora das funções', authAntes > 0, `contraprova: em produção, ${authAntes} funções citam auth.uid() ou auth.users`)
const fkAntes = (await q(`select pg_get_constraintdef(oid) d from pg_constraint where conname = 'membro_usuario_fkey'`))[0].d
p.ok('auth fora das funções', /auth\.users/.test(fkAntes), 'contraprova: em produção, membro.usuario aponta para auth.users')

// Ida.
let erros = 0
const passo = async (nome, fn) => { try { await fn(); p.ok('ida e volta', true, nome) } catch (e) { erros++; p.ok('ida e volta', false, `${nome}: ${e.message}`) } }
await passo(`aplicar as ${novas.length} novas e a carga ${cargasNovas.join(', ')}`, async () => { await aplicar(db, 'migracoes', novas); await aplicar(db, 'cargas', cargasNovas) })
const ida1 = await foto()
const authDepois = await q(`select f.proname from pg_proc f join pg_namespace n on n.oid = f.pronamespace
  where n.nspname = 'multiplica' and (f.prosrc ilike '%auth.uid()%' or f.prosrc ilike '%auth.users%')`)
p.ok('auth fora das funções', authDepois.length === 0, `depois da ida, nenhuma função do schema cita auth.uid() nem auth.users (${authDepois.map((r) => r.proname).join(', ') || 'nenhuma'})`)
const fkDepois = (await q(`select pg_get_constraintdef(oid) d from pg_constraint where conname = 'membro_usuario_fkey'`))[0].d
p.ok('auth fora das funções', /multiplica\.conta\(id\)|conta\(id\)/.test(fkDepois), `membro.usuario passa a apontar para conta: ${fkDepois}`)
const perfis = await q(`select pf.nome, pf.tipo, pf.ver_dados_pessoais v, pf.editar e, pf.financeiro f from multiplica.perfil pf where organizacao_id is not null order by 1`)
p.ok('ida e volta', perfis.filter((x) => x.tipo === 'acesso_total').every((x) => x.v && x.e && x.f) && perfis.some((x) => x.nome === 'Organização (só números)'),
  'na ida, o Acesso total da organização ganha dados, edição e financeiro; o perfil fixo vira "Organização (só números)"')
const publico = (await q(`select count(*)::int n from pg_proc f join pg_namespace n on n.oid = f.pronamespace
  where n.nspname = 'multiplica' and exists (select 1 from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a where a.grantee = 0)`))[0].n
p.ok('ida e volta', publico === 0, `depois da ida, nenhuma função do schema executa para PUBLIC (${publico})`)
const d = comparar(antes, ida1)
console.log(`ida: ${d.so_b.length} linhas novas na foto, ${d.so_a.length} mudadas ou retiradas`)

// Volta.
const voltasNovas = [...novas].reverse()
await passo(`voltar as ${novas.length} novas na ordem inversa`, () => aplicar(db, 'voltas', voltasNovas))
const volta = await foto()
const dv = comparar(antes, volta)
p.ok('ida e volta', dv.so_a.length === 0 && dv.so_b.length === 0, `foto depois da volta igual à de produção: ${antes.length} linhas, ${dv.so_a.length} faltando, ${dv.so_b.length} sobrando`)
for (const l of [...dv.so_a.map((x) => '- ' + x), ...dv.so_b.map((x) => '+ ' + x)].slice(0, 20)) console.log('  ' + l)
const tipos = antes.reduce((m, l) => { const k = l.split(' ')[0]; m[k] = (m[k] || 0) + 1; return m }, {})
console.log('foto comparada: ' + Object.entries(tipos).map(([k, v]) => `${k} ${v}`).join('; '))

// Ida de novo.
await passo('aplicar as novas de novo', async () => { await aplicar(db, 'migracoes', novas); await aplicar(db, 'cargas', cargasNovas) })
const ida2 = await foto()
const d2 = comparar(ida1, ida2)
p.ok('ida e volta', d2.so_a.length === 0 && d2.so_b.length === 0, `segunda ida igual à primeira: ${ida1.length} linhas, ${d2.so_a.length + d2.so_b.length} diferenças`)
p.ok('ida e volta', erros === 0, `${erros} erros na ida, na volta e na ida de novo`)

// A migração 14 para com erro claro se membro tiver linha.
const db2 = await novoBanco()
await aplicar(db2, 'migracoes', antigas)
await aplicar(db2, 'cargas', cargasProd)
await db2.query(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000001', 'antigo@example.com')`)
await db2.query(`insert into multiplica.organizacao (tipo, nome, exibicao, marca_nome, responsavel_nome, slug) values ('frente', 'Frente Prova', 'responsavel', 'Frente Prova', 'Helena Prado Siqueira', 'frente-prova')`)
await db2.query(`insert into multiplica.membro (usuario, organizacao_id, perfil_id) select '00000000-0000-4000-8000-000000000001', o.id, pf.id
  from multiplica.organizacao o join multiplica.perfil pf on pf.organizacao_id = o.id and pf.tipo = 'acesso_total'`)
const e14 = await erroDe(aplicar(db2, 'migracoes', [novas[0]]))
p.ok('trava da migração 14', /membro_nao_vazio/.test(e14 || ''), `com 1 linha em membro, a migração 14 para: ${(e14 || 'aplicou').split(' | ')[0].replace(/.*: /, '')}`)
const contaCriada = (await db2.query(`select to_regclass('multiplica.conta') r`)).rows[0].r
p.ok('trava da migração 14', contaCriada === null, 'nada da migração 14 fica aplicado (conta não existe)')

// Contraprova da migração 19 (1605): sem ela, acesso sem pessoa ligada abre pessoa de outra campanha.
const db3 = await novoBanco()
await aplicar(db3, 'migracoes', migs.filter((f) => f < '202612061605'))
await aplicar(db3, 'cargas')
await aplicar(db3, 'exemplo')
const tes = await acessoDe(db3, 'tesouraria.c1@example.com')
const alvo = (await db3.query(`select p.id from multiplica.pessoa p join multiplica.membro m on m.campanha_id = p.campanha_id
  join multiplica.conta u on u.id = m.usuario where u.email = 'coordenacao.c4@example.com' and p.removido_em is null limit 1`)).rows[0].id
const abre = () => como(db3, 'anon', tes.usuario, (tx) => tx.query('select multiplica.pessoa_abrir($1, $2) r', [tes.id, alvo]))
const sem = await erroDe(abre())
p.ok('escopo sem pessoa', sem === null, 'contraprova: sem a migração 19, a tesouraria de c1 abre pessoa de c4')
await aplicar(db3, 'migracoes', ['202612061605_escopo_sem_pessoa.sql'])
const com = await erroDe(abre())
p.ok('escopo sem pessoa', com === 'fora_do_escopo', `com a migração 19: ${com}`)

process.exit(p.imprimir('Prova 13: ida e volta a partir do estado de produção') ? 1 : 0)
