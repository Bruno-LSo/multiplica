// Prova 60 (onda B13): migração 78. 1. O nome de perfil não se repete no mesmo lugar, sem contar maiúscula, acento e espaço a
// mais, ao criar e ao mudar, na candidatura e na organização. 2. A rede social grava sem nenhum @. 3. A migração vai e volta
// sozinha, com cadastro gravado, e a 2ª ida é igual à 1ª. Com 2 perfis de mesmo nome já gravados, ela para e nada muda.
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, erroDe } from './base.mjs'

const p = placar(), CORTE = '202701030900'
const novas = arquivos('migracoes').filter((f) => f.startsWith(CORTE))
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const foto = async () => new Set((await q(`
  select 'funcao ' || f.oid::regprocedure::text || ' ' || f.provolatile::text || ' ' || f.prosecdef || ' ' || coalesce(f.proconfig::text, '') || ' anon=' || has_function_privilege('anon', f.oid, 'execute')
         || ' publico=' || has_function_privilege('public', f.oid, 'execute') || ' ' || md5(replace(pg_get_functiondef(f.oid), chr(13), '')) l
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica'
  union all select 'indice ' || indexdef from pg_indexes where schemaname = 'multiplica'
  union all select 'regra ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'multiplica'::regnamespace`)).map((x) => x.l))
const dif = (a, b) => [...[...a].filter((x) => !b.has(x)).map((x) => '-' + x), ...[...b].filter((x) => !a.has(x)).map((x) => '+' + x)]
const perfis = () => um(`select md5(string_agg(x::text, '|' order by x.id)) from multiplica.perfil x`)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), partido = await acessoDe(db, 'partido-admin@example.com')
const LUGARES = [['candidatura', coord, ['inicio', 'pessoas']], ['organização', partido, ['candidaturas']]]
const novo = (a, nome, destinos) => fn(a, 'perfil_criar($1, $2)', [{ nome, destinos }])

/* ---------- 1. antes: a igualdade é letra por letra ---------- */
p.ok('estrutura', novas.length === 1 && arquivos('voltas').includes(novas[0]), `${novas.length} migração, com a volta`)
const [a1, a2] = [await novo(coord, 'Tesouraria Prova', ['inicio']), await novo(coord, 'tesouraria prova', ['inicio'])]
p.ok('antes', !!a1 && !!a2, 'com 77 migrações, a caixa diferente passa')
const inicio = await foto(), cad = await perfis()
await db.exec('begin')
const parou = await aplicar(db, 'migracoes', novas).then(() => '', (e) => String(e.message || e))
await db.exec('rollback')
p.ok('nome repetido já gravado', /perfil_nome_igual_campanha/.test(parou) && dif(inicio, await foto()).length === 0 && (await perfis()) === cad, `a migração para e nada muda: ${parou.slice(0, 90)}`)
await db.query('delete from multiplica.perfil where id = $1', [a2])

/* ---------- 2. ida, volta e 2ª ida ---------- */
const limpo = await perfis()
await aplicar(db, 'migracoes', novas); const ida = await foto(), d0 = dif(inicio, ida)
p.ok('só acréscimo', d0.filter((x) => x.startsWith('+indice ')).length === 2 && !d0.some((x) => /^-(indice|regra)/.test(x)), 'entram 2 índices, nada sai')
p.ok('só acréscimo', d0.filter((x) => x.startsWith('-funcao ')).length === 2 && d0.filter((x) => x.startsWith('+funcao ')).length === 2, 'mudam erro_de_gravacao e norm_rede')
p.ok('regra permanente', ![...ida].some((x) => /^funcao .* publico=true/.test(x)), 'nenhuma função aberta a public')
await aplicar(db, 'voltas', novas)
p.ok('a volta devolve o anterior', dif(inicio, await foto()).length === 0, dif(inicio, await foto()).slice(0, 2).join())
await aplicar(db, 'migracoes', novas)
p.ok('2ª ida igual à 1ª', dif(ida, await foto()).length === 0 && (await perfis()) === limpo, 'e os perfis ficam iguais')

/* ---------- 3. nome sem repetição ---------- */
for (const [onde, a, destinos] of LUGARES) {
  const id = await novo(a, 'Coordenação de Rua', destinos), outro = await novo(a, 'Apoio de Rua', destinos)
  for (const nome of ['Coordenação de Rua', 'coordenação de rua', 'COORDENACAO DE RUA', '  Coordenação   de  Rua ']) {
    const e = await erroDe(novo(a, nome, destinos))
    p.ok('criar', e === 'perfil_repetido', `${onde}, "${nome}": ${e}`)
    p.ok('mudar', await erroDe(fn(a, 'perfil_mudar($1, $2, $3)', [outro, { nome }])) === 'perfil_repetido', `${onde}, "${nome}"`)
  }
  p.ok('fixo', await erroDe(novo(a, 'acesso total', destinos)) === 'perfil_repetido', `${onde}: o nome do perfil fixo também conta`)
  await fn(a, 'perfil_mudar($1, $2, $3)', [id, { nome: 'coordenacao de rua' }])
  p.ok('o próprio nome', (await um('select nome from multiplica.perfil where id = $1', [id])) === 'coordenacao de rua', `${onde}: o perfil muda a escrita do próprio nome`)
}
p.ok('lugares separados', (await um(`select count(*)::int from multiplica.perfil where multiplica.sem_acento(nome) = 'coordenacao de rua'`)) === 2, 'o mesmo nome vale em outro lugar')

/* ---------- 4. rede social ---------- */
for (const v of ['maria.silva', '@maria.silva', '@@maria.silva', '@@@Maria.Silva']) {
  const r = await um('select multiplica.norm_rede($1, $2)', ['instagram', v])
  p.ok('rede social', r.identificador === 'maria.silva' && r.exibir === '@maria.silva', `${v}: grava ${r.identificador}`)
}
p.ok('rede social', await erroDe(db.query('select multiplica.norm_rede($1, $2)', ['instagram', '@@'])) === 'rede_formato', 'só @ é recusado')
process.exit(p.imprimir('Prova 60: nome de perfil sem repetição e rede social sem @') ? 1 : 0)
