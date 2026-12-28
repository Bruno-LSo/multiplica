// Prova 6: contexto de Frente. Nenhuma saída de função traz sigla de partido, nome de partido
// nem número de urna (o número começa pelo número do partido). O teste varre o JSON de cada saída.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe } from './base.mjs'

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
// Saída ou código do erro (o perfil "só números" recebe sem_permissao na lista de pessoas).
const saidaOuErro = async (prom) => { try { return await prom } catch (e) { return { erro: e.message } } }

// Links em contexto de Frente: convite de candidatura da Frente e links nomeados da Frente em c2 (PEXA) e c3 (PEXB).
const frente = (await q(`select id from multiplica.organizacao where slug = 'frente-exemplo'`))[0].id
await db.query(`insert into multiplica.link (slug, campanha_id, organizacao_id, tipo, rotulo) values
  ('frente-convite-c2', $1, $3, 'nomeado', 'Frente em c2'), ('frente-convite-c3', $2, $3, 'nomeado', 'Frente em c3')`, [camp.bruno, camp.carla, frente])
guardar('convite_abrir frente-exemplo', await anon(`select multiplica.convite_abrir('frente-exemplo') r`))
for (const s of ['frente-convite-c2', 'frente-convite-c3']) {
  guardar('convite_abrir ' + s, await anon(`select multiplica.convite_abrir($1) r`, [s]))
  const cad = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [s, { nome: 'Pessoa Frente ' + (s.endsWith('c2') ? 'Bruno' : 'Carla') + ' Teste',
    celular: s.endsWith('c2') ? '11900099901' : '11900099902', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true, organizacao: true } }])
  if (!cad.ok) throw new Error(`cadastro recusado em ${s}: ${cad.erro}`) // sem ele, as saídas seguintes não provariam nada
  guardar('convite_cadastrar ' + s, cad)
  frentePessoas.push([cad.slug, s.endsWith('c2') ? '11900099901' : '11900099902', s.endsWith('c2') ? 'c2' : 'c3'])
  // O link pessoal de quem entrou pela Frente herda o contexto da Frente.
  guardar('convite_abrir link pessoal ' + cad.slug, await anon(`select multiplica.convite_abrir($1) r`, [cad.slug]))
  const cad2 = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [cad.slug, { nome: 'Segundo Nivel ' + (s.endsWith('c2') ? 'Bruno' : 'Carla') + ' Teste',
    celular: s.endsWith('c2') ? '11900099903' : '11900099904', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }])
  if (!cad2.ok) throw new Error(`2º nível recusado em ${s}: ${cad2.erro}`)
  guardar('convite_abrir 2º nível ' + cad2.slug, await anon(`select multiplica.convite_abrir($1) r`, [cad2.slug]))
}

