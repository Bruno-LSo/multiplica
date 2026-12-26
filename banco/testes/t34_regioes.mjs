// Prova 34 (onda B3): regiao_mudar, regiao_municipio_incluir e regiao_municipio_tirar. Permissão por perfil, candidatura
// alheia, caso válido, caso inválido e histórico. Toda recusa deixa as regiões e o histórico como estavam.
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe, novoAcesso } from './base.mjs'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), outra = await acessoDe(db, 'coordenacao.c2@example.com')
const org = await acessoDe(db, 'partido-admin@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id]), c2 = await um('select campanha_id from multiplica.membro where id = $1', [outra.id])
await q(`update multiplica.campanha set ufs = '{SP}' where id = $1`, [c1])
const capital = await um(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Capital'`, [c1])
const alheia = await fn(outra, `regiao_criar($1, 'Alheia', 0)`)
const nova = await fn(coord, `regiao_criar($1, 'Prova', 0, null, '#14B8A6')`)
const foto = async () => JSON.stringify([await q('select * from multiplica.regiao order by id'), await q('select * from multiplica.regiao_municipio order by 1, 2'), await um('select count(*) from multiplica.auditoria')])
const cidades = async (id = nova) => (await q('select municipio_cod c from multiplica.regiao_municipio where regiao_id = $1 order by 1', [id])).map((x) => x.c)
const ultima = async () => (await q('select a.acao, a.alvo_tipo, a.alvo_id, a.membro, a.campanha_id, a.detalhe from multiplica.auditoria a order by a.id desc limit 1'))[0]

// as 3 chamadas, sempre sobre a região pedida
const CHAMADAS = { regiao_mudar: (a, r) => fn(a, 'regiao_mudar($1, $2, $3)', [r, { nome: 'Outro nome' }]),
  regiao_municipio_incluir: (a, r) => fn(a, 'regiao_municipio_incluir($1, $2, $3)', [r, ['3509502']]), regiao_municipio_tirar: (a, r) => fn(a, 'regiao_municipio_tirar($1, $2, $3)', [r, ['3550308']]) }

// ---------- permissão por perfil e candidatura alheia ----------
const TODOS = ['inicio', 'pessoas', 'mapa', 'convites', 'minha_rede', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes']
const pessoa = await um('select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 and removido_em is null order by seq limit 1', [c1])
const totalSoLe = await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, ver: true })
await q(`update multiplica.perfil set tipo = 'acesso_total' where id = $1`, [totalSoLe.perfil])
const semPoder = [['Liderança', await acessoDe(db, 'lideranca1.c1@example.com')], ['perfil criado com todos os destinos e edição', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, ver: true, editar: true, financeiro: true })],
  ['perfil preso à região', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, editar: true, preso: true }, { regiao: capital })], ['perfil preso à própria rede', await novoAcesso(db, { campanha: c1 }, { destinos: TODOS, editar: true, so_rede: true }, { pessoa })],
  ['Acesso total sem editar', totalSoLe], ['a organização, pelo próprio acesso', org], ['acesso de outra conta', { id: coord.id, usuario: outra.usuario }]]
for (const [nome, chama] of Object.entries(CHAMADAS)) {
  const antes = await foto()
  for (const [quem, a] of semPoder) { const e = await erroDe(chama(a, capital)); p.ok('permissão', e === 'sem_permissao', `${nome}, ${quem}: ${e}`) }
  const semSessao = await erroDe(como(db, 'anon', null, (tx) => tx.query(nome === 'regiao_mudar' ? `select multiplica.regiao_mudar($1, $2, '{}')` : `select multiplica.${nome}($1, $2, '{3550308}')`, [coord.id, capital])))
  p.ok('permissão', semSessao === 'sessao_invalida', `${nome}, sem sessão: ${semSessao}`)
  for (const [quem, a, r] of [['c1 na região de c2', coord, alheia], ['c2 na região de c1', outra, capital], ['região que não existe', coord, '00000000-0000-4000-8000-000000000000']]) {
    const e = await erroDe(chama(a, r)); p.ok('candidatura alheia', e === 'fora_do_escopo', `${nome}, ${quem}: ${e}`)
  }
  p.ok('recusa não grava', (await foto()) === antes, `${nome}: regiões, municípios e histórico iguais`)
}

