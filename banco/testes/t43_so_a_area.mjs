// Prova 43 (onda B6): nenhuma resposta traz pessoa de fora da área de quem pede.
// A área é calculada aqui, sobre as linhas cruas de pessoa (quem indicou quem e a cidade), sem as funções do banco.
// Cada função de leitura é chamada por perfil, a ficha e a árvore pessoa por pessoa, e a resposta inteira é varrida: id,
// link pessoal, celular, e-mail e nome completo de quem está fora. A volta da 64 prova que a varredura acha o defeito antigo.
// O Histórico (onda B7) entra com ações que citam pessoa de fora; a volta da 65 prova que a varredura acha o defeito nele.
import { bancoCompleto, aplicar, placar, acessoDe, chamar, novoAcesso } from './base.mjs'

const db = await bancoCompleto({ exemplo: true }), p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const fn = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const c1 = (await q('select campanha_id c from multiplica.membro where id = $1', [coord.id]))[0].c
const pessoaDoLider = (await q('select pessoa_id p from multiplica.membro where id = $1', [lider.id]))[0].p
const regiao = (await q(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1]))[0].id
const daRegiao = new Set((await q('select multiplica.regiao_municipios($1) m', [regiao])).map((x) => x.m))
const partido = await acessoDe(db, 'partido-admin@example.com')
const daOrg = (await q(`select v.campanha_id c from multiplica.organizacao_campanha v join multiplica.membro m on m.organizacao_id = v.organizacao_id where m.id = $1 and v.situacao = 'ativa' limit 1`, [partido.id]))[0].c

const gente = await q(`select p.id, p.indicado_por pai, p.campanha_id c, p.municipio_cod m, p.nome, p.celular_e164 cel, p.email, p.papel, p.removido_em is not null fora, l.slug, p.nivel
  from multiplica.pessoa p left join multiplica.link l on l.dono_pessoa = p.id and l.tipo = 'pessoal'`)
const porId = new Map(gente.map((x) => [x.id, x]))
const acima = (x) => { const r = []; for (let y = porId.get(x.pai); y; y = porId.get(y.pai)) r.push(y); return r }
// a pessoa ligada ao acesso preso à região mora fora dela: é o caso em que o próprio cadastro fica à vista
const deFora = gente.find((x) => x.c === c1 && !x.fora && !daRegiao.has(x.m) && x.nivel >= 2)
const destinos = ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'planilhas', 'historico', 'ajustes', 'simular']
const PERFIS = [
  ['Liderança', lider, (x) => x.id === pessoaDoLider || acima(x).some((y) => y.id === pessoaDoLider)],
  ['preso à região', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, editar: true, preso: true }, { regiao }), (x) => daRegiao.has(x.m)],
  ['preso à região, com pessoa de fora', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, preso: true }, { regiao, pessoa: deFora.id }), (x) => daRegiao.has(x.m) || x.id === deFora.id],
  ['só a própria rede, perfil criado', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, so_rede: true }, { pessoa: pessoaDoLider }), (x) => x.id === pessoaDoLider || acima(x).some((y) => y.id === pessoaDoLider)],
  ['sem dado pessoal', await novoAcesso(db, { campanha: c1 }, { destinos }), () => true],
  ['Consulta', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true }), () => true],
  ['Partido na candidatura', { id: daOrg, usuario: partido.usuario }, () => true],
]
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g
const FUNCOES = [['inicio($1)'], ['pessoas_listar($1, $2, 1)', [{}]], ['liderancas_listar($1, $2, 1)', [{}]], ['rede_abrir($1)'], ['rede_abrir($1, null, $2, true)', [{}]], ['rede_de_fora($1, null, $2)', [{}]], [`planilha($1, 'pessoas')`],
  [`planilha($1, 'liderancas')`], [`planilha_pagina($1, 'pessoas')`], [`planilha_pagina($1, 'liderancas')`], ['link_listar($1)'], ['mapa_dados($1)'], ['regiao_listar($1)'], ['meta_listar($1)'], ['equipe_listar($1)'],
  ['equipe_pedido_listar($1)'], ['titular_listar($1)'], ['gestao_resumo($1)'], ['planilhas_contar($1)'], ['campanha_abrir($1)'], ['aliado_listar($1)'], ['cenario_listar($1)'], ['historico_listar($1)'], [`planilha($1, 'historico')`]]

