// Prova 49 (onda B8): toda pessoa da área aparece 1 vez em Quem trouxe quem, e a soma dos ramos é a do topo e a da Lista.
// A árvore certa é montada aqui, sobre as linhas cruas de pessoa: cada pessoa fica abaixo da mais próxima da área que está
// acima dela. Se essa não é quem a trouxe, ela entra no grupo de quem veio por pessoa de fora (rede_de_fora).
// A prova abre a árvore inteira, ramo a ramo e página a página, em 7 perfis, com 1 pessoa removida no meio de cada caminho.
import { bancoCompleto, placar, acessoDe, chamar, novoAcesso, erroDe, como } from './base.mjs'

const db = await bancoCompleto({ exemplo: true }), p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const fn = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const c1 = (await q('select campanha_id c from multiplica.membro where id = $1', [coord.id]))[0].c
const ligada = (await q('select pessoa_id p from multiplica.membro where id = $1', [lider.id]))[0].p
const regiao = (await q(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1]))[0].id
const daRegiao = new Set((await q('select multiplica.regiao_municipios($1) m', [regiao])).map((x) => x.m))
const ler = () => q(`select id, indicado_por pai, municipio_cod m, papel, situacao, removido_em is not null fora, entrada_em, nome from multiplica.pessoa where campanha_id = $1`, [c1])
let gente = await ler(), porId = new Map(gente.map((x) => [x.id, x]))
let caminhos = new Map() // de quem está logo acima até o topo, guardado: a prova pergunta milhares de vezes
const acima = (x) => { if (!caminhos.has(x.id)) { const pai = porId.get(x.pai); caminhos.set(x.id, pai ? [pai, ...acima(pai)] : []) } return caminhos.get(x.id) }
const abaixo = (id) => gente.filter((x) => !x.fora && acima(x).some((y) => y.id === id))
// sai da rede 1 pessoa da rede da Liderança e 1 da região, as 2 com gente abaixo e com alguém entre elas e o topo
const sai = [gente.filter((x) => !x.fora && acima(x).some((y) => y.id === ligada)).sort((a, b) => abaixo(b.id).length - abaixo(a.id).length)[0],
  gente.filter((x) => !x.fora && daRegiao.has(x.m) && acima(x).length >= 2 && !acima(x).some((y) => y.id === ligada)).sort((a, b) => abaixo(b.id).length - abaixo(a.id).length)[0]]
p.ok('massa', sai.every((x) => x && abaixo(x.id).length > 0), `saem 2 pessoas, com ${sai.map((x) => x && abaixo(x.id).length)} abaixo`)
await q('update multiplica.pessoa set removido_em = now() where id = any ($1)', [sai.map((x) => x.id)])
gente = await ler(); porId = new Map(gente.map((x) => [x.id, x])); caminhos = new Map()

const destinos = ['inicio', 'pessoas', 'mapa']
const deFora = gente.filter((x) => !x.fora && !daRegiao.has(x.m) && x.papel !== 'candidato').sort((a, b) => abaixo(b.id).length - abaixo(a.id).length)[0]
const naRede = (x) => acima(x).some((y) => y.id === ligada)
const PERFIS = [
  ['Acesso total', coord, () => true, null],
  ['Liderança', lider, naRede, ligada],
  ['preso à região', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, preso: true }, { regiao }), (x) => daRegiao.has(x.m), null],
  ['preso à região, com pessoa de fora', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, preso: true }, { regiao, pessoa: deFora.id }), (x) => daRegiao.has(x.m), null],
  ['preso à região, sem dado pessoal', await novoAcesso(db, { campanha: c1 }, { destinos, preso: true }, { regiao }), (x) => daRegiao.has(x.m), null],
  ['só a própria rede, perfil criado', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, so_rede: true }, { pessoa: ligada }), naRede, ligada],
  ['própria rede e região', await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, so_rede: true, preso: true }, { pessoa: ligada, regiao }), (x) => naRede(x) && daRegiao.has(x.m), ligada],
]
const FILTROS = [[{}, () => true], [{ situacao: 'pendente' }, (x) => x.situacao === 'pendente'], [{ papel: 'lideranca' }, (x) => x.papel === 'lideranca']]
const n = (l) => l.reduce((s, d) => s + Number(d.rede) + (d.combina ? 1 : 0), 0)
let paginasLidas = 0

