// Prova 14: números das telas da onda D. Cada número é igual ao total da lista que o abre e a uma segunda conta,
// feita aqui por outro caminho: os dados lidos da tabela e contados em JavaScript (dia pelo Intl no fuso de
// São Paulo, sub-rede por indicado_por). Cobre: dias do crescimento, dias de cada link, fontes iniciais,
// sub-rede e novos_14d, metas e regiões, gastos, planilhas com os filtros novos e a conta do Simular votos
// contra a regra do protótipo (app/js/telas2.js), copiada aqui.
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
const lidNo = (await q(`select pessoa_id from multiplica.membro where id = $1`, [lid.id]))[0].pessoa_id
const tes = await acessoDe(db, 'tesouraria.c1@example.com')
const lista = async (a, filtro) => Number((await chamar(db, a, `select multiplica.pessoas_listar($1, $2::jsonb, 1) r`, [filtro])).total)
const anon = (sql, args, ip) => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r, ip)

// ---------- preparo: mexe nos dados pelas funções, antes de contar ----------
// 1 pessoa que entrou pelo link festa-do-peao-c1 sai da rede: o número do link tem de cair junto com a lista.
const saiDoLink = (await q(`select id from multiplica.pessoa where link_slug = 'festa-do-peao-c1' and removido_em is null order by seq limit 1`))[0].id
await chamar(db, coord, `select multiplica.pessoa_acao($1, $2::uuid[], 'remover') r`, [[saiDoLink]])
// Fonte nova: entra agora pelo link do candidato (vira fonte inicial) e traz 2 pessoas.
const linkCand = (await q(`select l.slug from multiplica.link l join multiplica.pessoa p on p.id = l.dono_pessoa
  where p.campanha_id = $1 and p.papel = 'candidato' and l.tipo = 'pessoal'`, [camp.ana]))[0].slug
const cad = async (slug, nome, cel, i) => anon(`select multiplica.convite_cadastrar($1, $2) r`,
  [slug, { nome, celular: cel, municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }], `198.51.100.${i}`)
const f1 = await cad(linkCand, 'Fonte Nova Teste', '11988877001', 1)
await cad(f1.slug, 'Primeira Indicada Teste', '11988877002', 2)
await cad(f1.slug, 'Segunda Indicada Teste', '11988877003', 3)
const fonteNova = (await q(`select id from multiplica.pessoa where celular_e164 = '+5511988877001'`))[0].id

// Dados lidos uma vez, para a segunda conta em JavaScript.
const todas = await q(`select id, campanha_id, indicado_por, link_slug, fonte_inicial, municipio_cod, papel, situacao,
  removido_em is null as ativa, entrada_em from multiplica.pessoa where campanha_id = $1`, [camp.ana])
const diaSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
for (const x of todas) x.dia = diaSP.format(new Date(x.entrada_em))
const filhos = new Map()
for (const x of todas) if (x.indicado_por) { if (!filhos.has(x.indicado_por)) filhos.set(x.indicado_por, []); filhos.get(x.indicado_por).push(x) }
const abaixo = (id) => { const r = []; const pilha = [...(filhos.get(id) || [])]; while (pilha.length) { const x = pilha.pop(); r.push(x); pilha.push(...(filhos.get(x.id) || [])) } return r }
// A candidatura não entra na conta e 14 dias são dias do calendário de São Paulo, com hoje (onda B1).
const ativas = todas.filter((x) => x.ativa && x.papel !== 'candidato')
const subLid = abaixo(lidNo).filter((x) => x.ativa)
const corte14 = new Date(Date.parse(diaSP.format(new Date()) + 'T00:00:00Z') - 13 * 86400000).toISOString().slice(0, 10)
const dias14 = (x) => x.dia >= corte14

// ---------- 1. cada dia do crescimento ----------
for (const [rotulo, a, base] of [['crescimento Acesso total', coord, ativas], ['crescimento Liderança', lid, subLid]]) {
  const ini = await chamar(db, a, 'select multiplica.inicio($1) r')
  let iguais = 0
  const difs = []
  for (const d of ini.crescimento) {
    const tot = await lista(a, { entrada_de: d.dia, entrada_ate: d.dia })
    const js = base.filter((x) => x.dia === d.dia).length
    const ok = Number(d.entradas) === tot && tot === js
    p.ok(rotulo, ok, `${d.dia}: Início ${d.entradas}, lista ${tot}, conta em JavaScript ${js}`)
    if (ok) iguais++; else difs.push(d.dia)
  }
  console.log(`${rotulo}: ${iguais} de ${ini.crescimento.length} dias iguais nos 3 caminhos; soma ${ini.crescimento.reduce((s, d) => s + Number(d.entradas), 0)} entradas`)
}
// Intervalo de vários dias: a lista soma os dias.
{
  const ini = await chamar(db, coord, 'select multiplica.inicio($1) r')
  const de = ini.crescimento[0].dia, ate = ini.crescimento.at(-1).dia
  const soma = ini.crescimento.reduce((s, d) => s + Number(d.entradas), 0)
  const tot = await lista(coord, { entrada_de: de, entrada_ate: ate })
  p.ok('crescimento Acesso total', soma === tot, `30 dias de ${de} a ${ate}: soma do Início ${soma}, lista ${tot}`)
  const vazio = await lista(coord, { entrada_de: ate, entrada_ate: de })
  p.ok('crescimento Acesso total', vazio === 0, `entrada_de depois de entrada_ate dá lista vazia (${vazio})`)
}

