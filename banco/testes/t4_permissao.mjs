// Prova 5: permissão. Liderança não vê fora da sub-rede; números da organização sem dado pessoal;
// a lista da organização segue o perfil (seção 8.6): Acesso total vê todas as pessoas, "só números" não vê nenhuma;
// anon executa as públicas e as funções com login, nenhuma interna; sem sessão, a função com login recusa;
// select direto falha para anon e authenticated; auditoria só aceita inclusão.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const PUBLICAS = ['convite_abrir', 'convite_cadastrar', 'listas_cadastro', 'municipios_buscar', 'titular_pedir']

// ---------- liderança ----------
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
const eu = (await q(`select pessoa_id from multiplica.membro where id = $1`, [lid.id]))[0].pessoa_id
// Sub-rede pela outra via: descendentes por indicado_por, sem ltree.
const sub = new Set((await q(`with recursive d as (select id from multiplica.pessoa where indicado_por = $1 and removido_em is null
  union all select p.id from multiplica.pessoa p join d on p.indicado_por = d.id where p.removido_em is null) select id from d`, [eu])).map((r) => r.id))
const vistos = new Set()
let total = null
for (let pg = 1; pg < 100; pg++) {
  const r = await chamar(db, lid, `select multiplica.pessoas_listar($1, '{}'::jsonb, $2) r`, [pg])
  total = r.total
  r.linhas.forEach((x) => vistos.add(x.id))
  if (r.linhas.length < 50) break
}
p.ok('liderança: só a sub-rede', total === sub.size && vistos.size === sub.size && [...vistos].every((id) => sub.has(id)),
  `lista = sub-rede (${total} na lista, ${vistos.size} vistos, ${sub.size} na sub-rede)`)
const fora = (await q(`select id from multiplica.pessoa where campanha_id = $1 and id <> $2 order by seq`, [camp.ana, eu])).map((r) => r.id).filter((id) => !sub.has(id))
const amostra = fora.filter((_, i) => i % Math.ceil(fora.length / 30) === 0).slice(0, 30)
let recusadas = 0
for (const id of amostra) if ((await erroDe(chamar(db, lid, `select multiplica.pessoa_abrir($1, $2) r`, [id]))) === 'fora_do_escopo') recusadas++
p.ok('liderança: só a sub-rede', recusadas === amostra.length, `pessoa_abrir fora da sub-rede recusada (${recusadas} de ${amostra.length})`)
let recRede = 0
for (const id of amostra.slice(0, 10)) if ((await erroDe(chamar(db, lid, `select multiplica.rede_abrir($1, $2) r`, [id]))) === 'fora_do_escopo') recRede++
p.ok('liderança: só a sub-rede', recRede === 10, `rede_abrir fora da sub-rede recusada (${recRede} de 10)`)
const outraCamp = (await q(`select id from multiplica.pessoa where campanha_id = $1 limit 5`, [camp.bruno])).map((r) => r.id)
let recOutra = 0
for (const id of outraCamp) if ((await erroDe(chamar(db, lid, `select multiplica.pessoa_abrir($1, $2) r`, [id]))) === 'fora_do_escopo') recOutra++
p.ok('liderança: só a sub-rede', recOutra === 5, `pessoa de outra campanha recusada (${recOutra} de 5)`)
const acaoFora = await erroDe(chamar(db, lid, `select multiplica.pessoa_acao($1, $2::uuid[], 'registrar_contato', '{"tipo":"mensagem","resultado":"respondeu"}') r`, [[amostra[0]]]))
p.ok('liderança: só a sub-rede', acaoFora === 'fora_do_escopo', `ação em pessoa fora da sub-rede recusada (${acaoFora})`)
const mapa = await chamar(db, lid, `select multiplica.mapa_dados($1) r`)
p.ok('liderança: só a sub-rede', Number(mapa.total) === sub.size && mapa.municipios.reduce((s, m) => s + Number(m.valor), 0) === sub.size, 'mapa soma só a sub-rede')
const plan = await chamar(db, lid, `select multiplica.planilha($1, 'pessoas') r`)
p.ok('liderança: só a sub-rede', plan.linhas.length === sub.size && plan.linhas.every((x) => sub.has(x.id)), 'planilha só com a sub-rede')
for (const [fn, sql] of [['gasto_listar', 'select multiplica.gasto_listar($1) r'], ['equipe_listar', 'select multiplica.equipe_listar($1) r'],
  ['historico_listar', 'select multiplica.historico_listar($1) r'], ['marcar_confirmado', `select multiplica.pessoa_acao($1, array[$2]::uuid[], 'marcar_confirmado') r`],
  ['pessoa_trocar_indicador', 'select multiplica.pessoa_trocar_indicador($1, $2, $2) r'], ['perfil_criar', `select multiplica.perfil_criar($1, '{"nome":"Novo"}') r`]]) {
  const e = await erroDe(chamar(db, lid, sql, sql.includes('$2') ? [[...sub][0]] .map((x) => (fn === 'marcar_confirmado' ? x : x)) : []))
  p.ok('liderança: sem área de gestão', e === 'sem_permissao', `${fn} recusado para liderança (${e})`)
}