let comDeFora = true
async function varrer(a, naArea) {
  const c = a.id === daOrg ? daOrg : c1
  const dentro = gente.filter((x) => x.c === c && naArea(x)), ids = new Set(dentro.map((x) => x.id)), fora = gente.filter((x) => !ids.has(x.id))
  const idsFora = new Set(fora.map((x) => x.id)), textos = (x) => [x.slug, x.cel, x.email, x.nome].filter(Boolean)
  // Texto que só existe em quem está fora: o exemplo repete celular, e-mail e nome entre pessoas, e o repetido não prova nada.
  // O nome de quem concorre é o da candidatura, que todo perfil lê.
  const deDentro = new Set(dentro.flatMap(textos)), concorre = new Set(gente.filter((x) => x.papel === 'candidato').map((x) => x.nome))
  const marcas = new Set(fora.flatMap(textos).filter((k) => !deDentro.has(k) && !concorre.has(k)))
  const vazou = new Map(), abertas = new Set()
  let amostra = ''
  const valores = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(valores) : [])
  const olhar = (nome, r) => {
    const achou = valores(r).filter((v) => marcas.has(v) || (v.match(UUID) || []).some((i) => idsFora.has(i)))
    if (achou.length) { vazou.set(nome, (vazou.get(nome) || 0) + achou.length); amostra ||= `${nome}: ${achou[0]}` }
  }
  for (const [f, args] of FUNCOES) {
    try { const r = await fn(a, f, args); abertas.add(f); olhar(f.includes("'historico'") ? 'planilha do histórico' : f.split('(')[0], r) } catch (e) { if (e.message !== 'sem_permissao') throw e }
  }
  // a ficha e a árvore: quem está no topo da área, quem tem alguém de fora logo acima e mais 60
  const vivas = dentro.filter((x) => !x.fora), beira = vivas.filter((x) => x.pai && idsFora.has(x.pai))
  const alvos = [...new Set([...beira.slice(0, 60), ...vivas.filter((_, i) => i % Math.ceil(vivas.length / 60) === 0)])]
  const fichas = new Map()
  for (const x of alvos) {
    const r = await fn(a, 'pessoa_abrir($1, $2)', [x.id]); fichas.set(x.id, r); olhar('pessoa_abrir', r)
    try { olhar('rede_abrir', await fn(a, 'rede_abrir($1, $2)', [x.id])); if (comDeFora) olhar('rede_de_fora', await fn(a, 'rede_de_fora($1, $2)', [x.id])) } catch (e) { if (e.message !== 'sem_permissao') throw e }
  }
  // a ação em volume não vale para a própria pessoa do acesso
  const outras = alvos.map((x) => x.id).filter((i) => i !== pessoaDoLider && i !== deFora.id)
  try { olhar('pessoa_acao', await fn(a, `pessoa_acao($1, $2, 'baixar_planilha')`, [outras])) } catch (e) { if (e.message !== 'sem_permissao') throw e }
  return { vazou, amostra, abertas, fichas, alvos, beira, ids, fora }
}

// cada perfil restrito que abre o Histórico tem ações que citam 1 pessoa de dentro e 1 de fora: a pessoa saiu da área depois
const RESTRITOS = PERFIS.slice(1, 4)
for (const [, a, naArea] of RESTRITOS) {
  const vivas = gente.filter((x) => x.c === c1 && !x.fora && x.papel !== 'candidato' && x.slug), dentro = vivas.find((x) => naArea(x)), sairam = vivas.filter((x) => !naArea(x)).slice(-3)
  const linha = (acao, tipo, alvo, detalhe) => q(`insert into multiplica.auditoria (membro, campanha_id, acao, alvo_tipo, alvo_id, detalhe) values ($1, $2, $3, $4, $5, $6)`, [a.id, c1, acao, tipo, alvo, detalhe])
  for (const f of sairam) {
    await linha('pessoa_registrar_contato', 'pessoa', null, { pessoas: [dentro.id, f.id], afetadas: 2 })
    await linha('pessoa_trocar_indicador', 'pessoa', f.id, { de: dentro.id, para: f.id })
    await linha('link_mudar', 'link', f.slug, { antes: { dono: f.id, rotulo: f.nome }, depois: { dono: dentro.id } })
    await linha('planilha', 'planilha', 'pessoas', { filtro: { link: f.slug, texto: f.nome, sub_rede_de: f.id }, linhas: 1 })
  }
}