// ---------- 2. cada dia de cada link ----------
for (const [rotulo, a, base] of [['links Acesso total', coord, ativas], ['links Liderança', lid, subLid]]) {
  const links = await chamar(db, a, 'select multiplica.link_listar($1) r')
  for (const l of links) {
    const tot = await lista(a, l.filtro)
    const js = base.filter((x) => x.link_slug === l.slug).length
    p.ok(rotulo, Number(l.cadastros) === tot && tot === js, `${l.slug} total: link ${l.cadastros}, lista ${tot}, JavaScript ${js}`)
    for (const d of l.dias.filter((x) => Number(x.cadastros) > 0 || x.visitas > 0)) {
      const td = await lista(a, d.filtro)
      const jd = base.filter((x) => x.link_slug === l.slug && x.dia === d.dia).length
      p.ok(rotulo, Number(d.cadastros) === td && td === jd, `${l.slug} em ${d.dia}: link ${d.cadastros}, lista ${td}, JavaScript ${jd}`)
    }
  }
}
// Contraprova: link_dia guarda o cadastro de quem saiu; a conta única não conta.
{
  const ld = (await q(`select coalesce(sum(cadastros), 0)::int n from multiplica.link_dia where slug = 'festa-do-peao-c1'`))[0].n
  const l = (await chamar(db, coord, 'select multiplica.link_listar($1) r')).find((x) => x.slug === 'festa-do-peao-c1')
  p.ok('links Acesso total', ld === Number(l.cadastros) + 1, `contraprova: link_dia soma ${ld} cadastros de festa-do-peao-c1; a conta única ${l.cadastros} (1 pessoa saiu)`)
}

// ---------- 3. fontes iniciais: o Início e a lista iguais; a fonte não conta a si mesma ----------
{
  const ini = await chamar(db, coord, 'select multiplica.inicio($1) r')
  for (const f of ini.fontes) {
    const tot = await lista(coord, f.filtro)
    const js = ativas.filter((x) => x.fonte_inicial === f.pessoa_id && x.id !== f.pessoa_id && dias14(x)).length
    p.ok('fontes iniciais', Number(f.novos_14d) === tot && tot === js, `fonte ${f.pessoa_id.slice(0, 8)}: Início ${f.novos_14d}, lista ${tot}, JavaScript ${js}`)
  }
  // O Início mostra as 5 maiores fontes; a fonte nova (2 indicadas) fica fora delas e é conferida pelo filtro.
  const corte = Math.min(...ini.fontes.map((f) => Number(f.novos_14d)))
  const filtroNova = { fonte: fonteNova, chave: 'novos_14d' }
  const tNova = await lista(coord, filtroNova)
  const comElaMesma = (await q(`select count(*)::int n from multiplica.pessoa where fonte_inicial = $1 and removido_em is null
    and (entrada_em at time zone 'America/Sao_Paulo')::date > (now() at time zone 'America/Sao_Paulo')::date - 14`, [fonteNova]))[0].n
  p.ok('fontes iniciais', ini.fontes.length === 5 && !ini.fontes.some((f) => f.pessoa_id === fonteNova) && corte > 2,
    `o Início mostra ${ini.fontes.length} fontes, a menor com ${corte}; a fonte nova, com 2, fica fora`)
  p.ok('fontes iniciais', tNova === 2 && comElaMesma === 3,
    `fonte que entrou agora com 2 indicadas: lista ${tNova}; contando a própria fonte seriam ${comElaMesma} (a regra antiga da lista)`)
  // A regra do Início ("fonte_inicial <> id"), refeita por SQL direto em todas as fontes, dá o mesmo que o filtro.
  const direto = await q(`select fonte_inicial f, count(*)::int n from multiplica.pessoa where campanha_id = $1 and removido_em is null
    and (entrada_em at time zone 'America/Sao_Paulo')::date > (now() at time zone 'America/Sao_Paulo')::date - 14 and fonte_inicial <> id group by 1`, [camp.ana])
  let iguaisF = 0
  for (const d of direto) if (await lista(coord, { fonte: d.f, chave: 'novos_14d' }) === d.n) iguaisF++
  p.ok('fontes iniciais', iguaisF === direto.length && direto.length > 5, `${iguaisF} de ${direto.length} fontes: filtro igual à consulta direta`)
}