// Funções com login da Frente.
for (const email of ['frente-admin@example.com', 'frente-numeros@example.com']) {
  const a = await acessoDe(db, email)
  guardar(`${email} meus_acessos`, await como(db, 'authenticated', a.usuario, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r))
  guardar(`${email} organizacao_resumo`, await chamar(db, a, 'select multiplica.organizacao_resumo($1) r'))
  guardar(`${email} inicio`, await chamar(db, a, 'select multiplica.inicio($1) r'))
  guardar(`${email} planilha numeros`, await chamar(db, a, `select multiplica.planilha($1, 'numeros') r`))
  guardar(`${email} link_listar`, await saidaOuErro(chamar(db, a, 'select multiplica.link_listar($1) r')))
  for (const c of [camp.bruno, camp.carla]) {
    guardar(`${email} mapa_dados`, await chamar(db, a, `select multiplica.mapa_dados($1, 'rede_total', $2) r`, [c]))
    guardar(`${email} pessoas_listar`, await saidaOuErro(chamar(db, a, `select multiplica.pessoas_listar($1, $2::jsonb) r`, [{ campanha: c }])))
    guardar(`${email} planilha pessoas`, await saidaOuErro(chamar(db, a, `select multiplica.planilha($1, 'pessoas', $2::jsonb) r`, [{ campanha: c }])))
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

// ---------- saídas novas (onda A3): a Frente abre a candidatura como Acesso total dela ----------
const novas = []
const guardarNova = (nome, s) => novas.push([nome, s])
const admNova = await acessoDe(db, 'frente-admin@example.com')
guardarNova('meus_acessos frente-admin (com candidaturas)', await como(db, 'anon', admNova.usuario, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r))
for (const c of [camp.bruno, camp.carla]) {
  const ca = { id: c, usuario: admNova.usuario }
  const pessoa = (await q(`select id from multiplica.pessoa where campanha_id = $1 and papel = 'apoiador' and removido_em is null order by seq limit 1`, [c]))[0].id
  for (const [nome, sql, args] of [
    ['inicio', 'select multiplica.inicio($1) r', []],
    ['pessoas_listar', `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`, []],
    ['pessoa_abrir', 'select multiplica.pessoa_abrir($1, $2) r', [pessoa]],
    ['rede_abrir', 'select multiplica.rede_abrir($1, $2) r', [pessoa]],
    ['rede_abrir raízes', 'select multiplica.rede_abrir($1) r', []],
    ['mapa_dados', 'select multiplica.mapa_dados($1) r', []],
    ['link_listar', 'select multiplica.link_listar($1) r', []],
    ['link_criar', `select multiplica.link_criar($1, $2, 'nomeado', 'Evento da Frente') r`, ['frente-evento-' + c.slice(0, 4)]],
    ['regiao_listar', 'select multiplica.regiao_listar($1) r', []],
    ['gasto_listar', 'select multiplica.gasto_listar($1) r', []],
    ['equipe_listar', 'select multiplica.equipe_listar($1) r', []],
    ['perfil_listar', 'select multiplica.perfil_listar($1) r', []],
    ['planilha pessoas', `select multiplica.planilha($1, 'pessoas') r`, []],
    ['planilha numeros', `select multiplica.planilha($1, 'numeros') r`, []],
    ['planilha links', `select multiplica.planilha($1, 'links') r`, []],
    ['planilha gastos', `select multiplica.planilha($1, 'gastos') r`, []],
    ['historico_listar', 'select multiplica.historico_listar($1) r', []],
    ['titular_listar', 'select multiplica.titular_listar($1) r', []],
    // Onda D (A4): metas, ajustes, Simular votos, gastos e planilhas novas, todos pela Frente.
    ['campanha_abrir', 'select multiplica.campanha_abrir($1) r', []],
    ['campanha_ajustar', 'select multiplica.campanha_ajustar($1, $2) r', [{ nome_urna: 'Nome Frente ' + c.slice(0, 2), convite_texto: 'Venha com a Frente.' }]],
    ['meta_gravar', 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'campanha', pessoas: 500, ate: '2026-10-01' }]],
    ['meta_gravar pessoa', 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'pessoa', alvo_id: pessoa, pessoas: 20 }]],
    ['meta_listar', 'select multiplica.meta_listar($1) r', []],
    ['regiao_listar com metas', 'select multiplica.regiao_listar($1) r', []],
    ['aliado_gravar', 'select multiplica.aliado_gravar($1, $2) r', [{ nome: 'Aliado da Frente', municipio: '3550308', forca: 'forte', relacao: 'sem_partido', base: 1200 }]],
    ['aliado_listar', 'select multiplica.aliado_listar($1) r', []],
    ['cenario_gravar', 'select multiplica.cenario_gravar($1, $2) r', [{ nome: 'Meta da Frente', tipo: 'meta', parametros: { votos: 50000 } }]],
    ['cenario_listar', 'select multiplica.cenario_listar($1) r', []],
    ['cenario_calcular quociente', 'select multiplica.cenario_calcular($1, $2) r', [{ tipo: 'quociente', parametros: { vagas: 10, nossa: 0,
      listas: [{ nome: 'Nossa lista', votos: 90000 }, { nome: 'Lista B', votos: 50000 }, { nome: 'Lista C', votos: 20000 }] } }]],
    ['cenario_calcular aliancas', 'select multiplica.cenario_calcular($1, $2) r', [{ tipo: 'aliancas', parametros: {} }]],
    ['cenario_calcular dobradinha', 'select multiplica.cenario_calcular($1, $2) r', [{ tipo: 'dobradinha', parametros: { parceiro: 'Parceiro',
      municipios: [{ cod: '3550308', nossos: 100, parceiro: 300, eleitores: 900000 }, { cod: '3509502', nossos: 50, parceiro: 10, eleitores: 80000 }] } }]],
    ['cenario_calcular meta', 'select multiplica.cenario_calcular($1, $2) r', [{ tipo: 'meta', parametros: { votos: 50000, referencia: [{ cod: '3550308', votos: 10 }] } }]],
    ['gasto_listar com totais', 'select multiplica.gasto_listar($1) r', []],
    ['planilha liderancas', `select multiplica.planilha($1, 'liderancas') r`, []],
    ['planilha equipe', `select multiplica.planilha($1, 'equipe') r`, []],
    ['planilha historico', `select multiplica.planilha($1, 'historico') r`, []],
    ['planilha pessoas por sub-rede', `select multiplica.planilha($1, 'pessoas', $2) r`, [{ sub_rede_de: pessoa }]],
    ['historico_listar depois', 'select multiplica.historico_listar($1) r', []],
  ]) guardarNova(`candidatura ${c.slice(0, 4)} ${nome}`, await chamar(db, ca, sql, args))
  // gasto_mudar onde houver gasto sem aprovação (só c2 tem gastos no exemplo).
  const g = (await q(`select id from multiplica.gasto where campanha_id = $1 and aprovado_por is null order by id limit 1`, [c]))[0]
  if (g) guardarNova(`candidatura ${c.slice(0, 4)} gasto_mudar`, await chamar(db, ca, 'select multiplica.gasto_mudar($1, $2, $3) r', [g.id, { tipo_gasto: 'evento' }]))
  // O link criado pela Frente na candidatura abre em contexto de Frente.
  guardarNova(`convite_abrir frente-evento-${c.slice(0, 4)}`, await anon(`select multiplica.convite_abrir($1) r`, ['frente-evento-' + c.slice(0, 4)]))
}
// Candidatura criada pela Frente, com partido e número informados: a resposta não traz nenhum dos dois.
guardarNova('organizacao_candidatura_criar', await chamar(db, admNova, `select multiplica.organizacao_candidatura_criar($1, $2::jsonb, 'Renata Vale Exemplo', 'renata.frente@example.com') r`,
  [{ nome: 'Renata Vale Exemplo', nome_urna: 'Renata Vale', cargo: 'depest', numero: '97777', partido_sigla: 'PEXA', ufs: ['SP'], slug: 'renata-vale-exemplo' }]))
