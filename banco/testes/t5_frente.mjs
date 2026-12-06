// Prova 6: contexto de Frente. Nenhuma saída de função traz sigla de partido, nome de partido
// nem número de urna (o número começa pelo número do partido). O teste varre o JSON de cada saída.
import { bancoCompleto, placar, como, acessoDe, chamar } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const partidos = await q(`select sigla, nome, numero from multiplica.partido`)
const numerosUrna = (await q(`select numero from multiplica.campanha where numero is not null`)).map((r) => r.numero)

// Acha sigla (palavra inteira), nome de partido, número de urna (valor exato) e chave "partido".
function partidoNoJson(obj) {
  const txt = JSON.stringify(obj)
  const achados = []
  for (const pt of partidos) {
    if (new RegExp(`(^|[^A-Za-z0-9])${pt.sigla}([^A-Za-z0-9]|$)`).test(txt)) achados.push(pt.sigla)
    if (txt.toLowerCase().includes(pt.nome.toLowerCase())) achados.push(pt.nome)
  }
  const ver = (v) => {
    if (v == null) return
    if (typeof v === 'string' && numerosUrna.includes(v)) achados.push('número ' + v)
    else if (Array.isArray(v)) v.forEach(ver)
    else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (/partido|sigla/i.test(k)) achados.push('chave ' + k); ver(x) }
  }
  ver(obj)
  return achados
}
const anon = (sql, args) => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r)
const saidas = []
const frentePessoas = []
const guardar = (nome, s) => saidas.push([nome, s])

// Links em contexto de Frente: convite de candidatura da Frente e links nomeados da Frente em c2 (PEXA) e c3 (PEXB).
const frente = (await q(`select id from multiplica.organizacao where tipo = 'frente'`))[0].id
await db.query(`insert into multiplica.link (slug, campanha_id, organizacao_id, tipo, rotulo) values
  ('frente-convite-c2', $1, $3, 'nomeado', 'Frente em c2'), ('frente-convite-c3', $2, $3, 'nomeado', 'Frente em c3')`, [camp.bruno, camp.carla, frente])
guardar('convite_abrir frente-exemplo', await anon(`select multiplica.convite_abrir('frente-exemplo') r`))
for (const s of ['frente-convite-c2', 'frente-convite-c3']) {
  guardar('convite_abrir ' + s, await anon(`select multiplica.convite_abrir($1) r`, [s]))
  const cad = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [s, { nome: 'Pessoa Frente ' + (s.endsWith('c2') ? 'Bruno' : 'Carla') + ' Teste',
    celular: s.endsWith('c2') ? '11900099901' : '11900099902', municipio: '3550308', consentimentos: { cadastro: true, organizacao: true } }])
  guardar('convite_cadastrar ' + s, cad)
  frentePessoas.push([cad.slug, s.endsWith('c2') ? '11900099901' : '11900099902', s.endsWith('c2') ? 'c2' : 'c3'])
  // O link pessoal de quem entrou pela Frente herda o contexto da Frente.
  guardar('convite_abrir link pessoal ' + cad.slug, await anon(`select multiplica.convite_abrir($1) r`, [cad.slug]))
  const cad2 = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [cad.slug, { nome: 'Segundo Nivel ' + (s.endsWith('c2') ? 'Bruno' : 'Carla') + ' Teste',
    celular: s.endsWith('c2') ? '11900099903' : '11900099904', municipio: '3550308', consentimentos: { cadastro: true } }])
  guardar('convite_abrir 2º nível ' + cad2.slug, await anon(`select multiplica.convite_abrir($1) r`, [cad2.slug]))
}