for (const [quem, a, naArea, raiz] of PERFIS) {
  const vivas = gente.filter((x) => !x.fora && naArea(x)), ids = new Set(vivas.map((x) => x.id))
  const visivel = new Set([...ids, ...(raiz ? [raiz] : []), ...(quem.includes('com pessoa de fora') ? [deFora.id] : [])])
  for (const [f, combina] of FILTROS) {
    const contam = new Set(vivas.filter((x) => x.papel !== 'candidato' && combina(x)).map((x) => x.id))
    // o lugar certo de cada pessoa: { acima: a mais próxima da área, ou a raiz; direta: se foi essa que a trouxe }
    const certo = new Map(vivas.map((x) => { const y = acima(x).find((z) => ids.has(z.id) || z.id === raiz); return [x.id, `${y?.id || 'topo'} ${y ? y.id === x.pai : !x.pai}`] }))
    const redes = new Map() // quantas pessoas do filtro cada uma tem abaixo
    for (const x of contam) for (const y of acima(porId.get(x))) redes.set(y.id, (redes.get(y.id) || 0) + 1)
    const vistas = new Map(), ruins = [], idFora = []
    let deForaDaArea = 0, sairam = 0
    const abrir = async (id) => {
      const r = await fn(a, 'rede_abrir($1, $2, $3, $4)', [id, f, !id]), aqui = id || raiz || 'topo', fora = Number(r.fora)
      const linhas = []
      // sem filtro, pergunta em todo ponto; com filtro, só onde há alguém de fora
      const g = fora || !Object.keys(f).length ? await fn(a, 'rede_de_fora($1, $2, $3)', [id, f]) : { total: 0, sairam: 0, maior: 0, ramos: 0, linhas: [] }
      if (Number(g.total) !== fora) ruins.push(`${aqui}: fora ${fora}, grupo ${g.total}`)
      for (let i = 1; linhas.length < Number(g.ramos); i++) {
        const pg = i === 1 ? g : await fn(a, 'rede_de_fora($1, $2, $3, $4)', [id, f, i])
        if (!pg.linhas.length) break
        linhas.push(...pg.linhas); paginasLidas++
      }
      if (n(linhas) !== fora || linhas.length !== Number(g.ramos) || Number(g.maior) !== Math.max(0, ...linhas.map((d) => Number(d.rede)))) ruins.push(`${aqui}: as linhas do grupo somam ${n(linhas)}, e não ${fora}`)
      if (n(r.diretas) + fora !== Number(r.total)) ruins.push(`${aqui}: ramos ${n(r.diretas)}, grupo ${fora}, total ${r.total}`)
      const saiu = n(linhas.filter((d) => { const y = porId.get(porId.get(d.id).pai); return y.fora && naArea(y) }))
      if (saiu !== Number(g.sairam)) ruins.push(`${aqui}: sairam ${g.sairam}, e não ${saiu}`)
      sairam += Number(g.sairam); deForaDaArea += fora - Number(g.sairam)
      for (const [lista, direta] of [[r.diretas, true], [linhas, false]]) for (const d of lista) {
        if (vistas.has(d.id)) ruins.push(`${d.id}: 2 vezes`)
        vistas.set(d.id, `${aqui} ${direta}`)
        if (!ids.has(d.id)) idFora.push(d.id)
        const pai = porId.get(d.id).pai
        if ((d.indicado_por || null) !== (pai && (visivel.has(pai) || (porId.get(pai).fora && naArea(porId.get(pai)))) ? pai : null)) idFora.push(`${d.id}: quem trouxe ${d.indicado_por}`)
        if (d.combina !== contam.has(d.id)) ruins.push(`${d.id}: combina ${d.combina}`)
        if (Number(d.rede) !== (redes.get(d.id) || 0)) ruins.push(`${d.id}: rede ${d.rede}`)
        if (Number(d.rede) > 0) await abrir(d.id)
      }
      return Number(r.total)
    }
    const topo = await abrir(null), lista = Number((await fn(a, 'pessoas_listar($1, $2, 1)', [f])).total), nome = `${quem}, ${JSON.stringify(f)}`
    p.ok('topo, Lista e conta crua', topo === contam.size && lista === contam.size, `${nome}: topo ${topo}, lista ${lista}, crua ${contam.size}`)
    p.ok('cada pessoa 1 vez', [...contam].every((x) => vistas.has(x)) && ruins.length === 0, `${nome}: faltam ${[...contam].filter((x) => !vistas.has(x)).length}; ${ruins.slice(0, 3).join('; ')}`)
    p.ok('cada pessoa no lugar certo', [...vistas].every(([x, onde]) => certo.get(x) === onde), `${nome}: ${[...vistas].filter(([x, onde]) => certo.get(x) !== onde).slice(0, 2)}`)
    p.ok('ninguém de fora identificado', idFora.length === 0, `${nome}: ${idFora.slice(0, 2)}`)
    if (!Object.keys(f).length) {
      console.log(`  ${quem}: ${contam.size} pessoas. Soma dos grupos em todos os níveis (a mesma pessoa conta em cada nível): ${deForaDaArea} por pessoa de fora, ${sairam} por quem saiu da rede`)
      p.ok('o caso existe', quem.includes('região') ? deForaDaArea > 0 : sairam > 0 && deForaDaArea === 0, nome)
    }
  }
}
p.ok('páginas', paginasLidas > 21, `${paginasLidas} páginas de grupo lidas`)