// ---------- organização: números sem dado pessoal; lista conforme o perfil ----------
const nomes = new Set((await q(`select nome from multiplica.pessoa where papel <> 'candidato'`)).map((r) => r.nome))
const emails = new Set((await q(`select email from multiplica.pessoa where email is not null`)).map((r) => r.email))
const temPessoal = (obj) => {
  const achados = []
  const ver = (v) => {
    if (v == null) return
    if (typeof v === 'string') { if (/^\+\d{10,15}$/.test(v) || nomes.has(v) || emails.has(v)) achados.push(v) }
    else if (Array.isArray(v)) v.forEach(ver)
    else if (typeof v === 'object') Object.values(v).forEach(ver)
  }
  ver(obj)
  return achados
}
// Contraprova: o detector acha dado pessoal na lista da coordenação.
{
  const coordC1 = await acessoDe(db, 'coordenacao.c1@example.com')
  const achou = temPessoal(await chamar(db, coordC1, `select multiplica.pessoas_listar($1) r`)).length
  p.ok('organização: sem dado pessoal', achou > 0, `contraprova: detector acha ${achou} dados pessoais na lista da coordenação`)
  console.log(`sub-rede da liderança 1 da campanha c1: ${sub.size} pessoas; amostra de fora: ${amostra.length}`)
}
for (const email of ['frente-numeros@example.com', 'frente-admin@example.com', 'partido-admin@example.com']) {
  const org = await acessoDe(db, email)
  const campOrg = email.startsWith('frente') ? [camp.bruno, camp.carla] : [camp.ana, camp.bruno]
  const saidas = {
    organizacao_resumo: await chamar(db, org, 'select multiplica.organizacao_resumo($1) r'),
    inicio: await chamar(db, org, 'select multiplica.inicio($1) r'),
    planilha_numeros: await chamar(db, org, `select multiplica.planilha($1, 'numeros') r`),
  }
  // O perfil "só números" não tem o destino Convites: desde a migração 45, link_listar recusa.
  if (email === 'frente-numeros@example.com') p.ok('organização: destinos', (await erroDe(chamar(db, org, 'select multiplica.link_listar($1) r'))) === 'sem_permissao', `${email}: link_listar recusado`)
  else saidas.link_listar = await chamar(db, org, 'select multiplica.link_listar($1) r')
  // meus_acessos da organização traz as candidaturas dela (nome de urna), sem dado de apoiador.
  saidas.meus_acessos = await como(db, 'authenticated', org.usuario, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r)
  for (const c of campOrg) saidas['mapa_dados ' + c.slice(0, 4)] = await chamar(db, org, `select multiplica.mapa_dados($1, 'rede_total', $2) r`, [c])
  for (const [nome, s] of Object.entries(saidas)) {
    const a = temPessoal(s)
    p.ok('organização: sem dado pessoal', a.length === 0, `${email} ${nome}: ${a.length} dado(s) pessoal(is) ${a.slice(0, 3).join(', ')}`)
  }
  // Lista e planilha da organização (seção 8.6): Acesso total recebe todas as pessoas ativas, com nome, sem depender
  // de consentimento; "Organização (só números)" é recusado.
  const soNumeros = email === 'frente-numeros@example.com'
  for (const c of campOrg) {
    const esperado = Number((await q(`select count(*) n from multiplica.pessoa p where p.campanha_id = $1 and p.removido_em is null and p.papel <> 'candidato'`, [c]))[0].n)
    if (soNumeros) {
      const e1 = await erroDe(chamar(db, org, `select multiplica.pessoas_listar($1, $2::jsonb, 1) r`, [{ campanha: c }]))
      p.ok('organização: lista conforme o perfil', e1 === 'sem_permissao', `${email} lista de pessoas recusada (${e1})`)
      const e2 = await erroDe(chamar(db, org, `select multiplica.planilha($1, 'pessoas', $2::jsonb) r`, [{ campanha: c }]))
      p.ok('organização: lista conforme o perfil', e2 === 'sem_permissao', `${email} planilha de pessoas recusada (${e2})`)
      continue
    }
    const lista = await chamar(db, org, `select multiplica.pessoas_listar($1, $2::jsonb, 1) r`, [{ campanha: c }])
    p.ok('organização: lista conforme o perfil', Number(lista.total) === esperado && lista.linhas.every((x) => x.nome && x.celular),
      `${email} lista ${Number(lista.total)} pessoas, com nome e celular (esperado ${esperado})`)
    const pl = await chamar(db, org, `select multiplica.planilha($1, 'pessoas', $2::jsonb) r`, [{ campanha: c }])
    p.ok('organização: lista conforme o perfil', pl.linhas.length === esperado, `${email} planilha de pessoas com ${pl.linhas.length} linhas (esperado ${esperado})`)
  }
  const semCamp = await erroDe(chamar(db, org, `select multiplica.pessoas_listar($1) r`))
  p.ok('organização: lista conforme o perfil', semCamp === 'fora_do_escopo', `lista sem campanha da organização recusada (${semCamp})`)
  const outra = await erroDe(chamar(db, org, `select multiplica.pessoas_listar($1, $2::jsonb) r`, [{ campanha: camp.diego }]))
  p.ok('organização: lista conforme o perfil', outra === 'fora_do_escopo', `campanha fora da organização recusada (${outra})`)
  const abrir = await erroDe(chamar(db, org, `select multiplica.pessoa_abrir($1, $2) r`, [(await q(`select id from multiplica.pessoa where campanha_id = $1 limit 1`, [campOrg[0]]))[0].id]))
  p.ok('organização: lista conforme o perfil', abrir === 'sem_permissao', `pessoa_abrir pelo acesso da organização recusado: a ficha abre pela candidatura (${abrir})`)
}