// ---------- 4. sub-rede e novos_14d em rede_abrir ----------
{
  const liderancas = (await chamar(db, coord, `select multiplica.planilha($1, 'liderancas') r`)).linhas
  const ativasSet = new Set()
  for (let pg = 1; ; pg++) {
    const r = await chamar(db, coord, `select multiplica.pessoas_listar($1, '{"chave": "liderancas_ativas"}'::jsonb, $2) r`, [pg])
    r.linhas.forEach((x) => ativasSet.add(x.id))
    if (r.linhas.length < 50) break
  }
  let coerentes = 0
  const amostra = liderancas.slice(0, 8)
  for (const l of amostra) {
    const r = await chamar(db, coord, 'select multiplica.rede_abrir($1, $2) r', [l.id])
    const sub = abaixo(l.id).filter((x) => x.ativa)
    const tRede = await lista(coord, { sub_rede_de: l.id })
    const t14 = await lista(coord, { sub_rede_de: l.id, chave: 'novos_14d' })
    p.ok('sub-rede e novos_14d', Number(r.numeros.rede) === tRede && tRede === sub.length && Number(l.rede) === tRede,
      `${l.id.slice(0, 8)}: rede_abrir ${r.numeros.rede}, planilha ${l.rede}, lista sub_rede_de ${tRede}, JavaScript ${sub.length}`)
    p.ok('sub-rede e novos_14d', Number(r.numeros.novos_14d) === t14 && t14 === sub.filter(dias14).length,
      `${l.id.slice(0, 8)}: novos_14d ${r.numeros.novos_14d}, lista ${t14}, JavaScript ${sub.filter(dias14).length}`)
    const diretasOk = r.diretas.every((d) => Number(d.novos_14d) === abaixo(d.id).filter((x) => x.ativa && dias14(x)).length
      && Number(d.rede) === abaixo(d.id).filter((x) => x.ativa).length)
    p.ok('sub-rede e novos_14d', diretasOk, `${l.id.slice(0, 8)}: rede e novos_14d de ${r.diretas.length} diretas iguais à conta em JavaScript`)
    if ((Number(r.numeros.novos_14d) > 0) === ativasSet.has(l.id)) coerentes++
  }
  p.ok('sub-rede e novos_14d', coerentes === amostra.length, `liderança ativa = novos_14d maior que 0, em ${coerentes} de ${amostra.length} lideranças`)
  // A coordenação é ligada ao candidato: sem pessoa, rede_abrir abre o candidato.
  const raiz = await chamar(db, coord, 'select multiplica.rede_abrir($1) r')
  const candId = raiz.pessoa.id
  const jsCand = ativas.filter((x) => x.id !== candId && dias14(x)).length
  p.ok('sub-rede e novos_14d', raiz.pessoa.papel === 'candidato' && Number(raiz.numeros.novos_14d) === jsCand
    && Number(raiz.numeros.rede) === ativas.length && Number(raiz.numeros.novos_14d) === await lista(coord, { sub_rede_de: candId, chave: 'novos_14d' }),
    `raiz (candidato): rede ${raiz.numeros.rede}, novos_14d ${raiz.numeros.novos_14d}; JavaScript ${ativas.length} e ${jsCand}`)
  const fora = await lista(coord, { sub_rede_de: (await q(`select id from multiplica.pessoa where campanha_id = $1 limit 1`, [camp.diego]))[0].id })
  p.ok('sub-rede e novos_14d', fora === 0, `sub_rede_de com pessoa de outra campanha dá lista vazia (${fora})`)
  const lidSub = await lista(lid, { sub_rede_de: lidNo })
  p.ok('sub-rede e novos_14d', lidSub === subLid.length, `liderança: sub_rede_de dela mesma ${lidSub}, JavaScript ${subLid.length}`)
}

