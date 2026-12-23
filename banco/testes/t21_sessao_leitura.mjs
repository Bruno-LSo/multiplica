// Prova 21: função com login no modo de transação do PostgREST.
// O PostgREST abre transação só de leitura para função STABLE ou IMMUTABLE (e para todo GET) e de escrita para
// VOLATILE em POST. As outras provas chamam o Postgres direto e não veem escrita alcançada por função STABLE.
// Regras que esta prova guarda:
//   1. toda função de leitura com login responde com a sessão usada há mais de 1 minuto, no modo do PostgREST;
//   2. nenhuma função STABLE ou IMMUTABLE alcança insert, update, delete ou trava de linha;
//   3. função com grant que não é VOLATILE e usa sessão tem de ter chamada em CHAMADAS.
// O detector é provado no estado anterior (29 migrações), onde tem de achar o defeito de produção de 23/12/2026.
import { bancoCompleto, novoBanco, aplicar, arquivos, placar, acessoDe, novaSessao } from './base.mjs'
import { createHash } from 'node:crypto'

const NOVA = '202612231600_sessao_em_leitura.sql'
const MENSAGEM = 'cannot execute UPDATE in a read-only transaction'
const p = placar()
const linhas = async (db, sql, args) => (await db.query(sql, args)).rows

// ---------- Chamada como o PostgREST ----------
// modo: 'read only' ou 'read write'. idade: há quanto tempo a sessão foi usada. Devolve a resposta ou o erro, e se
// usada_em foi renovada.
async function chamarComo(db, modo, conta, sql, args = [], idade = '2 minutes') {
  const token = await novaSessao(db, conta)
  const hash = createHash('sha256').update(token).digest('hex')
  await db.query('update multiplica.sessao set usada_em = now() - $1::interval where token_hash = $2', [idade, hash])
  const r = {}
  await db.exec(`begin transaction isolation level read committed ${modo}`)
  try {
    await db.exec('set local role anon')
    await db.query(`select set_config('request.headers', $1, true)`,
      [JSON.stringify({ 'cf-connecting-ip': '203.0.113.21', 'x-multiplica-sessao': token })])
    r.valor = (await db.query(sql, args)).rows[0].r
    await db.exec('commit')
  } catch (e) {
    r.erro = e.message
    r.codigo = e.code
    await db.exec('rollback')
  }
  r.renovou = (await linhas(db, `select usada_em > now() - interval '1 minute' ok from multiplica.sessao where token_hash = $1`, [hash]))[0].ok
  return r
}

// Conta e argumentos de cada função de leitura com login. Função nova que não for VOLATILE entra aqui.
async function chamadas(db) {
  const coord = await acessoDe(db, 'coordenacao.c1@example.com')
  const partido = await acessoDe(db, 'partido-admin@example.com')
  const plat = await acessoDe(db, 'tesouraria.c1@example.com')
  await db.query('insert into multiplica.plataforma_admin (conta_id) values ($1) on conflict do nothing', [plat.usuario])
  const pessoa = (await linhas(db, `select x.id from multiplica.pessoa x join multiplica.membro m on m.campanha_id = x.campanha_id
    where m.id = $1 and x.removido_em is null and x.papel = 'apoiador' order by x.seq limit 1`, [coord.id]))[0].id
  const c = (nome, extra = '', args = []) => [nome, [coord.usuario, `select multiplica.${nome}($1${extra}) r`, [coord.id, ...args]]]
  return new Map([
    c('aliado_listar'), c('campanha_abrir'), c('cenario_listar'), c('equipe_listar'), c('gasto_listar'),
    c('historico_listar'), c('inicio'), c('link_listar'), c('mapa_dados'), c('meta_listar'), c('perfil_listar'),
    c('pessoa_abrir', ', $2', [pessoa]), c('pessoas_listar'), c('rede_abrir'), c('regiao_listar'),
    ['metricas', [coord.usuario, 'select multiplica.metricas() r', []]],
    ['meus_acessos', [coord.usuario, 'select multiplica.meus_acessos() r', []]],
    ['slug_livre', [coord.usuario, `select multiplica.slug_livre('endereco-livre-exemplo') r`, []]],
    ['organizacao_resumo', [partido.usuario, 'select multiplica.organizacao_resumo($1) r', [partido.id]]],
    ['plataforma_acessos', [plat.usuario, 'select multiplica.plataforma_acessos() r', []]],
    ['plataforma_historico', [plat.usuario, 'select multiplica.plataforma_historico() r', []]],
    ['plataforma_resumo', [plat.usuario, 'select multiplica.plataforma_resumo() r', []]],
  ])
}

