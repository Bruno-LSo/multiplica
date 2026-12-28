// Prova 33 (onda B3): perfil com nome repetido, pedidos de acesso no Início, limites do perfil em meus_acessos, palavras
// reservadas e a população de Boa Esperança do Norte.
// O banco nasce como o de produção: 50 migrações, a lista antiga de palavras e a população em 0. Depois recebe as novas.
// Uso: node t33_fecho.mjs [50]. Com 50, para na migração 50 e mostra os defeitos de antes.
import { readFileSync } from 'node:fs'
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, como, erroDe, novoAcesso } from './base.mjs'

const p = placar()
const CORTE = '202612260000'
const NOVAS = ['404', 'erro', 'exemplo', 'ferramentas', 'fontes', 'integracao', 'publicacao', 'testes']
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f < CORTE)); await aplicar(db, 'cargas')
await db.query('delete from multiplica.palavra_reservada where palavra = any($1)', [NOVAS])
await db.exec(`update multiplica.municipio set populacao = 0 where cod_ibge = '5101837'`)
await aplicar(db, 'exemplo')
if (process.argv[2] !== '50') await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f > CORTE))

const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
const falha = async (promessa) => promessa.then(() => ({}), (e) => ({ cod: e.message, texto: e.detail }))
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), outra = await acessoDe(db, 'coordenacao.c2@example.com')
const org = await acessoDe(db, 'partido-admin@example.com')
const lugar = async (a) => (await q('select campanha_id campanha, organizacao_id organizacao from multiplica.membro where id = $1', [a.id]))[0]
const c1 = (await lugar(coord)).campanha

// ---------- 1. nome de perfil repetido ----------
const dados = (nome) => ({ nome, destinos: [], editar: false })
for (const [onde, a] of [['candidatura', coord], ['organização', org]]) {
  const fixo = (await fn(a, 'perfil_listar($1)')).find((x) => x.fixo).nome
  const id = await fn(a, 'perfil_criar($1, $2)', [dados('Prova Repetida')])
  const outro = await fn(a, 'perfil_criar($1, $2)', [dados('Prova Livre')])
  const n = async () => Number(await um('select count(*) from multiplica.perfil')) + Number(await um('select count(*) from multiplica.auditoria'))
  const antes = await n()
  for (const [caso, promessa] of [['criar com o nome de outro', fn(a, 'perfil_criar($1, $2)', [dados('Prova Repetida')])], ['criar com espaço nas pontas', fn(a, 'perfil_criar($1, $2)', [dados('  Prova Repetida ')])],
    ['criar com o nome de um perfil fixo', fn(a, 'perfil_criar($1, $2)', [dados(fixo)])], ['mudar para o nome de outro', fn(a, 'perfil_mudar($1, $2, $3)', [outro, { nome: 'Prova Repetida' }])]]) {
    const e = await falha(promessa)
    p.ok('perfil repetido', e.cod === 'perfil_repetido' && e.texto === 'Já existe um perfil com este nome. Escolha outro nome.', `${onde}, ${caso}: ${e.cod}`)
  }
  p.ok('perfil repetido', (await n()) === antes, `${onde}: a recusa não grava perfil nem histórico`)
  p.ok('perfil repetido', (await falha(fn(a, 'perfil_mudar($1, $2, $3)', [id, { nome: 'Prova Repetida', editar: true }]))).cod === undefined, `${onde}: gravar o próprio nome de novo é aceito`)
}
p.ok('perfil repetido', !!(await fn(outra, 'perfil_criar($1, $2)', [dados('Prova Repetida')])), 'o mesmo nome em outra candidatura é aceito')
const semPoder = await novoAcesso(db, { campanha: c1 }, { destinos: ['pessoas'], editar: true })
p.ok('perfil repetido', (await falha(fn(semPoder, 'perfil_criar($1, $2)', [dados('Prova Repetida')]))).cod === 'sem_permissao', 'quem não abre a Equipe não descobre se o nome existe')
const chave = { 'x-multiplica-chave': '33333333-3333-4333-8333-333333333333' }
const comChave = (nome) => falha(chamar(db, coord, 'select multiplica.perfil_criar($1, $2) r', [dados(nome)], chave))
p.ok('perfil repetido', (await comChave('Prova Repetida')).cod === 'perfil_repetido' && (await comChave('Prova Corrigida')).cod === undefined, 'a recusa solta a chave: corrigir o nome e enviar de novo grava')