// ---------- execução de funções: anon executa as públicas e as com login; nenhuma interna ----------
const funcs = await q(`select p.oid, p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') anon,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') auth from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica'`)
const anonPode = funcs.filter((f) => f.anon).map((f) => f.proname).sort()
const authLista = funcs.filter((f) => f.auth).map((f) => f.proname).sort()
p.ok('execução de funções', anonPode.join() === authLista.join() && PUBLICAS.every((x) => anonPode.includes(x)) && !anonPode.includes('plataforma_iniciar'),
  `anon executa as mesmas ${anonPode.length} funções de authenticated, com as 5 públicas e sem plataforma_iniciar`)
const internas = ['norm_nome', 'cpf_proteger', 'rede_mover', 'auditar', 'pessoas_filtradas', 'acesso_contexto', 'apresentacao', 'limite', 'resumo_somar',
  'conta_atual', 'senha_inicial', 'senha_validar', 'conta_garantir', 'senha_nova_gravar', 'sessao_cabecalho', 'plataforma_iniciar']
const authInterna = funcs.filter((f) => f.auth && internas.includes(f.proname)).map((f) => f.proname)
p.ok('execução de funções', authInterna.length === 0, `authenticated não executa função interna (${authInterna.join(', ') || 'nenhuma'})`)
const authPode = funcs.filter((f) => f.auth).length
console.log(`funções no schema: ${funcs.length}; authenticated executa: ${authPode}; anon executa: ${anonPode.length}`)
for (const sql of [`select multiplica.inicio('00000000-0000-0000-0000-000000000000')`, `select multiplica.cpf_proteger('00000000191')`,
  `select multiplica.rede_mover('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000')`, `select multiplica.meus_acessos()`,
  `select multiplica.metricas()`, `select multiplica.norm_celular('BR', '11912345678')`]) {
  const e = await erroDe(como(db, 'anon', null, (tx) => tx.query(sql)))
  const comLogin = /inicio|meus_acessos|metricas/.test(sql)
  p.ok('execução de funções', comLogin ? e === 'sessao_invalida' : /permission denied/.test(e || ''),
    `anon sem sessão recusado: ${sql.slice(7, 40)} (${(e || 'passou').slice(0, 40)})`)
}