// ---------- Leitura do catálogo: o que cada função alcança ----------
// Tira comentário e texto entre aspas, acha a escrita no corpo e segue as chamadas a outras funções do schema.
const ESCRITA = /\b(insert\s+into|update\s+[a-z_.]+(\s+(as\s+)?[a-z_]+)?\s+set|delete\s+from|merge\s+into|truncate|nextval|setval|for\s+(no\s+key\s+)?update|for\s+(key\s+)?share|lock\s+table|execute)\b/i
async function catalogo(db) {
  const fs = await linhas(db, `select f.proname nome, f.provolatile::text vol, f.prosrc src,
      pg_get_function_identity_arguments(f.oid) args,
      has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute') liberada
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica' order by 1, 4`)
  const nomes = new Set(fs.map((f) => f.nome))
  const usa = new Map(), escreve = new Set()
  for (const f of fs) {
    const corpo = f.src.replace(/--[^\n]*/g, ' ').replace(/'(?:[^']|'')*'/g, "''")
    if (ESCRITA.test(corpo)) escreve.add(f.nome)
    const s = usa.get(f.nome) || new Set()
    for (const m of corpo.matchAll(/\b([a-z_][a-z0-9_]*)\s*\(/gi)) if (nomes.has(m[1].toLowerCase())) s.add(m[1].toLowerCase())
    usa.set(f.nome, s)
  }
  for (const f of fs) {
    const visto = new Set([f.nome]), fila = [f.nome]
    while (fila.length) for (const n of usa.get(fila.pop())) if (!visto.has(n)) { visto.add(n); fila.push(n) }
    f.sessao = visto.has('conta_atual')
    f.escritas = [...visto].filter((n) => escreve.has(n))
  }
  return fs
}
const presas = (fs) => fs.filter((f) => f.vol !== 'v' && f.escritas.length > 0)

// Chama cada função no modo que o PostgREST escolhe em POST, com a sessão usada há 2 minutos.
async function rodadaPost(db, fs, lista) {
  const falhas = []
  for (const [nome, [conta, sql, args]] of lista) {
    const vol = fs.find((f) => f.nome === nome)?.vol
    const r = await chamarComo(db, vol === 'v' ? 'read write' : 'read only', conta, sql, args)
    if (r.erro || !r.renovou) falhas.push({ nome, erro: r.erro || 'usada_em não foi renovada', codigo: r.codigo })
  }
  return falhas
}

// ---------- 1. Estado atual do repositório ----------
const db = await bancoCompleto({ exemplo: true })
const fs = await catalogo(db)
const lista = await chamadas(db)
const comLogin = fs.filter((f) => f.liberada && f.sessao)
console.log(`funções no schema: ${fs.length}; com grant: ${fs.filter((f) => f.liberada).length}; com grant e login: ${comLogin.length}; chamadas nesta prova: ${lista.size}`)