guardarNova('historico_listar frente-admin depois', await chamar(db, admNova, 'select multiplica.historico_listar($1) r'))
// Planilhas novas no acesso da organização Frente (onda D).
for (const qual of ['equipe', 'historico', 'links']) guardarNova(`frente-admin planilha ${qual}`, await chamar(db, admNova, `select multiplica.planilha($1, $2) r`, [qual]))
for (const c of [camp.bruno, camp.carla]) guardarNova(`frente-admin planilha liderancas ${c.slice(0, 4)}`, await chamar(db, admNova, `select multiplica.planilha($1, 'liderancas', $2) r`, [{ campanha: c }]))
// Onda A5: a Frente ajusta a candidatura (cargo e UF) e lê o histórico; a saída e o detalhe não trazem partido nem número.
guardarNova('organizacao_candidatura_ajustar', await chamar(db, admNova, 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [camp.bruno, { cargo: 'depest', ufs: ['SP'] }]))
guardarNova('historico_listar frente-admin depois do ajuste', await chamar(db, admNova, 'select multiplica.historico_listar($1) r'))
guardarNova('candidatura c2 historico_listar depois do ajuste', await chamar(db, { id: camp.bruno, usuario: admNova.usuario }, 'select multiplica.historico_listar($1) r'))
guardarNova('organizacao_resumo frente-admin (onda A5)', await chamar(db, admNova, 'select multiplica.organizacao_resumo($1) r'))
let limpasNovas = 0
for (const [nome, s] of novas) {
  const a = partidoNoJson(s)
  if (!a.length) limpasNovas++
  p.ok('Frente: sem partido nas saídas novas', a.length === 0, `${nome}: ${a.join(', ')}`)
}
console.log(`saídas novas varridas: ${novas.length}; sem partido: ${limpasNovas}`)
// Contraprova: a candidatura c2 aberta pelo Partido mostra o partido no inicio.
const partNova = await acessoDe(db, 'partido-admin@example.com')
const inicioPart = await chamar(db, { id: camp.bruno, usuario: partNova.usuario }, 'select multiplica.inicio($1) r')
p.ok('contraprova', partidoNoJson(inicioPart).length > 0, `c2 aberta pelo Partido mostra o partido no inicio (${partidoNoJson(inicioPart).slice(0, 3).join(', ')})`)
const ajustesPart = await chamar(db, { id: camp.bruno, usuario: partNova.usuario }, 'select multiplica.campanha_abrir($1) r')
p.ok('contraprova', partidoNoJson(ajustesPart).length > 0, `c2 aberta pelo Partido mostra partido e número em campanha_abrir (${partidoNoJson(ajustesPart).slice(0, 3).join(', ')})`)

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
const c2Partido = (await q(`select multiplica.apresentacao(null, (select id from multiplica.organizacao where slug = 'partido-exemplo-a'), $1) r`, [camp.bruno]))[0].r
p.ok('contraprova', c2Partido.candidatura?.partido?.sigla === 'PEXA' && c2Partido.candidatura?.numero === '97123', 'c2 pelo Partido mostra sigla e número')

process.exit(p.imprimir('Prova 6: Frente') ? 1 : 0)