// ---------- 5. metas e regiões ----------
{
  const regs = await q(`select r.id, r.nome, array_agg(rm.municipio_cod) muns from multiplica.regiao r join multiplica.regiao_municipio rm on rm.regiao_id = r.id
    where r.campanha_id = $1 group by 1, 2`, [camp.ana])
  // Meta de campanha pela função: inicio passa a mostrar a mesma.
  await chamar(db, coord, 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'campanha', pessoas: 2000, ate: '2026-10-04' }])
  const ini = await chamar(db, coord, 'select multiplica.inicio($1) r')
  const metas = await chamar(db, coord, 'select multiplica.meta_listar($1) r')
  const mc = metas.find((m) => m.alvo_tipo === 'campanha')
  p.ok('metas', Number(ini.meta.pessoas) === 2000 && Number(mc.pessoas) === 2000 && Number(mc.atual) === Number(ini.meta.valor),
    `meta da campanha: Início ${ini.meta.pessoas} e atual ${ini.meta.valor}; meta_listar ${mc.pessoas} e ${mc.atual}`)
  for (const m of metas) {
    const tot = await lista(coord, m.filtro)
    let js
    if (m.alvo_tipo === 'campanha') js = ativas.length
    else if (m.alvo_tipo === 'regiao') js = ativas.filter((x) => regs.find((r) => r.id === m.alvo_id).muns.includes(x.municipio_cod)).length
    else if (m.alvo_tipo === 'municipio') js = ativas.filter((x) => x.municipio_cod === m.alvo_id).length
    else js = abaixo(m.alvo_id).filter((x) => x.ativa).length
    const tab = m.alvo_tipo === 'campanha' ? 2000 : (await q(`select pessoas from multiplica.meta where id = $1`, [m.id]))[0].pessoas
    p.ok('metas', Number(m.atual) === tot && tot === js && Number(m.pessoas) === tab,
      `${m.alvo_tipo} ${m.alvo_nome}: meta ${m.pessoas} (tabela ${tab}), atual ${m.atual}, lista ${tot}, JavaScript ${js}`)
  }
  const rl = await chamar(db, coord, 'select multiplica.regiao_listar($1) r')
  for (const r of rl) {
    const tot = await lista(coord, r.filtro)
    const js = ativas.filter((x) => regs.find((g) => g.id === r.id).muns.includes(x.municipio_cod)).length
    const tab = (await q(`select pessoas from multiplica.meta where alvo_tipo = 'regiao' and alvo_id = $1 and removido_em is null`, [r.id]))[0]?.pessoas
    p.ok('metas', Number(r.atual) === tot && tot === js && Number(r.pessoas) === tot && Number(r.meta?.pessoas) === tab,
      `região ${r.nome}: meta ${r.meta?.pessoas} (tabela ${tab}), atual ${r.atual}, lista ${tot}, JavaScript ${js}`)
  }
  // Troca e tira: 1 meta vigente por alvo; nada se apaga.
  const cap = regs.find((r) => r.nome === 'Capital').id
  const antes = metas.find((m) => m.alvo_id === cap)
  const g2 = await chamar(db, coord, 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'regiao', alvo_id: cap, pessoas: 1100 }])
  const vig = (await q(`select count(*)::int n, max(pessoas) m from multiplica.meta where alvo_id = $1 and removido_em is null`, [cap]))[0]
  p.ok('metas', g2.meta === antes.id && vig.n === 1 && vig.m === 1100, `troca da meta da Capital: mesmo id ${g2.meta === antes.id}, ${vig.n} vigente, ${vig.m} pessoas`)
  await chamar(db, coord, 'select multiplica.meta_tirar($1, $2) r', [antes.id])
  const depois = await chamar(db, coord, 'select multiplica.meta_listar($1) r')
  const linha = (await q(`select removido_em is not null r from multiplica.meta where id = $1`, [antes.id]))[0].r
  const rl2 = (await chamar(db, coord, 'select multiplica.regiao_listar($1) r')).find((r) => r.id === cap)
  p.ok('metas', !depois.some((m) => m.id === antes.id) && linha && rl2.meta === null, 'meta tirada sai de meta_listar e de regiao_listar e fica na tabela com removido_em')
  const hist = (await q(`select count(*)::int n from multiplica.auditoria where acao in ('meta_gravar', 'meta_tirar') and campanha_id = $1`, [camp.ana]))[0].n
  p.ok('metas', hist === 3, `histórico: ${hist} linhas de meta (gravar campanha, trocar Capital, tirar Capital)`)
}

