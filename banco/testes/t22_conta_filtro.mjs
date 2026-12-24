// Prova 22 (onda B1): a conta da rede e o filtro único.
// 1. A candidatura não conta em nenhum número, em nenhuma candidatura; segue como raiz da árvore.
// 2. 7, 14 e 30 dias são dias do calendário de São Paulo, com hoje, e fecham com o gráfico por dia.
// 3. O mesmo filtro dá o mesmo total na Lista, no Mapa, na árvore e na planilha, e na 2ª conta, feita aqui em JavaScript
//    sobre as linhas cruas (sub-rede por indicado_por, sem ltree). 3 acessos: Acesso total, Liderança e preso à região.
// 4. liderancas_listar: ordem de atividade, páginas e números iguais aos de rede_abrir.
// 5. Diretas nunca passam da rede em perfil preso à região.
import { bancoCompleto, placar, acessoDe, chamar, erroDe, novoAcesso } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camps = await q(`select c.id, c.slug, m.id as acesso, m.usuario from multiplica.campanha c
  join multiplica.membro m on m.campanha_id = c.id join multiplica.conta u on u.id = m.usuario and u.email like 'coordenacao.%' order by c.slug`)
const ana = camps.find((c) => c.slug.startsWith('ana'))
const coord = { id: ana.acesso, usuario: ana.usuario }

