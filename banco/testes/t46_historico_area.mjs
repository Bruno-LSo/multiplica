// Prova 46 (onda B7): o Histórico do perfil restrito diz a ação e não diz quem está fora da área dele.
// 1. Pelo uso: o perfil preso à região age sobre pessoas da região, 1 delas muda de cidade e as outras ficam.
// 2. Por tipo de ação: 1 linha de cada ação que cita pessoa, com quem está dentro e com quem está fora. A resposta certa é
//    montada aqui, trocando os textos à mão, e comparada inteira.
// 3. Quem vê a rede inteira, quem não vê dado pessoal e a organização recebem o mesmo de antes da migração 65.
import { bancoCompleto, aplicar, placar, acessoDe, chamar, novoAcesso } from './base.mjs'

const FORA = 'Pessoa de fora da sua área', M65 = ['202612300900_historico_so_a_area.sql']
const db = await bancoCompleto({ exemplo: true }), p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const fn = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const igual = (x, y) => JSON.stringify(ordenar(x)) === JSON.stringify(ordenar(y))
const ordenar = (v) => (Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])])) : v)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), partido = await acessoDe(db, 'partido-admin@example.com')
const lider = await acessoDe(db, 'lideranca1.c1@example.com')
const c1 = (await q('select campanha_id c from multiplica.membro where id = $1', [coord.id]))[0].c
const pessoaDoLider = (await q('select pessoa_id p from multiplica.membro where id = $1', [lider.id]))[0].p
const regiao = (await q(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1]))[0].id
const daRegiao = new Set((await q('select multiplica.regiao_municipios($1) m', [regiao])).map((x) => x.m))
const destinos = ['inicio', 'pessoas', 'mapa', 'convites', 'planilhas', 'historico']
const preso = await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, editar: true, preso: true }, { regiao })
const daRede = await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, editar: true, so_rede: true }, { pessoa: pessoaDoLider })
const semNome = await novoAcesso(db, { campanha: c1 }, { destinos, preso: true }, { regiao })
const gente = await q(`select p.id, p.indicado_por pai, p.municipio_cod m, p.nome, l.slug from multiplica.pessoa p join multiplica.link l on l.dono_pessoa = p.id and l.tipo = 'pessoal'
  where p.campanha_id = $1 and p.removido_em is null and p.papel <> 'candidato' order by p.nivel desc, p.id`, [c1])
const pai = new Map(gente.map((x) => [x.id, x.pai]))
const abaixo = (x) => { for (let y = x.id; y; y = pai.get(y)) if (y === pessoaDoLider) return true; return false }

/* ---------- 1. pelo uso ---------- */
const [a, b] = gente.filter((x) => daRegiao.has(x.m) && !gente.some((y) => y.pai === x.id))
const longe = gente.find((x) => !daRegiao.has(x.m)).m
await fn(preso, `pessoa_acao($1, $2, 'registrar_contato', '{"tipo": "ligacao", "resultado": "respondeu"}')`, [[a.id, b.id]])
await fn(preso, `pessoa_acao($1, $2, 'marcar_confirmado')`, [[a.id]])
await fn(preso, `planilha($1, 'pessoas', $2)`, [{ link: a.slug, texto: a.nome }])
const lista = async (x) => (await fn(x, 'historico_listar($1)'))
const antes = await lista(preso)
p.ok('pelo uso', antes.total === 3 && JSON.stringify(antes).includes(a.id) && !JSON.stringify(antes).includes(FORA) && antes.linhas.every((l) => !('fora_da_area' in l)), 'com todos na região, a linha traz o identificador')
await q('update multiplica.pessoa set municipio_cod = $2 where id = $1', [a.id, longe])
const depois = await lista(preso), txt = JSON.stringify(depois)
p.ok('pelo uso', depois.total === 3 && depois.linhas.length === 3 && depois.linhas.every((l, i) => l.acao === antes.linhas[i].acao && l.quando === antes.linhas[i].quando), 'as 3 linhas continuam, na mesma ordem')
for (const [o, v] of [['identificador', a.id], ['endereço', a.slug], ['nome', a.nome]]) p.ok('pelo uso', !txt.includes(v), `${o} de quem saiu não aparece`)
const contato = depois.linhas.find((l) => l.acao === 'pessoa_registrar_contato')
p.ok('pelo uso', igual([...contato.detalhe.pessoas].sort(), [b.id, FORA].sort()) && contato.fora_da_area === 1, `quem ficou continua: ${JSON.stringify(contato.detalhe.pessoas)}`)
p.ok('pelo uso', JSON.stringify((await lista(coord)).linhas.filter((l) => l.quando === contato.quando)).includes(a.id), 'o Acesso total continua a ver')
await q('update multiplica.pessoa set municipio_cod = $2 where id = $1', [a.id, a.m])
p.ok('pelo uso', igual(await lista(preso), antes), 'a pessoa que volta à região volta a aparecer: a trilha não mudou')