// ---------- 2. pedidos de acesso no Início ----------
await q(`update multiplica.campanha set campos_cadastro = '{email}' where id = $1`, [c1])
const lider = await um(`select id from multiplica.perfil where campanha_id = $1 and tipo = 'lideranca'`, [c1])
await fn(coord, `link_criar($1, 'equipe-inicio', 'equipe', 'Equipe', null, $2)`, [lider])
let i = 0
const pedir = async (municipio) => {
  const r = await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.convite_cadastrar($1, $2) r', ['equipe-inicio', { nome: `Pedido Numero ${'abcdefgh'[i]}a`, email: `pedido.${i}@example.com`, celular: `1190000330${i}`, pais: 'BR', municipio, consentimentos: { cadastro: true } }])).rows[0].r, `198.18.3.${++i}`)
  if (!r.ok) throw new Error(JSON.stringify(r))
}
const TODOS = ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes']
const regiao = await um(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Capital'`, [c1])
const pessoa = await um('select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 and removido_em is null order by seq limit 1', [c1])
const acessos = [['Acesso total', coord, true], ['Liderança', await acessoDe(db, 'lideranca1.c1@example.com'), false],
  ['perfil com Equipe, sem editar', await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'equipe'] }), true],
  ['perfil sem Equipe', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS.filter((d) => d !== 'equipe'), ver: true, editar: true }), false],
  ['perfil preso à região Capital', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, preso: true }, { regiao }), true],
  ['perfil preso à própria rede', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, so_rede: true }, { pessoa }), true],
  ['outra candidatura', outra, true]]
const doInicio = async (a) => (await fn(a, 'inicio($1)')).acoes
const acao = async (a) => (await doInicio(a)).find((x) => x.chave === 'pedidos_acesso')
p.ok('pedidos no Início', (await acao(coord)) === undefined, 'sem pedido, a tarefa não aparece')
await pedir('3550308')
const um1 = await acao(coord)
p.ok('pedidos no Início', um1?.texto === '1 pedido de acesso à equipe espera resposta.' && um1.valor === 1 && um1.destino === 'equipe', `1 pedido: ${JSON.stringify(um1)}`)
await pedir('3550308'); await pedir('3509502')
p.ok('pedidos no Início', (await acao(coord))?.texto === '3 pedidos de acesso à equipe esperam resposta.', '3 pedidos: o texto no plural')
for (const [nome, a, abre] of acessos) {
  const x = await acao(a)
  const lista = abre ? (await fn(a, 'equipe_pedido_listar($1)')).total : null, cartao = (await fn(a, 'gestao_resumo($1)')).equipe?.pedidos
  p.ok('pedidos no Início', (x?.valor ?? 0) === (lista ?? 0) && (x?.valor ?? 0) === (cartao ?? 0), `${nome}: Início ${x?.valor}, lista ${lista}, cartão ${cartao}`)
}
p.ok('pedidos no Início', (await acao(acessos[4][1]))?.valor === 2, 'preso à Capital: conta só os 2 pedidos da Capital')
const ordem = (await doInicio(coord)).map((x) => x.chave)
p.ok('pedidos no Início', ordem.length <= 3 && ordem.indexOf('pedidos_acesso') === (ordem.includes('pedidos_abertos') ? 1 : 0), `até 3 tarefas; só o pedido de exclusão vem antes (${ordem})`)
// 1.234 pedidos: 1 por pessoa da rede, para o ponto de milhar
await q(`insert into multiplica.pedido_acesso (campanha_id, pessoa_id, link_slug, perfil_id) select campanha_id, id, 'equipe-inicio', $2 from multiplica.pessoa where campanha_id = $1 and removido_em is null and papel <> 'candidato' and not exists (select 1 from multiplica.pedido_acesso t where t.pessoa_id = pessoa.id) order by seq limit 1231`, [c1, lider])
const mil = await acao(coord)
p.ok('pedidos no Início', mil?.texto === '1.234 pedidos de acesso à equipe esperam resposta.' && mil.valor === 1234, `ponto de milhar: ${mil?.texto}`)
await q(`update multiplica.pedido_acesso set situacao = 'recusado', decidido_em = now()`)
p.ok('pedidos no Início', (await acao(coord)) === undefined, 'todos decididos: a tarefa sai')