const falhasPost = await rodadaPost(db, fs, lista)
for (const nome of lista.keys()) {
  const f = falhasPost.find((x) => x.nome === nome)
  p.ok('POST, sessão de 2 minutos', !f, `${nome}: ${f?.codigo || ''} ${f?.erro || ''}`)
}
for (const [nome, [conta, sql, args]] of lista) {
  const leitura = await chamarComo(db, 'read only', conta, sql, args)
  const escrita = await chamarComo(db, 'read write', conta, sql, args)
  p.ok('só leitura, mesma resposta', !leitura.erro && !leitura.renovou && JSON.stringify(leitura.valor) === JSON.stringify(escrita.valor),
    `${nome}: ${leitura.erro || (leitura.renovou ? 'renovou em leitura' : 'resposta diferente da transação de escrita')}`)
}

// ---------- 2. Regra permanente ----------
const ruins = presas(fs)
p.ok('regra permanente', ruins.length === 0, `função STABLE que alcança escrita: ${ruins.map((f) => `${f.nome} (${f.escritas.join(', ')})`).join('; ')}`)
const naoVolatil = comLogin.filter((f) => f.vol !== 'v').map((f) => f.nome)
p.ok('regra permanente', naoVolatil.length === 0, `função com login tem de ser VOLATILE: ${naoVolatil.join(', ')}`)
const semChamada = naoVolatil.filter((n) => !lista.has(n))
p.ok('regra permanente', semChamada.length === 0, `função STABLE com login sem chamada em chamadas(): ${semChamada.join(', ')}`)
p.ok('regra permanente', [...lista.keys()].every((n) => comLogin.some((f) => f.nome === n)), 'toda função chamada aqui tem grant e usa sessão')

// O detector acha uma função nova com escrita indireta, e deixa passar a que só lê.
await db.exec(`create function multiplica.sonda_grava() returns void language sql volatile as $$ update multiplica.sessao set usada_em = usada_em where false $$;
  create function multiplica.sonda_meio() returns void language plpgsql stable as $$ begin perform multiplica.sonda_grava(); end $$;
  create function multiplica.sonda_ruim() returns integer language plpgsql stable as $$ begin perform multiplica.sonda_meio(); return 1; end $$;
  create function multiplica.sonda_boa() returns integer language sql stable as $$ select 1 /* sem escrita */ $$;
  grant execute on function multiplica.sonda_ruim(), multiplica.sonda_boa() to anon;`)
const sondas = presas(await catalogo(db)).map((f) => f.nome).filter((n) => n.startsWith('sonda_'))
p.ok('regra permanente', sondas.join() === 'sonda_meio,sonda_ruim', `o detector acha a escrita indireta (${sondas.join(', ')})`)
await db.exec('drop function multiplica.sonda_ruim(), multiplica.sonda_boa(), multiplica.sonda_meio(), multiplica.sonda_grava()')

// ---------- 3. Validade da sessão ----------
const [conta, sql, args] = lista.get('inicio')
for (const modo of ['read only', 'read write']) {
  const quase = await chamarComo(db, modo, conta, sql, args, '11 hours 59 minutes')
  p.ok('12 horas sem uso', !quase.erro && quase.renovou === (modo === 'read write'), `${modo}, 11h59 sem uso: responde; renova só na escrita (${quase.erro || quase.renovou})`)
  const vencida = await chamarComo(db, modo, conta, sql, args, '12 hours 1 minute')
  p.ok('12 horas sem uso', vencida.erro === 'sessao_invalida', `${modo}, 12h01 sem uso: sessao_invalida (${vencida.erro})`)
  const nova = await chamarComo(db, modo, conta, sql, args, '10 seconds')
  p.ok('12 horas sem uso', !nova.erro, `${modo}, usada há 10 segundos: responde (${nova.erro})`)
  await db.query('update multiplica.conta set trocar_senha = true where id = $1', [conta])
  const troca = await chamarComo(db, modo, conta, sql, args)
  p.ok('12 horas sem uso', troca.erro === 'trocar_senha', `${modo}, com troca pendente: trocar_senha (${troca.erro})`)
  await db.query('update multiplica.conta set trocar_senha = false, ativo = false where id = $1', [conta])
  const inativa = await chamarComo(db, modo, conta, sql, args)
  p.ok('12 horas sem uso', inativa.erro === 'sessao_invalida', `${modo}, conta inativa: sessao_invalida (${inativa.erro})`)
  await db.query('update multiplica.conta set ativo = true where id = $1', [conta])
}
await db.close()