/* ---------- 2. por tipo de ação ---------- */
const gravar = (x, acao, tipo, alvo, detalhe) => q(`insert into multiplica.auditoria (membro, campanha_id, acao, alvo_tipo, alvo_id, detalhe) values ($1, $2, $3, $4, $5, $6) returning id`, [x.id, c1, acao, tipo, alvo, detalhe])
const OUTRO = '11111111-2222-4333-8444-555555555555' // identificador que não é de pessoa
// [ação, tipo, alvo, detalhe] com d (dentro) e f, g (fora): o que o banco grava
const ACOES = (d, f, g) => [
  ['pessoa_registrar_contato', 'pessoa', null, { pessoas: [d.id, f.id, g.id], afetadas: 3, valor: { tipo: 'visita' } }],
  ['pessoa_mudar_papel', 'pessoa', null, { pessoas: [d.id], afetadas: 1 }],
  ['pessoa_trocar_indicador', 'pessoa', f.id, { de: d.id, para: g.id, afetadas: 4 }],
  ['pessoa_trocar_indicador', 'pessoa', d.id, { de: d.id, para: d.id }],
  ['titular_atender', 'pedido_titular', OUTRO, { tipo: 'excluir', pessoa: f.id }],
  ['equipe_pedido_aprovar', 'pedido_acesso', OUTRO, { pessoa: f.id, perfil: OUTRO, membro: OUTRO }],
  ['equipe_mudar', 'membro', OUTRO, { pessoa: f.id.toUpperCase() }],
  ['gasto_incluir', 'gasto', OUTRO, { pessoa: f.id, valor_combinado: 80.5, lancado_spce: false }],
  ['meta_gravar', 'meta', OUTRO, { alvo_tipo: 'pessoa', alvo_id: f.id, pessoas: 20, antes: null }],
  ['link_desativar', 'link', f.slug, {}],
  ['link_mudar', 'link', f.slug, { antes: { dono: f.id, rotulo: `Convite de ${f.nome}` }, depois: { dono: f.id, rotulo: 'Feira' } }],
  ['link_mudar', 'link', d.slug, { antes: { dono: f.id, rotulo: 'Antigo' }, depois: { dono: d.id } }],
  ['link_desativar', 'link', d.slug, {}],
  ['planilha', 'planilha', 'pessoas', { filtro: { link: f.slug, sub_rede_de: f.id, fonte: g.id, uf: 'SP' }, linhas: 7 }],
  ['planilha', 'planilha', 'pessoas', { filtro: { texto: f.nome }, linhas: 1 }],
  ['planilha', 'planilha', 'pessoas', { filtro: { link: d.slug }, linhas: 1 }],
  ['planilha', 'planilha', 'historico', { filtro: {}, linhas: 9 }],
  ['equipe_mudar', 'membro', OUTRO, { nota: `de ${f.id} para ${d.id}, em 2 vezes` }], // o identificador no meio de um texto
]
// a resposta certa, escrita por outro caminho: [alvo, detalhe, quantas fora], na mesma ordem
const CERTO = (d) => [
  [null, { pessoas: [d.id, FORA, FORA], afetadas: 3, valor: { tipo: 'visita' } }, 2],
  [null, { pessoas: [d.id], afetadas: 1 }],
  [FORA, { de: d.id, para: FORA, afetadas: 4 }, 2],
  [d.id, { de: d.id, para: d.id }],
  [OUTRO, { tipo: 'excluir', pessoa: FORA }, 1],
  [OUTRO, { pessoa: FORA, perfil: OUTRO, membro: OUTRO }, 1],
  [OUTRO, { pessoa: FORA }, 1],
  [OUTRO, { alvo_tipo: 'pessoa', alvo_id: FORA, pessoas: 20, antes: null }, 1],
  [FORA, {}, 1],
  [FORA, { antes: { dono: FORA, rotulo: FORA }, depois: { dono: FORA, rotulo: FORA } }, 1],
  [FORA, { antes: { dono: FORA, rotulo: FORA }, depois: { dono: d.id } }, 1],
  [d.slug, {}],
  ['pessoas', { filtro: { link: FORA, sub_rede_de: FORA, fonte: FORA, uf: 'SP' }, linhas: 7 }, 2],
  ['pessoas', { filtro: { texto: '[busca]' }, linhas: 1 }],
  ['pessoas', { filtro: { link: d.slug }, linhas: 1 }],
  ['historico', { filtro: {}, linhas: 9 }],
  [OUTRO, { nota: `de ${FORA} para ${d.id}, em 2 vezes` }, 1],
]
for (const [quem, x, naArea] of [['preso à região', preso, (y) => daRegiao.has(y.m)], ['só a própria rede', daRede, abaixo]]) {
  const d = gente.find((y) => naArea(y) && y.id !== pessoaDoLider), [f, g] = gente.filter((y) => !naArea(y)), todas = ACOES(d, f, g), certo = CERTO(d)
  const feitas = todas.filter((l) => l[1] !== 'gasto') // o gasto não aparece a quem não tem a permissão financeira (onda B9)
  const base = (await lista(x)).total
  for (const l of todas) await gravar(x, ...l)
  for (const [saida, r] of [['historico_listar', await lista(x)], ['planilha', await fn(x, `planilha($1, 'historico')`)]]) {
    const linhas = r.linhas.slice(0, feitas.length).reverse()
    p.ok('nenhuma linha some, salvo a de gasto', todas.length === feitas.length + 1 && r.total === base + feitas.length, `${quem}, ${saida}: ${r.total}`)
    for (const [i, [alvo, detalhe, n]] of certo.entries()) {
      const l = linhas[i]
      p.ok('por tipo de ação', l.acao === feitas[i][0] && l.alvo_id === alvo && igual(l.detalhe, detalhe) && l.fora_da_area === n, `${quem}, ${saida}, ${feitas[i][0]}: ${JSON.stringify(l)}`)
    }
    p.ok('quem fez continua', linhas.every((l) => l.quem && l.nome), `${quem}, ${saida}`)
  }
  // o filtro e a contagem são os de sempre
  p.ok('filtro', (await fn(x, `historico_listar($1, '{"alvo_tipo": "link"}')`)).total === feitas.filter((l) => l[1] === 'link').length, quem)
}

/* ---------- 3. os outros perfis ---------- */
await gravar(semNome, 'pessoa_registrar_contato', 'pessoa', null, { pessoas: [gente.find((y) => !daRegiao.has(y.m)).id] })
const outros = async () => { const r = []; for (const x of [coord, semNome, partido]) r.push(await lista(x)); return r }
const com = await outros()
p.ok('sem dado pessoal', com[1].total === 1 && Object.keys(com[1].linhas[0]).sort().join() === 'acao,alvo_tipo,completo,quando', JSON.stringify(com[1].linhas[0]))
await aplicar(db, 'voltas', M65)
p.ok('rede inteira igual', igual(await outros(), com), 'Acesso total, sem dado pessoal e organização: a mesma resposta antes e depois')
p.ok('o defeito existia', JSON.stringify(await lista(preso)).includes(gente.find((y) => !daRegiao.has(y.m)).id), 'antes da 65, o identificador de fora saía')
await aplicar(db, 'migracoes', M65)
process.exit(p.imprimir('Prova 46: o Histórico para na área de quem pede') ? 1 : 0)