// ---------- 6. gastos ----------
{
  const gl = await chamar(db, tes, 'select multiplica.gasto_listar($1) r')
  const pag = await q(`select g.id, g.valor_combinado::float8 c, coalesce(sum(pg.valor), 0)::float8 pago, g.aprovado_por is not null ap
    from multiplica.gasto g left join multiplica.pagamento pg on pg.gasto_id = g.id where g.campanha_id = $1 group by g.id`, [camp.ana])
  for (const g of gl.gastos) {
    const d = pag.find((x) => x.id === g.id)
    const somaPag = g.pagamentos.reduce((s, x) => s + Number(x.valor), 0)
    p.ok('gastos', Number(g.pago) === d.pago && somaPag === d.pago && Number(g.saldo) === d.c - d.pago && Number(g.valor_combinado) === d.c,
      `gasto ${g.id.slice(0, 8)}: combinado ${g.valor_combinado}, pago ${g.pago} (pagamentos ${somaPag}, tabela ${d.pago}), saldo ${g.saldo}`)
  }
  const t = gl.totais
  const s = (f) => pag.filter(f).reduce((a, x) => a + x.c, 0)
  p.ok('gastos', Number(t.gastos) === pag.length && Number(t.combinado) === s(() => true) && Number(t.pago) === pag.reduce((a, x) => a + x.pago, 0)
    && Number(t.saldo) === s(() => true) - pag.reduce((a, x) => a + x.pago, 0),
    `totais: ${t.gastos} gastos, combinado ${t.combinado}, pago ${t.pago}, saldo ${t.saldo}; tabela ${pag.length}, ${s(() => true)}, ${pag.reduce((a, x) => a + x.pago, 0)}`)
  p.ok('gastos', Number(t.aprovados) === pag.filter((x) => x.ap).length && Number(t.combinado_aprovado) === s((x) => x.ap)
    && Number(t.a_aprovar) === pag.filter((x) => !x.ap).length && Number(t.combinado_a_aprovar) === s((x) => !x.ap),
    `aprovados ${t.aprovados} (${t.combinado_aprovado}); a aprovar ${t.a_aprovar} (${t.combinado_a_aprovar})`)
  p.ok('gastos', Number(t.combinado) === gl.gastos.reduce((a, g) => a + Number(g.valor_combinado), 0) && Number(t.saldo) === gl.gastos.reduce((a, g) => a + Number(g.saldo), 0),
    'totais iguais à soma das linhas da mesma saída')
  const plan = await chamar(db, tes, `select multiplica.planilha($1, 'gastos') r`)
  p.ok('gastos', plan.linhas.length === gl.gastos.length && plan.linhas.every((x, i) => x.id === gl.gastos[i].id && x.saldo === gl.gastos[i].saldo),
    `planilha de gastos com as mesmas ${plan.linhas.length} linhas e o saldo`)
  // gasto_mudar: antes da aprovação, nunca abaixo do pago; aprovado não muda.
  const aberto = gl.gastos.find((g) => !g.aprovado_por && Number(g.pago) > 0)
  const r1 = await chamar(db, tes, 'select multiplica.gasto_mudar($1, $2, $3) r', [aberto.id, { valor_combinado: Number(aberto.valor_combinado) + 100, tipo_gasto: 'material' }])
  const lido = (await q(`select valor_combinado::float8 v, tipo_gasto t from multiplica.gasto where id = $1`, [aberto.id]))[0]
  p.ok('gastos', lido.v === Number(aberto.valor_combinado) + 100 && lido.t === 'material' && Number(r1.valor_combinado) === lido.v, `gasto_mudar grava ${lido.v} e ${lido.t}`)
  const abaixoPago = await erroDe(chamar(db, tes, 'select multiplica.gasto_mudar($1, $2, $3) r', [aberto.id, { valor_combinado: Number(aberto.pago) - 1 }]))
  p.ok('gastos', abaixoPago === 'combinado_abaixo_do_pago', `combinado abaixo do pago: ${abaixoPago}`)
  const aprovado = gl.gastos.find((g) => g.aprovado_por)
  const eAp = await erroDe(chamar(db, tes, 'select multiplica.gasto_mudar($1, $2, $3) r', [aprovado.id, { valor_combinado: 1 }]))
  p.ok('gastos', eAp === 'gasto_ja_aprovado', `gasto aprovado não muda: ${eAp}`)
  const h = (await q(`select detalhe from multiplica.auditoria where acao = 'gasto_mudar' and alvo_id = $1`, [aberto.id]))
  p.ok('gastos', h.length === 1 && Number(h[0].detalhe.antes.valor_combinado) === Number(aberto.valor_combinado), 'gasto_mudar grava o antes e o depois no histórico')
}

// ---------- 7. planilhas com os filtros novos ----------
{
  const ini = await chamar(db, coord, 'select multiplica.inicio($1) r')
  const dia = ini.crescimento.find((d) => Number(d.entradas) > 0).dia
  for (const [rotulo, f] of [['dia', { entrada_de: dia, entrada_ate: dia }], ['link', { link: 'zona-leste-c1' }], ['sub-rede', { sub_rede_de: lidNo }],
    ['fonte', ini.fontes[0].filtro]]) {
    const pl = (await chamar(db, coord, `select multiplica.planilha($1, 'pessoas', $2::jsonb) r`, [f])).linhas.length
    const tot = await lista(coord, f)
    p.ok('planilhas com filtro', pl === tot, `planilha de pessoas com filtro ${rotulo}: ${pl} linhas, lista ${tot}`)
  }
  const pl = (await chamar(db, coord, `select multiplica.planilha($1, 'liderancas') r`)).linhas.length
  const num = Number(ini.numeros.find((n) => n.chave === 'liderancas').valor)
  p.ok('planilhas com filtro', pl === num, `planilha de lideranças ${pl}, número liderancas ${num}`)
  const e = await erroDe(chamar(db, coord, `select multiplica.pessoas_listar($1, $2::jsonb, 1) r`, [{ entrada_de: '2026-13-40' }]))
  p.ok('planilhas com filtro', e === 'filtro_invalido', `data inválida no filtro: ${e}`)
}