// ---------- caso válido e histórico ----------
const confere = async (acao, detalhe, quem = coord) => { const u = await ultima(); return u.acao === acao && u.alvo_tipo === 'regiao' && u.alvo_id === nova && u.membro === quem.id && u.campanha_id === c1 && JSON.stringify(u.detalhe) === JSON.stringify(detalhe) }
await fn(coord, 'regiao_mudar($1, $2, $3)', [nova, { nome: '  Prova Dois ' }])
let r = (await q('select nome, cor, nivel from multiplica.regiao where id = $1', [nova]))[0]
p.ok('caso válido', r.nome === 'Prova Dois' && r.cor === '#14b8a6', `muda só o nome, sem espaço nas pontas: ${JSON.stringify(r)}`)
p.ok('histórico', await confere('regiao_mudar', { nome: '  Prova Dois ' }), 'regiao_mudar grava quem, onde e o que veio')
await fn(coord, 'regiao_mudar($1, $2, $3)', [nova, { cor: '#ABCDEF', nivel: 2 }])
r = (await q('select nome, cor, nivel from multiplica.regiao where id = $1', [nova]))[0]
p.ok('caso válido', r.nome === 'Prova Dois' && r.cor === '#abcdef' && r.nivel === 0, `muda só a cor; o nível não muda por aqui: ${JSON.stringify(r)}`)
const n1 = await fn(coord, 'regiao_municipio_incluir($1, $2, $3)', [nova, ['3550308', '3509502']])
p.ok('caso válido', n1 === 2 && (await cidades()).join() === '3509502,3550308', `inclui 2 municípios: ${n1}`)
p.ok('histórico', await confere('regiao_municipio_incluir', { municipios: ['3550308', '3509502'] }), 'regiao_municipio_incluir grava os municípios')
await fn(coord, 'regiao_municipio_incluir($1, $2, $3, true)', [nova, ['3550308']])
p.ok('caso válido', (await cidades()).length === 2 && (await um(`select excecao from multiplica.regiao_municipio where regiao_id = $1 and municipio_cod = '3550308'`, [nova])) === true, 'incluir de novo não repete: só troca a exceção')
const atual = async () => (await fn(coord, 'regiao_listar($1)')).find((x) => x.id === nova).atual
await fn(coord, 'regiao_municipio_incluir($1, $2, $3)', [nova, ['3550308']])
const lista = async (cods) => { let s = 0; for (const c of cods) s += (await fn(coord, 'pessoas_listar($1, $2)', [{ municipio: c }])).total; return s }
const antesTirar = await atual()
p.ok('caso válido', antesTirar > 0 && antesTirar === await lista(['3550308', '3509502']), `o número da região é a soma dos 2 municípios: ${antesTirar}`)
const n2 = await fn(coord, 'regiao_municipio_tirar($1, $2, $3)', [nova, ['3550308']])
p.ok('caso válido', n2 === 1 && (await cidades()).join() === '3509502' && (await atual()) === await lista(['3509502']), `tira 1 município e o número acompanha: ${n2}`)
p.ok('histórico', await confere('regiao_municipio_tirar', { municipios: ['3550308'] }), 'regiao_municipio_tirar grava os municípios')
p.ok('caso válido', (await fn(coord, 'regiao_municipio_tirar($1, $2, $3)', [nova, ['3550308']])) === 0 && (await cidades(capital)).includes('3550308'), 'tirar o que não está devolve 0 e não mexe em outra região')
const via = (await chamar(db, org, 'select multiplica.meus_acessos() r where $1::uuid is not null')).find((a) => a.acesso === c1 && a.perfil_tipo === 'acesso_total')
await fn({ id: via.acesso, usuario: org.usuario }, 'regiao_mudar($1, $2, $3)', [nova, { nome: 'Pela organização' }])
p.ok('histórico', await confere('regiao_mudar', { nome: 'Pela organização' }, org), 'a organização com Acesso total muda, e o histórico diz que foi ela')
await erroDe(db.query(`update multiplica.auditoria set acao = 'x' where acao = 'regiao_mudar'`)).then((e) => p.ok('histórico', !!e, `o histórico só aceita inclusão: ${e}`))

// ---------- caso inválido ----------
const antes = await foto()
for (const [desc, sql, args, cod] of [['município que não existe', 'regiao_municipio_incluir($1, $2, $3)', [nova, ['9999999']], 'municipio_fora_da_campanha'], ['município de outra UF', 'regiao_municipio_incluir($1, $2, $3)', [nova, ['3304557']], 'municipio_fora_da_campanha'],
  ['1 válido e 1 inválido: nada entra', 'regiao_municipio_incluir($1, $2, $3)', [nova, ['3548500', '3304557']], 'municipio_fora_da_campanha']]) {
  const e = await erroDe(fn(coord, sql, args)); p.ok('caso inválido', e === cod, `${desc}: ${e}`)
}
for (const [d, cod] of [[{ nome: 'x' }, 'regiao_nome_invalido'], [{ nome: '' }, 'regiao_nome_invalido'], [{ nome: 'n'.repeat(61) }, 'regiao_nome_invalido'], [{ cor: 'azul' }, 'regiao_cor_invalida']]) {
  const e = await erroDe(fn(coord, 'regiao_mudar($1, $2, $3)', [nova, d])); p.ok('caso inválido', e === cod, `regiao_mudar com ${JSON.stringify(d).slice(0, 40)}: ${e}`)
}
p.ok('recusa não grava', (await foto()) === antes, 'caso inválido: tudo igual')
process.exit(p.imprimir('Prova 34: regiões') ? 1 : 0)