// ---------- 3. limites do perfil em meus_acessos ----------
const meus = (a) => chamar(db, a, 'select multiplica.meus_acessos() r where $1::uuid is not null')
const CAMPOS = ['acesso', 'tipo', 'campanha_id', 'organizacao_id', 'via_organizacao', 'nome', 'cargo', 'perfil', 'perfil_tipo', 'dado_pessoal', 'editar', 'destinos']
for (const [nome, a] of [...acessos, ['organização', org], ['perfil com financeiro', await novoAcesso(db, { campanha: c1 }, { destinos: ['gastos'], financeiro: true })]]) {
  const linhas = await meus(a), ruins = []
  for (const l of linhas) {
    // segundo caminho: o contexto que o banco usa para decidir
    const ctx = await como(db, 'postgres', a.usuario, async (tx) => (await tx.query('select (c).so_rede, (c).preso_regiao, (c).financeiro, (c).editar, (c).ver_dados from (select multiplica.acesso_contexto($1) c) x', [l.acesso])).rows[0])
    if (l.so_propria_rede !== ctx.so_rede || l.preso_a_regiao !== ctx.preso_regiao || ('financeiro' in l) !== ctx.financeiro || (l.financeiro ?? false) !== ctx.financeiro || l.editar !== ctx.editar || l.dado_pessoal !== ctx.ver_dados) ruins.push(l.nome)
    if (!CAMPOS.every((k) => k in l)) ruins.push(`${l.nome}: falta campo antigo`)
  }
  p.ok('meus_acessos', linhas.length > 0 && !ruins.length, `${nome}: ${linhas.length} acessos iguais ao contexto do banco (${ruins})`)
}
p.ok('meus_acessos', (await meus(org)).some((l) => l.via_organizacao && l.financeiro === true && l.preso_a_regiao === false), 'pela organização, o acesso não é preso e diz o financeiro')

// ---------- 4. palavras reservadas ----------
const daCarga = [...readFileSync(new URL('../cargas/0200_referencia.sql', import.meta.url), 'utf8').match(/insert into multiplica\.palavra_reservada[^;]*;/)[0].matchAll(/\('([^']+)'\)/g)].map((m) => m[1]).sort()
const doBanco = (await q('select palavra from multiplica.palavra_reservada')).map((r) => r.palavra).sort()
p.ok('palavras reservadas', JSON.stringify(doBanco) === JSON.stringify(daCarga) && doBanco.length === 50, `o banco de produção chega à mesma lista da carga: ${doBanco.length} e ${daCarga.length}`)
const plat = await um(`select multiplica.plataforma_iniciar('Plataforma da Prova', 'plataforma.prova@example.com')`) && await um(`update multiplica.conta set trocar_senha = false where email = 'plataforma.prova@example.com' returning id`)
const camp = { nome: 'Candidatura da Prova', nome_urna: 'Prova', cargo: 'depest', ufs: ['SP'], numero: '45999' }
for (const w of NOVAS) {
  const livre = await como(db, 'anon', coord.usuario, async (tx) => (await tx.query('select multiplica.slug_livre($1) r', [w])).rows[0].r)
  const link = await erroDe(fn(coord, `link_criar($1, $2, 'nomeado', 'Prova')`, [w]))
  const maiusc = await erroDe(fn(coord, `link_criar($1, $2, 'nomeado', 'Prova')`, [` ${w.toUpperCase()} `]))
  const cand = await erroDe(fn(org, `organizacao_candidatura_criar($1, $2, 'Lia Prova Exemplo', 'lia.prova@example.com')`, [{ ...camp, slug: w }]))
  const orga = await erroDe(como(db, 'anon', plat, (tx) => tx.query(`select multiplica.plataforma_organizacao_criar($1, 'Bia Prova Exemplo', 'bia.prova@example.com')`, [{ tipo: 'frente', nome: 'Frente da Prova', slug: w }])))
  const direto = []
  for (const t of ['link', 'campanha', 'organizacao']) direto.push(await erroDe(q(`update multiplica.${t} set slug = $1 where slug = (select slug from multiplica.${t} limit 1)`, [w])))
  const nasce = await um('select multiplica.slug_disponivel(multiplica.slug_de_nome($1))', [w])
  const todos = [link, maiusc, cand, orga, ...direto]
  p.ok('palavras reservadas', livre.livre === false && livre.motivo === 'slug_reservado' && todos.every((e) => e === 'slug_reservado') && nasce === `${w}-2`, `${w}: slug_livre ${livre.motivo}; ${todos}; do nome nasce ${nasce}`)
}

// ---------- 6. Boa Esperança do Norte: a estimativa do IBGE em uso (cargas/populacao.json) ----------
const POP_BOA = JSON.parse(readFileSync(new URL('../cargas/populacao.json', import.meta.url), 'utf8')).municipios['5101837']
p.ok('município novo', Number(await um(`select populacao from multiplica.municipio where cod_ibge = '5101837'`)) === POP_BOA && Number(await um('select count(*) from multiplica.municipio where coalesce(populacao, 0) = 0')) === 0, 'nenhum dos 5.571 municípios fica com população 0')
const busca = (await como(db, 'anon', null, async (tx) => (await tx.query(`select multiplica.municipios_buscar('boa esperança') r`)).rows[0].r)).municipios
p.ok('município novo', busca.some((m) => m.cod === '5101837' && m.uf === 'MT'), 'a busca do convite acha o município')
process.exit(p.imprimir('Prova 33: fecho do banco (onda B3)') ? 1 : 0)