// Limites do dia: 1 pessoa entra no 1º segundo do 1º dia da janela e outra 1 segundo antes, para 7 e 14 dias.
const cand = (await q(`select id from multiplica.pessoa where campanha_id = $1 and papel = 'candidato'`, [ana.id]))[0].id
let tel = 0
for (const dias of [7, 14]) for (const seg of [0, -1]) {
  await q(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod, indicado_por, entrada_em)
    values ($1, 'Limite Exemplo Dia', $2, '3550308', $3, ((now() at time zone 'America/Sao_Paulo')::date - $4::int)::timestamp at time zone 'America/Sao_Paulo' + $5 * interval '1 second')`,
  [ana.id, `1195555000${tel++}`, cand, dias - 1, seg])
}
// 1 pessoa removida no meio do caminho: a rede abaixo dela conta e não tem ramo à vista.
const meio = (await q(`select i.id from multiplica.pessoa i join multiplica.pessoa f on f.indicado_por = i.id where i.campanha_id = $1 and i.nivel = 3 group by i.id having count(*) > 2 limit 1`, [ana.id]))[0].id
await chamar(db, coord, `select multiplica.pessoa_acao($1, array[$2]::uuid[], 'remover') r`, [meio])

// ---------- linhas cruas e regra em JavaScript ----------
const hojeSP = (await q(`select (now() at time zone 'America/Sao_Paulo')::date::text d`))[0].d
const menos = (dia, n) => new Date(Date.parse(dia + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10)
const cru = async (campanha) => {
  const ls = await q(`select id, indicado_por, papel, situacao, municipio_cod, uf, link_slug, fonte_inicial, nivel, removido_em is not null as fora, nome_busca, celular_e164,
      to_char(entrada_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as dia,
      exists (select 1 from multiplica.contato_feito k where k.pessoa_id = p.id) as contato,
      array(select rede from multiplica.pessoa_rede r where r.pessoa_id = p.id) as redes,
      array(select tipo from multiplica.consentimento k where k.pessoa_id = p.id and k.revogado_em is null) as cons
    from multiplica.pessoa p where campanha_id = $1`, [campanha])
  const por = new Map(ls.map((x) => [x.id, x]))
  const acima = (x) => { const s = []; for (let a = por.get(x.indicado_por); a; a = por.get(a.indicado_por)) s.push(a.id); return s }
  const diretas = new Map(), ativaAcima = new Set()
  for (const x of ls) { x.acima = acima(x); if (!x.fora && x.indicado_por) diretas.set(x.indicado_por, (diretas.get(x.indicado_por) || 0) + 1) }
  for (const x of ls) if (!x.fora && x.dia >= menos(hojeSP, 13)) x.acima.forEach((a) => ativaAcima.add(a))
  for (const x of ls) { x.lider = x.papel === 'lideranca' || (diretas.get(x.id) || 0) >= 3; x.liderAtiva = x.lider && ativaAcima.has(x.id) }
  return { ls, por }
}
const base = await cru(ana.id)
const muns = {}
for (const r of await q(`select id from multiplica.regiao where campanha_id = $1`, [ana.id])) muns[r.id] = new Set((await q('select multiplica.regiao_municipios($1) m', [r.id])).map((x) => x.m))
const GRUPO = {
  rede_total: () => true, confirmados: (x) => x.situacao === 'confirmado', pendentes: (x) => x.situacao === 'pendente',
  novos_7d: (x) => x.dia >= menos(hojeSP, 6), novos_14d: (x) => x.dia >= menos(hojeSP, 13),
  liderancas: (x) => x.lider, liderancas_ativas: (x) => x.liderAtiva, sem_contato: (x) => !x.contato,
}
const CAMPO = {
  chave: (x, v) => GRUPO[v](x), chaves: (x, v) => v.every((k) => GRUPO[k](x)), regiao: (x, v) => muns[v].has(x.municipio_cod),
  municipio: (x, v) => x.municipio_cod === v, uf: (x, v) => x.uf === v, papel: (x, v) => x.papel === v, situacao: (x, v) => x.situacao === v,
  fonte: (x, v) => x.fonte_inicial === v && x.id !== v, indicado_por: (x, v) => x.indicado_por === v, link: (x, v) => x.link_slug === v,
  rede: (x, v) => x.redes.includes(v), consentimento: (x, v) => x.cons.includes(v), sub_rede_de: (x, v) => x.acima.includes(v),
  entrada_de: (x, v) => x.dia >= v, entrada_ate: (x, v) => x.dia <= v,
  texto: (x, v) => x.nome_busca.includes(v) || (v.replace(/\D/g, '').length >= 4 && x.celular_e164.includes(v.replace(/\D/g, ''))),
}
const escopo = (ac) => base.ls.filter((x) => !x.fora && x.papel !== 'candidato' && (!ac.raiz || x.acima.includes(ac.raiz)) && (!ac.regiao || muns[ac.regiao].has(x.municipio_cod)))
const emJs = (ac, f) => escopo(ac).filter((x) => Object.entries(f).every(([k, v]) => CAMPO[k](x, v)))

// ---------- 1 e 2. candidatura fora, dias do calendário ----------
for (const c of camps) {
  const ini = await chamar(db, { id: c.acesso, usuario: c.usuario }, 'select multiplica.inicio($1) r')
  const n = Object.fromEntries(ini.numeros.map((x) => [x.chave, Number(x.valor)]))
  const d = (await q(`select count(*)::int n, count(distinct municipio_cod)::int cid, count(*) filter (where situacao = 'pendente')::int pend from multiplica.pessoa where campanha_id = $1 and removido_em is null and papel <> 'candidato'`, [c.id]))[0]
  p.ok('candidatura fora da conta', n.rede_total === d.n && n.cidades === d.cid && n.pendentes === d.pend && Number(ini.meta.valor) === d.n, `${c.slug}: rede ${n.rede_total}, meta ${ini.meta.valor}, SQL direto ${d.n}`)
  const dias = ini.crescimento.map((x) => Number(x.entradas))
  const soma = (k) => dias.slice(-k).reduce((a, b) => a + b, 0)
  p.ok('dias do calendário', dias.length === 30 && n.novos_7d === soma(7) && n.novos_14d === soma(14), `${c.slug}: 7 dias ${n.novos_7d} e gráfico ${soma(7)}; 14 dias ${n.novos_14d} e gráfico ${soma(14)}`)
  const js = (await cru(c.id)).ls.filter((x) => !x.fora && x.papel !== 'candidato')
  p.ok('dias do calendário', ini.crescimento.every((g) => Number(g.entradas) === js.filter((x) => x.dia === g.dia).length), `${c.slug}: cada um dos 30 dias do gráfico igual à conta em JavaScript`)
}
const limite = await chamar(db, coord, `select multiplica.pessoas_listar($1, '{"texto":"limite exemplo dia"}') r`)
const l7 = await chamar(db, coord, `select multiplica.pessoas_listar($1, '{"texto":"limite exemplo dia","chave":"novos_7d"}') r`)
const l14 = await chamar(db, coord, `select multiplica.pessoas_listar($1, '{"texto":"limite exemplo dia","chave":"novos_14d"}') r`)
p.ok('dias do calendário', limite.total === 4 && l7.total === 1 && l14.total === 3, `limite do dia: 1 de 4 em 7 dias e 3 de 4 em 14 dias (${l7.total} e ${l14.total})`)

// ---------- 3. igualdade das visões ----------
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
const lidNo = (await q('select pessoa_id from multiplica.membro where id = $1', [lid.id]))[0].pessoa_id
const [r1, r2] = (await q(`select id from multiplica.regiao where campanha_id = $1 and nivel = 0 order by nome`, [ana.id])).map((r) => r.id)
const regional = await novoAcesso(db, { campanha: ana.id }, { destinos: ['inicio', 'pessoas', 'mapa'], ver: true, preso: true }, { regiao: r2 })
const link = (await q(`select link_slug s from multiplica.pessoa p join multiplica.link l on l.slug = p.link_slug and l.tipo = 'nomeado' where p.campanha_id = $1 group by 1 order by count(*) desc limit 1`, [ana.id]))[0].s
const fonte = (await q(`select fonte_inicial f from multiplica.pessoa where campanha_id = $1 and nivel > 1 group by 1 order by count(*) desc limit 1`, [ana.id]))[0].f
const F = [
  {}, { chave: 'liderancas' }, { chave: 'liderancas_ativas' }, { chave: 'novos_7d' }, { chave: 'novos_14d' }, { chave: 'confirmados' }, { chave: 'pendentes' },
  { chave: 'sem_contato' }, { chaves: ['liderancas', 'novos_7d'] }, { chaves: ['liderancas', 'novos_14d', 'confirmados'] }, { chave: 'liderancas', chaves: ['sem_contato'] },
  { chaves: ['novos_7d', 'pendentes', 'sem_contato'] }, { regiao: r1 }, { regiao: r2, chave: 'novos_14d' }, { regiao: r2, chaves: ['liderancas', 'confirmados'] },
  { municipio: '3550308' }, { municipio: '3509502', chave: 'novos_14d' }, { uf: 'SP', papel: 'lideranca' }, { papel: 'apoiador', situacao: 'pendente' },
  { situacao: 'confirmado', chave: 'novos_7d' }, { texto: 'prado' }, { texto: 'ana', chave: 'liderancas' }, { texto: '0000', situacao: 'pendente' }, { link },
  { link, chave: 'confirmados' }, { fonte }, { fonte, chaves: ['novos_14d', 'pendentes'] }, { sub_rede_de: fonte }, { sub_rede_de: fonte, chave: 'liderancas' },
  { sub_rede_de: lidNo, regiao: r1 }, { indicado_por: cand }, { indicado_por: fonte, situacao: 'confirmado' }, { rede: 'instagram' }, { rede: 'instagram', chave: 'novos_14d' },
  { consentimento: 'mensagens' }, { entrada_de: menos(hojeSP, 20), entrada_ate: menos(hojeSP, 5) }, { entrada_de: hojeSP, chaves: ['sem_contato'] },
  { regiao: r1, papel: 'apoiador', situacao: 'pendente', chaves: ['novos_14d', 'sem_contato'], texto: 'a' }, { texto: 'nome que nao existe' },
]
let naoVazias = 0
for (const [nome, a, ac] of [['Acesso total', coord, {}], ['Liderança', lid, { raiz: lidNo }], ['preso à região', regional, { regiao: r2 }]]) {
  for (const f of F) {
    const js = emJs(ac, f).length
    const lista = await chamar(db, a, 'select multiplica.pessoas_listar($1, $2) r', [f])
    const mapa = await chamar(db, a, `select multiplica.mapa_dados($1, 'rede_total', null, $2) r`, [f])
    const arv = await chamar(db, a, 'select multiplica.rede_abrir($1, null, $2, true) r', [f])
    const pl = await chamar(db, a, `select multiplica.planilha($1, 'pessoas', $2) r`, [f])
    const somaMapa = mapa.municipios.reduce((s, m) => s + Number(m.valor), 0)
    const somaRamos = arv.diretas.reduce((s, d) => s + Number(d.rede) + (d.combina ? 1 : 0), 0)
    if (js > 0) naoVazias++
    p.ok(`visões iguais, ${nome}`, [Number(lista.total), somaMapa, Number(mapa.total), Number(arv.total), somaRamos + Number(arv.fora), pl.linhas.length].every((v) => v === js)
      && arv.diretas.every((d) => !Object.keys(f).length || d.combina || Number(d.rede) > 0),
    `${JSON.stringify(f)}: lista ${lista.total}, mapa ${somaMapa}, árvore ${arv.total} (ramos ${somaRamos}, fora ${arv.fora}), planilha ${pl.linhas.length}, JavaScript ${js}`)
  }
}
p.ok('visões iguais, Acesso total', F.length >= 30 && naoVazias >= 60, `${F.length} combinações em 3 acessos; ${naoVazias} de ${F.length * 3} com gente`)

// A árvore inteira, ramo a ramo: quem combina soma o total, sem as pessoas abaixo de quem saiu da rede.
for (const f of [{ chaves: ['liderancas', 'novos_14d'] }, { texto: 'prado' }, { regiao: r2, chave: 'pendentes' }]) {
  const vistos = new Set()
  let fora = 0, ruins = 0
  const abrir = async (id) => {
    const r = await chamar(db, coord, 'select multiplica.rede_abrir($1, $2, $3, $4) r', [id, f, !id])
    fora += Number(r.fora)
    if (Number(r.total) !== r.diretas.reduce((s, d) => s + Number(d.rede) + (d.combina ? 1 : 0), 0) + Number(r.fora)) ruins++
    for (const d of r.diretas) { if (d.combina) vistos.add(d.id); if (Number(d.rede) > 0) await abrir(d.id) }
  }
  await abrir(null)
  const js = emJs({}, f)
  p.ok('árvore inteira', ruins === 0 && vistos.size + fora === js.length && [...vistos].every((id) => js.some((x) => x.id === id)), `${JSON.stringify(f)}: ${vistos.size} na árvore, ${fora} abaixo de quem saiu, JavaScript ${js.length}`)
}
// Fontes iniciais com pessoa ligada; sem p_raizes, abre na pessoa do login, como antes.
const [comPessoa, raizes] = [await chamar(db, coord, 'select multiplica.rede_abrir($1) r'), await chamar(db, coord, 'select multiplica.rede_abrir($1, null, null, true) r')]
p.ok('fontes iniciais', comPessoa.pessoa?.id === cand && !('total' in comPessoa) && raizes.pessoa === null && raizes.diretas.some((d) => d.id === cand && d.papel === 'candidato' && d.combina === false), 'p_raizes abre as raízes; a candidatura vem como raiz e não conta')
const lidRaiz = await chamar(db, lid, 'select multiplica.rede_abrir($1, null, null, true) r')
p.ok('fontes iniciais', lidRaiz.pessoa?.id === lidNo, 'Liderança pede as fontes e abre na própria rede')
// Municípios da rede de 1 pessoa e grupo do indicador somado ao do filtro.
const mr = await chamar(db, coord, `select multiplica.mapa_dados($1, 'novos_14d', null, $2) r`, [{ sub_rede_de: fonte, chave: 'confirmados' }])
p.ok('mapa com filtro', Number(mr.total) === emJs({}, { sub_rede_de: fonte, chaves: ['confirmados', 'novos_14d'] }).length, `mapa da rede de uma pessoa, com o grupo do filtro e o da medida (${mr.total})`)
const mc = await chamar(db, coord, `select multiplica.mapa_dados($1, 'cidades', null, $2) r`, [{ chave: 'liderancas' }])
p.ok('mapa com filtro', Number(mc.total) === new Set(emJs({}, { chave: 'liderancas' }).map((x) => x.municipio_cod)).size, `cidades com liderança (${mc.total})`)
for (const [f, e] of [[{ chaves: 'liderancas' }, 'filtro_invalido'], [{ chaves: ['nao_existe'] }, 'chave_invalida'], [{ chaves: ['pedidos_abertos'] }, 'chave_de_outra_lista'], [{ chaves: [1] }, 'filtro_invalido'], [{ cor: 'x' }, 'filtro_invalido']]) {
  const r = await Promise.all([[`pessoas_listar($1, $2)`], [`mapa_dados($1, 'rede_total', null, $2)`], [`rede_abrir($1, null, $2)`], [`planilha($1, 'pessoas', $2)`], [`liderancas_listar($1, $2)`]].map(([s]) => erroDe(chamar(db, coord, `select multiplica.${s} r`, [f]))))
  p.ok('filtro inválido', r.every((x) => x === e), `${JSON.stringify(f)}: ${e} nas 5 funções (${[...new Set(r)].join(', ')})`)
}

// ---------- 4. lideranças ----------
for (const [nome, a, ac] of [['Acesso total', coord, {}], ['preso à região', regional, { regiao: r2 }]]) {
  const linhas = []
  let tot = 0
  for (let pg = 1; pg < 40; pg++) { const r = await chamar(db, a, `select multiplica.liderancas_listar($1, '{}', $2) r`, [pg]); tot = Number(r.total); linhas.push(...r.linhas); if (r.linhas.length < 50) break }
  const js = emJs(ac, { chave: 'liderancas' }), alcanca = escopo(ac)
  const ordem = linhas.every((l, i) => !i || Number(linhas[i - 1].novos_14d) > Number(l.novos_14d) || (linhas[i - 1].novos_14d === l.novos_14d && linhas[i - 1].entrada_em >= l.entrada_em))
  p.ok('lideranças', tot === js.length && linhas.length === tot && new Set(linhas.map((l) => l.id)).size === tot && ordem, `${nome}: ${tot} lideranças, sem repetição entre páginas, em ordem de atividade`)
  const certas = linhas.filter((l) => { const b = alcanca.filter((x) => x.acima.includes(l.id)); return Number(l.rede) === b.length && Number(l.novos_14d) === b.filter(GRUPO.novos_14d).length }).length
  p.ok('lideranças', certas === tot, `${nome}: rede e 14 dias de ${certas} de ${tot} iguais à conta em JavaScript`)
  const um = linhas[0], ra = await chamar(db, a, 'select multiplica.rede_abrir($1, $2) r', [um.id])
  p.ok('lideranças', Number(ra.numeros.rede) === Number(um.rede) && Number(ra.numeros.novos_14d) === Number(um.novos_14d), `${nome}: iguais aos de rede_abrir`)
}

// ---------- 5. diretas e rede na região ----------
let passa = 0, conferidas = 0
for (let pg = 1; pg <= 4; pg++) for (const x of (await chamar(db, regional, `select multiplica.pessoas_listar($1, '{}', $2) r`, [pg])).linhas) {
  const js = escopo({ regiao: r2 }).filter((y) => y.indicado_por === x.id).length
  if (Number(x.diretas) === js) conferidas++
  const ficha = pg === 1 ? await chamar(db, regional, 'select multiplica.pessoa_abrir($1, $2) r', [x.id]) : null
  if (ficha && (Number(ficha.diretas) > Number(ficha.rede) || Number(ficha.diretas) !== js)) passa++
}
p.ok('diretas na região', passa === 0 && conferidas >= 150, `diretas só da região em ${conferidas} pessoas; 0 ficha com diretas acima da rede (${passa})`)

process.exit(p.imprimir('Prova 22: conta da rede e filtro único') ? 1 : 0)