// ---------- 8. Simular votos: a mesma conta do protótipo ----------
// Regra copiada de app/js/telas2.js (CIC.distribuir, cenQuociente, cenAliancas, cenDobradinha, cenMeta), sem a tela.
const distribuir = (partidos, vagas) => {
  const validos = partidos.reduce((s, p) => s + p.votos, 0)
  const qeBruto = validos / vagas; const qe = Math.max(1, qeBruto - Math.floor(qeBruto) > 0.5 ? Math.ceil(qeBruto) : Math.floor(qeBruto))
  const res = partidos.map((p) => ({ ...p, qp: Math.floor(p.votos / qe), sobra: 0 }))
  let livres = vagas - res.reduce((s, p) => s + p.qp, 0)
  // desde a migração 86, médias iguais: vence a lista com mais votos (Resolução TSE 23.677/2021). O protótipo dava à 1ª lista
  const lugar = (p) => p.qp + p.sobra + 1
  const vence = (b, a) => { const dif = b.votos * lugar(a) - a.votos * lugar(b); return dif > 0 || (dif === 0 && b.votos > a.votos) }
  let aptos = res.filter((p) => p.votos >= 0.8 * qe)
  while (livres > 0 && aptos.length) { const m = aptos.reduce((a, b) => (vence(b, a) ? b : a)); m.sobra++; livres-- }
  while (livres > 0) { const m = res.reduce((a, b) => (vence(b, a) ? b : a)); m.sobra++; livres-- }
  res.forEach((p) => (p.total = p.qp + p.sobra))
  return { validos, qe, res }
}
const faltaJS = (partidos, vagas, nosso) => {
  const d = distribuir(partidos, vagas); const alvo = d.res[nosso].total + 1
  let lo = 0, hi = d.qe * 2
  const teste = (x) => distribuir(partidos.map((p, i) => (i === nosso ? { ...p, votos: p.votos + x } : p)), vagas).res[nosso].total >= alvo
  if (teste(hi)) { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (teste(m)) hi = m; else lo = m } return hi }
  return null
}
const d3 = {
  mean: (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : undefined),
  deviation: (a) => { let n = 0, m = 0, s = 0; for (const v of a) { const dl = v - m; m += dl / ++n; s += dl * (v - m) } return n > 1 ? Math.sqrt(s / (n - 1)) : undefined },
  sum: (a) => a.reduce((s, x) => s + x, 0),
}
let semente = 20261206
const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648 }
const perto = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)))
const calcular = (a, dados) => chamar(db, a, 'select multiplica.cenario_calcular($1, $2) r', [dados])