for (const [quem, a, naArea] of PERFIS) {
  const { vazou, amostra, abertas, fichas, alvos, beira, ids, fora } = await varrer(a, naArea)
  p.ok('perfil com alcance', abertas.size >= 5 && alvos.length > 0, `${quem}: ${abertas.size} funções, ${alvos.length} fichas`)
  p.ok('nada de fora', vazou.size === 0, `${quem}: ${[...vazou].map(([f, n]) => `${f} ${n}`).join(', ')} ${amostra}`)
  console.log(`  ${quem}: ${abertas.size} leituras, ${alvos.length} fichas, ${beira.length} pessoas com quem trouxe de fora, ${fora.length} pessoas fora da área`)
  for (const x of alvos) {
    // o caminho certo, contado daqui: sobe de 1 em 1 e para na 1ª pessoa de fora
    const espera = []; for (const y of acima(x)) { if (!ids.has(y.id)) break; espera.unshift(y.id) }
    const r = fichas.get(x.id), caminho = (r.trilha || []).map((t) => t.id)
    p.ok('caminho sem furo', caminho.join() === espera.join(), `${quem}, ${x.id}: ${caminho.length} e ${espera.length}`)
    p.ok('quem trouxe', (r.indicado_por || null) === (ids.has(x.pai) ? x.pai : null), `${quem}, ${x.id}`)
  }
}
// quem vê a rede inteira recebe o mesmo de antes
const comum = async () => JSON.stringify([await fn(coord, 'inicio($1)'), await fn(coord, 'pessoas_listar($1, $2, 1)', [{}]), await fn(coord, 'liderancas_listar($1, $2, 1)', [{}]), await fn(coord, 'pessoa_abrir($1, $2)', [deFora.id]),
  await fn(coord, 'rede_abrir($1, $2)', [deFora.id]), await fn(coord, 'equipe_listar($1)'), await fn(coord, `historico_listar($1, '{"acao": "link_mudar"}')`)])
const depois = await comum()
// as fontes do perfil preso à região: só as da área, com o número da própria lista
const h = await fn(PERFIS[1][1], 'inicio($1)')
for (const f of h.fontes || []) p.ok('fontes', daRegiao.has(porId.get(f.pessoa_id).m) && (await fn(PERFIS[1][1], 'pessoas_listar($1, $2, 1)', [f.filtro])).total === f.novos_14d, `${f.pessoa_id}: ${f.novos_14d}`)

// a volta segue a ordem: a 66 sai antes, porque ela usa as peças da 64
await aplicar(db, 'voltas', ['202612310900_quem_veio_de_fora.sql'])
FUNCOES.splice(FUNCOES.findIndex(([f]) => f.startsWith('rede_de_fora')), 1); comDeFora = false
// sem a 65, a varredura acha o defeito do Histórico, e só ele
await aplicar(db, 'voltas', ['202612300900_historico_so_a_area.sql'])
for (const [quem, a, naArea] of RESTRITOS) {
  const { vazou } = await varrer(a, naArea)
  p.ok('a varredura acha o defeito', [...vazou.keys()].sort().join() === 'historico_listar,planilha do histórico', `${quem}: ${[...vazou.keys()]}`)
  console.log(`  antes da 65, ${quem}: ${[...vazou].map(([f, n]) => `${f} ${n}`).join(', ')}`)
}
// sem a 64, a mesma varredura acha o vazamento
await aplicar(db, 'voltas', ['202612290900_so_a_propria_area.sql'])
for (const [i, espera] of [[0, ['pessoa_abrir', 'rede_abrir']], [1, ['inicio', 'liderancas_listar', 'pessoa_abrir', 'pessoa_acao', 'pessoas_listar', 'planilha', 'planilha_pagina', 'rede_abrir']]]) {
  const { vazou } = await varrer(PERFIS[i][1], PERFIS[i][2])
  p.ok('a varredura acha o defeito', espera.every((f) => vazou.has(f)), `${PERFIS[i][0]}: ${[...vazou.keys()].sort()}`)
  console.log(`  antes da 64, ${PERFIS[i][0]}: ${[...vazou].map(([f, n]) => `${f} ${n}`).join(', ')}`)
}
p.ok('rede inteira igual', (await comum()) === depois, 'Acesso total: as mesmas respostas antes e depois da 64 e da 65')
process.exit(p.imprimir('Prova 43: a resposta para na área de quem pede') ? 1 : 0)