// Funções com login da Frente.
for (const email of ['frente-admin@example.com', 'frente-numeros@example.com']) {
  const a = await acessoDe(db, email)
  guardar(`${email} meus_acessos`, await como(db, 'authenticated', a.usuario, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r))
  guardar(`${email} organizacao_resumo`, await chamar(db, a, 'select multiplica.organizacao_resumo($1) r'))
  guardar(`${email} inicio`, await chamar(db, a, 'select multiplica.inicio($1) r'))
  guardar(`${email} planilha numeros`, await chamar(db, a, `select multiplica.planilha($1, 'numeros') r`))
  guardar(`${email} link_listar`, await chamar(db, a, 'select multiplica.link_listar($1) r'))
  for (const c of [camp.bruno, camp.carla]) {
    guardar(`${email} mapa_dados`, await chamar(db, a, `select multiplica.mapa_dados($1, 'rede_total', $2) r`, [c]))
    guardar(`${email} pessoas_listar`, await chamar(db, a, `select multiplica.pessoas_listar($1, $2::jsonb) r`, [{ campanha: c }]))
    guardar(`${email} planilha pessoas`, await chamar(db, a, `select multiplica.planilha($1, 'pessoas', $2::jsonb) r`, [{ campanha: c }]))
  }
}
// Pedido do titular de quem entrou pela Frente: as 4 respostas públicas, a lista e o atendimento da campanha.
// inicio da campanha fica fora: é contexto de campanha e mostra o partido por desenho.
for (const [slug, celular, ch] of frentePessoas) {
  for (const tipo of ['parar_mensagens', 'revogar_organizacao', 'excluir']) {
    guardar(`titular_pedir ${tipo} ${slug}`, await anon(`select multiplica.titular_pedir($1, 'BR', $2, $3) r`, [slug, celular, tipo]))
  }
  guardar(`titular_pedir sem par ${slug}`, await anon(`select multiplica.titular_pedir($1, 'BR', '11900099999', 'excluir') r`, [slug]))
  const coordCh = await acessoDe(db, `coordenacao.${ch}@example.com`)
  const lista = await chamar(db, coordCh, 'select multiplica.titular_listar($1) r')
  guardar(`titular_listar ${ch}`, lista)
  for (const l of lista.linhas) guardar(`titular_atender ${ch}`, await chamar(db, coordCh, 'select multiplica.titular_atender($1, $2) r', [l.pedido]))
}
const adm = await acessoDe(db, 'frente-admin@example.com')
for (const ex of ['marca', 'nada', 'responsavel']) guardar(`organizacao_ajustar ${ex}`, await chamar(db, adm, `select multiplica.organizacao_ajustar($1, $2::jsonb) r`, [{ exibicao: ex }]))
guardar('historico_listar', await chamar(db, adm, 'select multiplica.historico_listar($1) r'))
guardar('apresentacao frente + c2', (await q(`select multiplica.apresentacao(null, $1, $2) r`, [frente, camp.bruno]))[0].r)

let limpas = 0
for (const [nome, s] of saidas) {
  const a = partidoNoJson(s)
  if (!a.length) limpas++
  p.ok('Frente: sem partido', a.length === 0, `${nome}: ${a.join(', ')}`)
}
console.log(`saídas varridas em contexto de Frente: ${saidas.length}; sem partido: ${limpas}`)

// Exibição da Frente: responsável aparece; com "nada", não aparece organização.
const resp = saidas.find(([n]) => n === 'convite_abrir frente-convite-c3')[1]
p.ok('Frente: exibição', resp.apresentacao?.organizacao?.nome === 'Helena Prado Siqueira' && resp.apresentacao?.contexto === 'frente',
  `exibicao responsavel mostra o nome do responsável (${JSON.stringify(resp.apresentacao?.organizacao)})`)
const nada = saidas.find(([n]) => n === 'organizacao_ajustar nada')[1]
p.ok('Frente: exibição', nada.organizacao === null, 'exibicao nada não mostra organização')

// Contraprova: fora da Frente, o mesmo detector acha o partido.
const campanhaCtx = await anon(`select multiplica.convite_abrir('ana-ribeiro-exemplo') r`)
p.ok('contraprova', partidoNoJson(campanhaCtx).length > 0, `contexto de campanha mostra o partido (${partidoNoJson(campanhaCtx).join(', ')})`)
const part = await acessoDe(db, 'partido-admin@example.com')
const partResumo = await chamar(db, part, 'select multiplica.organizacao_resumo($1) r')
p.ok('contraprova', partidoNoJson(partResumo).length > 0, `contexto de Partido mostra a sigla (${partidoNoJson(partResumo).slice(0, 3).join(', ')})`)
// A mesma campanha c2 vista pelo Partido mostra o partido; vista pela Frente, não.
const c2Partido = (await q(`select multiplica.apresentacao(null, (select id from multiplica.organizacao where tipo = 'partido'), $1) r`, [camp.bruno]))[0].r
p.ok('contraprova', c2Partido.candidatura?.partido?.sigla === 'PEXA' && c2Partido.candidatura?.numero === '97123', 'c2 pelo Partido mostra sigla e número')

process.exit(p.imprimir('Prova 6: Frente') ? 1 : 0)