{
  // Quociente: o cenário de exemplo e 25 sorteados.
  const salvos = await chamar(db, coord, 'select multiplica.cenario_listar($1) r')
  const casos = [salvos.find((x) => x.tipo === 'quociente').parametros]
  for (let k = 0; k < 25; k++) {
    const n = 2 + Math.floor(rnd() * 9)
    casos.push({ vagas: 1 + Math.floor(rnd() * 70), nossa: Math.floor(rnd() * n),
      listas: Array.from({ length: n }, (_, i) => ({ nome: 'Lista ' + i, votos: Math.floor(rnd() * (k % 3 === 0 ? 5000 : 3000000)) })) })
  }
  let iguais = 0
  for (const par of casos) {
    const r = await calcular(coord, { tipo: 'quociente', parametros: par })
    const d = distribuir(par.listas.map((l) => ({ nome: l.nome, votos: l.votos })), par.vagas)
    const falta = faltaJS(par.listas.map((l) => ({ votos: l.votos })), par.vagas, par.nossa)
    const ok = Number(r.validos) === d.validos && Number(r.quociente) === d.qe && r.listas.every((l, i) =>
      l.pelo_quociente === d.res[i].qp && l.pelas_sobras === d.res[i].sobra && l.cadeiras === d.res[i].total
      && perto(l.parte, (d.res[i].votos / d.validos) * 100) && l.abaixo_80 === (d.res[i].votos < 0.8 * d.qe))
      && r.nossa_cadeiras === d.res[par.nossa].total && (r.falta_proxima === null ? falta === null : Number(r.falta_proxima) === falta)
      && Number(r.corte_sobras) === Math.ceil(d.qe * 0.8)
    if (ok) iguais++
    p.ok('Simular votos = protótipo', ok, `quociente com ${par.listas.length} listas e ${par.vagas} vagas: cadeiras ${r.listas.map((l) => l.cadeiras).join('/')}, JS ${d.res.map((x) => x.total).join('/')}; falta ${r.falta_proxima}, JS ${falta}`)
  }
  console.log(`quociente: ${iguais} de ${casos.length} cenários iguais ao protótipo`)

  // Alianças: aliados de c1, com as taxas do protótipo e outras; por região do nível 0.
  const aliados = await chamar(db, coord, 'select multiplica.aliado_listar($1) r')
  const grupos = await q(`select r.id, r.nome, array_agg(rm.municipio_cod) munis from multiplica.regiao r join multiplica.regiao_municipio rm on rm.regiao_id = r.id
    where r.campanha_id = $1 and r.nivel = 0 group by 1, 2`, [camp.ana])
  for (const taxa of [{ forte: 25, media: 15, fraca: 5 }, { forte: 60, media: 33, fraca: 0 }, { forte: 12.5, media: 7.5, fraca: 2.5 }]) {
    const r = await calcular(coord, { tipo: 'aliancas', parametros: { taxas: taxa } })
    const esp = (a) => Math.round(a.base * taxa[a.forca] / 100)
    const tot = aliados.reduce((x, a) => x + esp(a), 0)
    const porG = grupos.map((g) => ({ id: g.id, valor: aliados.filter((a) => g.munis.includes(a.municipio_cod)).reduce((x, a) => x + esp(a), 0) })).filter((x) => x.valor)
    const ok = Number(r.total_esperado) === tot && Number(r.aliados_fortes) === aliados.filter((a) => a.forca === 'forte').length
      && Number(r.base_somada) === aliados.reduce((x, a) => x + a.base, 0) && r.aliados.every((a) => Number(a.esperado) === esp(a))
      && r.por_regiao.length === porG.length && r.por_regiao.every((x) => Number(x.valor) === porG.find((g) => g.id === x.regiao_id).valor)
    p.ok('Simular votos = protótipo', ok, `alianças com taxas ${JSON.stringify(taxa)}: total ${r.total_esperado}, JS ${tot}; ${r.por_regiao.length} regiões`)
  }

  // Dobradinha: 6 cenários sorteados com municípios de SP e eleitorado digitado.
  const muns = (await q(`select cod_ibge from multiplica.municipio where uf = 'SP' order by cod_ibge limit 120`)).map((r) => r.cod_ibge)
  const regMun = (await q(`select r.id, array_agg(rm.municipio_cod) munis from multiplica.regiao r join multiplica.regiao_municipio rm on rm.regiao_id = r.id
    where r.campanha_id = $1 and r.nivel = 0 group by 1`, [camp.ana]))
  muns.push('3550308', '3509502', '3548500')
  for (let k = 0; k < 6; k++) {
    const lista = [...new Set(muns.filter(() => rnd() < 0.4))].map((cod) => {
      const eleit = 2000 + Math.floor(rnd() * 900000)
      return { cod, nossos: Math.floor(rnd() * eleit * 0.02), parceiro: Math.floor(rnd() * eleit * 0.02), eleitores: eleit }
    })
    const tx = [20, 0, 35, 60, 12.5, 20][k]
    const r = await calcular(coord, { tipo: 'dobradinha', parametros: { transferencia: tx, parceiro: 'Parceiro fictício', municipios: lista } })
    const A = lista.map((x) => ({ m: { cod: x.cod, eleit: x.eleitores }, a: x.nossos, b: x.parceiro }))
    const SA = A.reduce((s, x) => s + x.a, 0), SB = A.reduce((s, x) => s + x.b, 0)
    const sobre = A.reduce((s, x) => s + Math.min(x.a / SA, x.b / SB), 0) * 100
    const xa = A.map((x) => x.a / x.m.eleit), xb = A.map((x) => x.b / x.m.eleit)
    const corr = d3.mean(xa) && d3.deviation(xa) && d3.deviation(xb) ? d3.sum(xa.map((v, i) => (v - d3.mean(xa)) * (xb[i] - d3.mean(xb)))) / ((xa.length - 1) * d3.deviation(xa) * d3.deviation(xb)) : 0
    const ganhoM = (x) => Math.max(0, x.b / SB - x.a / SA) * SB * (tx / 100)
    const ganho = Math.round(A.reduce((s, x) => s + ganhoM(x), 0))
    const top = A.map((x) => ({ ...x, g: ganhoM(x) })).sort((p1, q1) => q1.g - p1.g).slice(0, 10)
    const porG = regMun.map((g) => ({ id: g.id, valor: Math.round(A.filter((x) => g.munis.includes(x.m.cod)).reduce((s, x) => s + ganhoM(x), 0)) })).filter((x) => x.valor)
    const ok = perto(r.base_comum, sobre) && Math.abs(r.correlacao - corr) < 1e-9 && Number(r.ganho) === ganho
      && r.municipios_top.every((x, i) => x.cod === top[i].m.cod && Number(x.ganho) === Math.round(top[i].g))
      && r.por_regiao.every((x) => Number(x.valor) === porG.find((g) => g.id === x.regiao_id).valor) && r.por_regiao.length === porG.length
    p.ok('Simular votos = protótipo', ok, `dobradinha com ${lista.length} municípios e ${tx}%: base comum ${r.base_comum.toFixed(4)} (JS ${sobre.toFixed(4)}), correlação ${r.correlacao.toFixed(6)} (JS ${corr.toFixed(6)}), ganho ${r.ganho} (JS ${ganho})`)
  }
  const semEleit = await calcular(coord, { tipo: 'dobradinha', parametros: { municipios: [{ cod: '3550308', nossos: 10, parceiro: 20 }, { cod: '3509502', nossos: 5, parceiro: 1 }] } })
  p.ok('Simular votos = protótipo', semEleit.correlacao === null && Number(semEleit.ganho) >= 0, 'dobradinha sem eleitorado: correlação nula, sem número inventado')

  // Meta de votos: o cenário de exemplo e 3 variações; grupos do nível 0, pessoas e lideranças da conta única.
  const pessoasSemCand = ativas.filter((x) => x.papel !== 'candidato')
  const lidIds = new Set((await chamar(db, coord, `select multiplica.planilha($1, 'liderancas') r`)).linhas.map((x) => x.id))
  const metaEx = salvos.find((x) => x.tipo === 'meta').parametros
  for (const par of [metaEx, { ...metaEx, votos: 250000, votos_por_contato: 2.5 }, { ...metaEx, contatos_por_lideranca: 7 }, { votos: 90000 }]) {
    const r = await calcular(coord, { tipo: 'meta', parametros: par })
    const st = { votos: par.votos, vpc: par.votos_por_contato ?? 3, cpl: par.contatos_por_lideranca ?? 40 }
    const ref = Object.fromEntries((par.referencia || []).map((x) => [x.cod, x.votos]))
    const pesoG = grupos.map((g) => ({ g, ref: g.munis.reduce((a, c) => a + (ref[c] || 0), 0) }))
    const somaRef = pesoG.reduce((a, x) => a + x.ref, 0) || 1
    const linhas = pesoG.map((x) => { const meta = Math.round(st.votos * x.ref / somaRef); const cont = pessoasSemCand.filter((p1) => x.g.munis.includes(p1.municipio_cod)).length
      const lidG = pessoasSemCand.filter((p1) => lidIds.has(p1.id) && x.g.munis.includes(p1.municipio_cod)).length
      const pc = Math.ceil(meta / st.vpc); const pl = Math.ceil(pc / st.cpl); return { id: x.g.id, meta, cont, lid: lidG, pc, pl, gap: pc - cont } }).sort((a, b) => b.gap - a.gap)
    const comRef = !!par.referencia
    const ok = Number(r.contatos_necessarios) === Math.ceil(st.votos / st.vpc) && Number(r.liderancas_necessarias) === Math.ceil(st.votos / st.vpc / st.cpl)
      && Number(r.contatos_hoje) === pessoasSemCand.length && Number(r.liderancas_hoje) === lidIds.size
      && r.por_regiao.every((x) => { const j = linhas.find((l) => l.id === x.regiao_id)
        return Number(x.contatos_hoje) === j.cont && Number(x.liderancas_hoje) === j.lid
          && (comRef ? Number(x.meta) === j.meta && Number(x.contatos_meta) === j.pc && Number(x.liderancas_meta) === j.pl && Number(x.falta) === j.gap : x.meta === null) })
      && (!comRef || r.por_regiao.map((x) => x.regiao_id).join() === linhas.map((l) => l.id).join())
    p.ok('Simular votos = protótipo', ok, `meta de ${st.votos} votos (${st.vpc} por contato, ${st.cpl} por liderança${comRef ? '' : ', sem referência'}): contatos ${r.contatos_necessarios}, lideranças ${r.liderancas_necessarias}, hoje ${r.contatos_hoje} e ${r.liderancas_hoje}`)
  }

  // Cenário gravado calcula igual às entradas; entrada fora da regra não grava.
  const gravado = salvos.find((x) => x.tipo === 'quociente')
  const r1 = await calcular(coord, { cenario: gravado.id })
  const r2 = await calcular(coord, { tipo: 'quociente', parametros: gravado.parametros })
  p.ok('Simular votos = protótipo', JSON.stringify({ ...r1, cenario: undefined, nome: undefined }) === JSON.stringify(r2), 'cenário gravado calcula igual às mesmas entradas')
  const ruins = [{ tipo: 'quociente', parametros: { vagas: 0, listas: [{ nome: 'A', votos: 1 }] } }, { tipo: 'quociente', parametros: { vagas: 3, listas: [] } },
    { tipo: 'dobradinha', parametros: { municipios: [{ cod: '9999999', nossos: 1, parceiro: 1 }] } }, { tipo: 'meta', parametros: { votos: -5 } }, { tipo: 'outro', parametros: {} }]
  const cods = []
  for (const r of ruins) cods.push(await erroDe(chamar(db, coord, 'select multiplica.cenario_gravar($1, $2) r', [{ nome: 'Cenário ruim', ...r }])))
  p.ok('Simular votos = protótipo', cods.every((c) => c === 'cenario_invalido'), `${cods.length} cenários fora da regra recusados com cenario_invalido (${cods.join(', ')})`)
}