// ---------- select direto em tabela: falha para anon e authenticated ----------
const tabelas = (await q(`select tablename, (select relrowsecurity from pg_class where oid = ('multiplica.' || tablename)::regclass) rls
  from pg_tables where schemaname = 'multiplica' order by 1`))
const pols = Number((await q(`select count(*) n from pg_policies where schemaname = 'multiplica'`))[0].n)
p.ok('RLS ligado, sem política', tabelas.every((t) => t.rls) && pols === 0, `${tabelas.filter((t) => t.rls).length} de ${tabelas.length} tabelas com RLS; ${pols} políticas`)
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
for (const papel of ['anon', 'authenticated']) {
  let neg = 0
  for (const t of tabelas) {
    const e = await erroDe(como(db, papel, papel === 'authenticated' ? coord.usuario : null, (tx) => tx.query(`select * from multiplica.${t.tablename} limit 1`)))
    if (/permission denied/.test(e || '')) neg++
  }
  p.ok('select direto falha', neg === tabelas.length, `${papel}: select recusado em ${neg} de ${tabelas.length} tabelas`)
}
const ins = await erroDe(como(db, 'authenticated', coord.usuario, (tx) => tx.query(`insert into multiplica.auditoria (acao) values ('x')`)))
p.ok('select direto falha', /permission denied/.test(ins || ''), 'authenticated não grava direto na auditoria')

// ---------- auditoria só inclusão ----------
await db.query(`select multiplica.auditar(null, null, null, 'teste')`)
for (const [nome, sql] of [['update', `update multiplica.auditoria set acao = 'mudou'`], ['delete', `delete from multiplica.auditoria`], ['truncate', `truncate multiplica.auditoria`]]) {
  const e = await erroDe(db.query(sql))
  p.ok('auditoria só inclusão', e === 'auditoria_so_inclusao', `${nome} recusado mesmo para o dono das tabelas (${e})`)
}

// ---------- login sem vínculo e acesso de outra pessoa ----------
await db.exec(`insert into multiplica.conta (id, email, nome, senha_hash, trocar_senha) values
  ('11111111-1111-1111-1111-111111111111', 'sem.vinculo@example.com', 'Conta de teste sem vinculo', extensions.crypt('x', extensions.gen_salt('bf', 4)), false)`)
const semVinc = await como(db, 'authenticated', '11111111-1111-1111-1111-111111111111', async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r)
p.ok('login e vínculo', Array.isArray(semVinc) && semVinc.length === 0, 'login sem linha em membro não vê nenhum acesso')
const roubo = await erroDe(como(db, 'authenticated', '11111111-1111-1111-1111-111111111111', (tx) => tx.query('select multiplica.inicio($1)', [coord.id])))
p.ok('login e vínculo', roubo === 'sem_permissao', `usar o acesso de outro login é recusado (${roubo})`)
const semLogin = await erroDe(como(db, 'authenticated', null, (tx) => tx.query('select multiplica.inicio($1)', [coord.id])))
p.ok('login e vínculo', semLogin === 'sessao_invalida', `sem sessão é recusado (${semLogin})`)

// ---------- gasto: quem registra não aprova; pagamento não passa do combinado ----------
const tes = await acessoDe(db, 'tesouraria.c1@example.com')
const gid = await chamar(db, coord, `select multiplica.gasto_incluir($1, '{"tipo_gasto":"material","valor_combinado":1000}') r`)
p.ok('gasto', (await erroDe(chamar(db, coord, 'select multiplica.gasto_aprovar($1, $2) r', [gid]))) === 'quem_registra_nao_aprova', 'quem registrou não aprova')
await chamar(db, tes, 'select multiplica.gasto_aprovar($1, $2) r', [gid])
p.ok('gasto', (await q(`select aprovado_por from multiplica.gasto where id = $1`, [gid]))[0].aprovado_por === tes.id, 'outra pessoa aprova')
await chamar(db, tes, `select multiplica.pagamento_incluir($1, $2, '{"valor":600,"forma":"pix"}') r`, [gid])
const acima = await erroDe(chamar(db, tes, `select multiplica.pagamento_incluir($1, $2, '{"valor":500,"forma":"pix"}') r`, [gid]))
p.ok('gasto', acima === 'pagamento_acima_do_combinado', `soma dos pagamentos não passa do combinado (${acima})`)

process.exit(p.imprimir('Prova 5: permissão') ? 1 : 0)