// ---------- 4. Estado anterior, ida, volta e nova ida ----------
const v5 = await novoBanco()
await aplicar(v5, 'migracoes', arquivos('migracoes').filter((f) => f < NOVA))
await aplicar(v5, 'cargas')
await aplicar(v5, 'exemplo')
const fsAntes = await catalogo(v5)
const falhasAntes = await rodadaPost(v5, fsAntes, await chamadas(v5))
p.ok('defeito no estado anterior', falhasAntes.length === 22 && falhasAntes.every((f) => f.codigo === '25006' && f.erro === MENSAGEM),
  `as 22 funções falham com a mensagem de produção (${falhasAntes.length}; ${[...new Set(falhasAntes.map((f) => f.erro))].join('; ')})`)
const antesRuins = presas(fsAntes)
p.ok('defeito no estado anterior', antesRuins.length === 23 && antesRuins.filter((f) => f.liberada).length === 22 && antesRuins.every((f) => f.escritas.join() === 'conta_atual'),
  `o detector acha 22 com grant e acesso_contexto, todas só por conta_atual (${antesRuins.length})`)

// Sem o CR: o git pode gravar arquivo com fim de linha do Windows.
const foto = async () => new Map((await linhas(v5, `select f.oid::regprocedure::text f, f.provolatile::text vol, md5(replace(f.prosrc, chr(13), '')) src,
    replace(pg_get_functiondef(f.oid), chr(13), '') def, coalesce(f.proacl::text, '') acl, f.prosecdef sd
  from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica' and f.prokind = 'f'`)).map((x) => [x.f, x]))
const dif = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k)))
const temNova = arquivos('migracoes').includes(NOVA) && arquivos('voltas').includes(NOVA)
p.ok('ida e volta', temNova, `a migração ${NOVA} e a volta existem`)
if (temNova) {
  const f0 = await foto()
  await aplicar(v5, 'migracoes', [NOVA])
  const f1 = await foto()
  const mudou = dif(f0, f1)
  const CA = [...f0.keys()].find((k) => k.includes('conta_atual('))
  p.ok('ida e volta', mudou.length === 24 && mudou.every((k) => f0.get(k).acl === f1.get(k).acl && f0.get(k).sd === f1.get(k).sd), `a ida muda 24 funções e nenhum grant (${mudou.length})`)
  p.ok('ida e volta', mudou.filter((k) => f0.get(k).src !== f1.get(k).src).join() === CA, 'só conta_atual muda de texto')
  p.ok('ida e volta', mudou.filter((k) => k !== CA).every((k) => f0.get(k).vol === 's' && f1.get(k).vol === 'v'), 'as outras 23 passam de STABLE para VOLATILE')
  p.ok('ida e volta', f1.get(CA).def.replace(" and current_setting('transaction_read_only') <> 'on'", '') === f0.get(CA).def, 'fora da condição nova, conta_atual é igual palavra por palavra')
  await aplicar(v5, 'voltas', [NOVA])
  const volta = dif(f0, await foto())
  p.ok('ida e volta', volta.length === 0, `a volta devolve pg_get_functiondef, volatilidade e grant de todas as ${f0.size} funções (${volta.join(', ')})`)
  await aplicar(v5, 'migracoes', [NOVA])
  p.ok('ida e volta', dif(f1, await foto()).length === 0, 'a segunda ida é igual à primeira')
}
process.exit(p.imprimir('Prova 21: função com login no modo de transação do PostgREST') ? 1 : 0)