// 60 pessoas soltas a mais no topo: 2 páginas, sem repetir nem pular
const preso = PERFIS[2][1], dentro = gente.find((x) => daRegiao.has(x.m)).m
await q(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod, uf, papel, situacao, indicado_por, entrada_em)
  select $1, 'Pessoa Solta', '+551198765' || lpad(k::text, 4, '0'), $2, (select uf from multiplica.municipio where cod_ibge = $2), 'apoiador', 'pendente', $3, now() from generate_series(1, 60) k`, [c1, dentro, deFora.id])
const raizDele = (await fn(preso, 'rede_abrir($1, null, $2, true)', [{}]))
const onde = Number(raizDele.fora) >= 60 ? null : raizDele.diretas.find((d) => acima(deFora).some((y) => y.id === d.id))?.id ?? null
const p1 = await fn(preso, 'rede_de_fora($1, $2, $3, 1)', [onde, {}])
const todas = [...p1.linhas]
for (let i = 2; i <= Math.ceil(p1.ramos / p1.por_pagina); i++) todas.push(...(await fn(preso, 'rede_de_fora($1, $2, $3, $4)', [onde, {}, i])).linhas)
p.ok('páginas', p1.ramos >= 60 && p1.linhas.length === 50 && new Set(todas.map((x) => x.id)).size === p1.ramos && n(todas) === Number(p1.total), `${p1.ramos} ramos, ${todas.length} linhas`)
p.ok('páginas', (await fn(preso, 'rede_de_fora($1, $2, $3, 99)', [onde, {}])).linhas.length === 0 && (await fn(preso, 'rede_de_fora($1, $2, $3, -1)', [onde, {}])).pagina === 1, 'página além do fim vem vazia; página inválida é a 1ª')

// permissão: a mesma de rede_abrir
p.ok('permissão', await erroDe(fn(preso, 'rede_de_fora($1, $2)', [deFora.id])) === 'fora_do_escopo', 'pessoa de fora da área')
p.ok('permissão', await erroDe(fn(lider, 'rede_de_fora($1, $2)', [gente.find((x) => x.papel === 'candidato').id])) === 'fora_do_escopo', 'pessoa acima da Liderança')
p.ok('permissão', await erroDe(fn(await novoAcesso(db, { campanha: c1 }, { destinos: ['convites'], ver: true }), 'rede_de_fora($1)')) === 'sem_permissao', 'perfil sem a Rede')
p.ok('permissão', await erroDe(fn(PERFIS[4][1], 'rede_de_fora($1, null, $2)', [{ texto: 'maria' }])) === 'sem_permissao', 'busca por nome sem ver dado pessoal')
p.ok('permissão', await erroDe(fn({ id: coord.id, usuario: lider.usuario }, 'rede_de_fora($1)')) === 'sem_permissao', 'acesso de outra conta')
p.ok('permissão', ['sessao_invalida', 'sem_login'].includes(await erroDe(como(db, 'anon', null, (tx) => tx.query('select multiplica.rede_de_fora($1)', [coord.id])))), 'sem sessão')
p.ok('permissão', await erroDe(fn(await acessoDe(db, 'partido-admin@example.com'), 'rede_de_fora($1)')) === 'sem_permissao', 'organização, sem abrir a candidatura')
const semNome = await fn(PERFIS[4][1], 'rede_de_fora($1, $2)', [onde])
p.ok('permissão', semNome.linhas.length > 0 && semNome.linhas.every((l) => !('nome' in l) && !('celular' in l) && !('email' in l)), 'sem dado pessoal, a linha não traz nome, celular nem e-mail')
process.exit(p.imprimir('Prova 49: toda pessoa da área na árvore, 1 vez') ? 1 : 0)