// ---------- 9. perfil preso a uma região: rede e novos_14d das diretas contam só a região ----------
// Fica por último: muda o perfil Liderança de c1 direto na tabela (só neste banco de teste).
{
  const interior = (await q(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [camp.ana]))[0].id
  await q(`update multiplica.membro set regiao_id = $1 where id = $2`, [interior, lid.id])
  await q(`update multiplica.perfil set preso_a_regiao = true where id = (select perfil_id from multiplica.membro where id = $1)`, [lid.id])
  const r = await chamar(db, lid, 'select multiplica.rede_abrir($1) r')
  let iguais = 0
  for (const d of r.diretas) {
    const tr = await lista(lid, { sub_rede_de: d.id })
    const t14 = await lista(lid, { sub_rede_de: d.id, chave: 'novos_14d' })
    if (Number(d.rede) === tr && Number(d.novos_14d) === t14) iguais++
    else console.log(`  direta ${d.id.slice(0, 8)}: rede ${d.rede}, lista ${tr}; novos_14d ${d.novos_14d}, lista ${t14}`)
  }
  const tot = await lista(lid, {})
  p.ok('perfil preso a região', iguais === r.diretas.length && r.diretas.length > 0,
    `${iguais} de ${r.diretas.length} diretas da liderança presa ao Interior com rede e novos_14d iguais à lista sub_rede_de`)
  p.ok('perfil preso a região', Number(r.numeros.rede) === tot, `rede da liderança presa ao Interior ${r.numeros.rede}, lista ${tot}`)
}

process.exit(p.imprimir('Prova 14: números das telas da onda D') ? 1 : 0)
