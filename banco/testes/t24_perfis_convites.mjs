// Prova 24 (onda B1): perfil criado, convites, histórico, planilhas, plataforma e ligação com a organização.
import { bancoCompleto, placar, acessoDe, chamar, erroDe, novoAcesso, como } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const c1 = camp.ana
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
const lidNo = (await q('select pessoa_id from multiplica.membro where id = $1', [lid.id]))[0].pessoa_id
const f = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const e = (a, sql, args = []) => erroDe(f(a, sql, args))
const interior = (await q(`select id from multiplica.regiao where campanha_id = $1 and nivel = 0 order by nome desc limit 1`, [c1]))[0].id
const perfilDe = async (tipo) => (await q(`select id from multiplica.perfil where campanha_id = $1 and tipo = $2 and fixo`, [c1, tipo]))[0].id
const pfTotal = await perfilDe('acesso_total'), pfLider = await perfilDe('lideranca')

// ---------- 1. o perfil criado abre o que o destino diz, e só isso ----------
const AREAS = {
  equipe: [['equipe_listar($1)'], ['perfil_listar($1)']], historico: [['historico_listar($1)'], [`planilha($1, 'historico')`]],
  ajustes: [['campanha_abrir($1)']], pessoas: [['titular_listar($1)']],
}
for (const d of Object.keys(AREAS)) {
  const a = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', d], ver: true })
  for (const [outra, lista] of Object.entries(AREAS)) for (const [sql] of lista) {
    const r = await e(a, sql)
    p.ok('destino abre a área', outra === d ? r === null : r === 'sem_permissao', `perfil com ${d}: ${sql} ${r === null ? 'abre' : r}`)
  }
}
const pedido = (await q(`insert into multiplica.pedido_titular (campanha_id, pessoa_id, tipo, prazo_em) select campanha_id, id, 'excluir', now() from multiplica.pessoa
  where campanha_id = $1 and nivel = 5 and removido_em is null and municipio_cod in (select multiplica.regiao_municipios($2)) order by seq limit 1 returning id`, [c1, interior]))[0].id
await q(`insert into multiplica.pedido_titular (campanha_id, pessoa_id, tipo, prazo_em) select campanha_id, id, 'excluir', now() from multiplica.pessoa
  where campanha_id = $1 and nivel = 5 and removido_em is null and municipio_cod not in (select multiplica.regiao_municipios($2)) order by seq limit 2`, [c1, interior])
const gestor = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'historico', 'ajustes', 'planilhas'], ver: true, editar: true })
const leitor = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'convites', 'equipe', 'historico', 'ajustes'], ver: true })
const regional = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'convites', 'equipe', 'historico', 'ajustes'], ver: true, editar: true, preso: true }, { regiao: interior })
for (const [a, nome, n] of [[coord, 'Acesso total', 3], [gestor, 'perfil criado', 3], [regional, 'preso à região', 1]]) {
  const num = (await f(a, 'inicio($1)')).numeros.find((x) => x.chave === 'pedidos_abertos')
  const l = await f(a, 'titular_listar($1)')
  const pl = (await f(a, `planilha($1, 'numeros')`)).linhas.find((x) => x.chave === 'pedidos_abertos')
  p.ok('pedidos', Number(num?.valor) === n && l.total === n && Number(pl.valor) === n, `${nome}: número ${num?.valor}, lista ${l.total}, planilha ${pl?.valor}, esperado ${n}`)
}
p.ok('pedidos', !(await f(lid, 'inicio($1)')).numeros.some((x) => x.chave === 'pedidos_abertos') && await e(lid, 'titular_listar($1)') === 'sem_permissao', 'Liderança não tem o número nem a lista')
p.ok('pedidos', await e(leitor, 'titular_atender($1, $2)', [pedido]) === 'sem_permissao', 'sem editar, lê e não atende')
p.ok('pedidos', (await f(gestor, 'titular_atender($1, $2)', [pedido])).pedido === pedido, 'com editar, atende')
p.ok('pedidos', await e(gestor, 'titular_atender($1, $2)', [pedido]) === 'pedido_ja_atendido', 'pedido atendido responde pedido_ja_atendido')

// ---------- 2. gravar pede editar e a rede inteira; ninguém dá mais do que tem ----------
const GRAVA = [[`campanha_ajustar($1, '{"situacao":"ativa"}')`], [`meta_gravar($1, '{"alvo_tipo":"campanha","pessoas":900}')`], [`perfil_criar($1, '{"nome":"Perfil Menor Teste","destinos":["inicio"]}')`],
  [`equipe_incluir($1, 'Pessoa Nova Teste', 'nova.equipe@example.com', $2, null, $3)`, [pfLider, lidNo]]]
for (const [sql, args] of GRAVA) {
  p.ok('gravar na gestão', await e(leitor, sql, args) === 'sem_permissao', `sem editar: ${sql.slice(0, 24)}`)
  p.ok('gravar na gestão', await e(regional, sql, args) === 'sem_permissao', `preso à região: ${sql.slice(0, 24)}`)
  p.ok('gravar na gestão', await e(gestor, sql, args) === null, `com editar: ${sql.slice(0, 24)}`)
}
const membroCoord = coord.id, novoM = (await q(`select m.id from multiplica.membro m join multiplica.conta c on c.id = m.usuario where c.email = 'nova.equipe@example.com'`))[0].id
const maior = (await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'gastos'], financeiro: true, ver: true }))
for (const [nome, sql, args] of [
  ['incluir Acesso total', `equipe_incluir($1, 'Conta Forte Teste', 'forte@example.com', $2)`, [pfTotal]],
  ['incluir perfil com gastos', `equipe_incluir($1, 'Conta Forte Teste', 'forte@example.com', $2)`, [maior.perfil]],
  ['mudar o perfil para Acesso total', 'equipe_mudar($1, $2, $3)', [novoM, { perfil: pfTotal }]],
  ['mudar quem é Acesso total', 'equipe_mudar($1, $2, $3)', [membroCoord, { ativo: false }]],
  ['senha nova de quem é Acesso total', 'equipe_senha_nova($1, $2)', [membroCoord]],
  ['senha nova de quem vê gastos', 'equipe_senha_nova($1, $2)', [maior.id]],
  ['criar perfil com financeiro', `perfil_criar($1, '{"nome":"Perfil Caixa Teste","destinos":["inicio"],"financeiro":true}')`, []],
  ['criar perfil com destino a mais', `perfil_criar($1, '{"nome":"Perfil Simular Teste","destinos":["simular"]}')`, []],
  ['aumentar o próprio perfil', 'perfil_mudar($1, $2, $3)', [gestor.perfil, { financeiro: true }]],
]) {
  const r = await e(gestor, sql, args)
  p.ok('teto do perfil', r === 'perfil_acima_do_seu', `${nome}: ${r}`)
}
p.ok('teto do perfil', (await q(`select count(*)::int n from multiplica.conta where email = 'forte@example.com'`))[0].n === 0 && !(await q(`select financeiro f from multiplica.perfil where id = $1`, [gestor.perfil]))[0].f, 'nada do que foi recusado ficou gravado')
p.ok('teto do perfil', await e(gestor, 'equipe_mudar($1, $2, $3)', [novoM, { ativo: false }]) === null && await e(coord, 'equipe_mudar($1, $2, $3)', [maior.id, { ativo: true }]) === null, 'perfil que cabe muda; Acesso total muda todos')
const eqReg = await f(regional, 'equipe_listar($1)'), eqTot = await f(coord, 'equipe_listar($1)')
p.ok('teto do perfil', eqReg.some((m) => m.id === regional.id) && !eqReg.some((m) => m.id === membroCoord) && eqReg.length < eqTot.length, `preso à região vê ${eqReg.length} de ${eqTot.length} acessos`)

// ---------- 3. histórico: dia de São Paulo, corte avisado, perfil preso ----------
await q(`insert into multiplica.auditoria (campanha_id, membro, acao, alvo_tipo, quando) values
  ($1, $2, 'prova_dia', 'pessoa', timestamp '2026-11-10 23:30' at time zone 'America/Sao_Paulo'), ($1, $2, 'prova_dia', 'pessoa', timestamp '2026-11-11 00:30' at time zone 'America/Sao_Paulo')`, [c1, coord.id])
const dia = (d) => f(coord, 'historico_listar($1, $2)', [{ acao: 'prova_dia', desde: d, ate: d }]).then((r) => Number(r.total))
p.ok('histórico', await dia('2026-11-10') === 1 && await dia('2026-11-11') === 1, 'entrada das 23h30 fica no dia dela, no fuso de São Paulo')
p.ok('histórico', await e(coord, 'historico_listar($1, $2)', [{ desde: 'ontem' }]) === 'filtro_invalido', 'data inválida: filtro_invalido')
await q(`insert into multiplica.auditoria (campanha_id, membro, acao, quando) select $1, $2, 'prova_corte', timestamp '2026-09-01 12:00' at time zone 'America/Sao_Paulo' + (g % 40) * interval '1 day' from generate_series(1, 20050) g`, [c1, coord.id])
const inteira = await f(coord, `planilha($1, 'historico', '{"acao":"prova_corte"}')`)
p.ok('histórico', inteira.linhas.length === 20000 && inteira.total === 20050 && inteira.cortada === true && inteira.limite === 20000, `planilha com ${inteira.linhas.length} linhas, total ${inteira.total}, cortada ${inteira.cortada}`)
let partes = 0, cortes = 0
for (const [de, ate] of [['2026-09-01', '2026-09-20'], ['2026-09-21', '2026-10-31']]) { const r = await f(coord, `planilha($1, 'historico', $2)`, [{ acao: 'prova_corte', desde: de, ate }]); partes += r.linhas.length; if (r.cortada) cortes++ }
p.ok('histórico', partes === 20050 && cortes === 0, `2 períodos somam ${partes} linhas, sem corte`)
const tela = await f(coord, `historico_listar($1, '{"acao":"planilha"}')`), arq = await f(coord, `planilha($1, 'historico', '{"acao":"planilha"}')`)
p.ok('histórico', JSON.stringify(tela.linhas) === JSON.stringify(arq.linhas.slice(-tela.linhas.length)), 'a planilha traz as mesmas linhas da tela, com os mesmos campos')
const hReg = await f(regional, 'historico_listar($1)')
const dele = (await q(`select count(*)::int n from multiplica.auditoria where membro = $1`, [regional.id]))[0].n
p.ok('histórico', dele > 0 && Number(hReg.total) === dele && Number((await f(leitor, 'historico_listar($1)')).total) > 20000, 'preso à região vê só o que ele fez; o leitor da candidatura vê tudo')

// ---------- 4. planilhas registradas ----------
for (const k of ['perfis', 'metas', 'cenarios', 'aliados', 'acessos', 'equipe']) {
  const tela = await f(coord, `${{ perfis: 'perfil_listar', metas: 'meta_listar', cenarios: 'cenario_listar', aliados: 'aliado_listar', acessos: 'equipe_listar', equipe: 'equipe_listar' }[k]}($1)`)
  const r = await f(coord, 'planilha($1, $2)', [k])
  const h = (await q(`select alvo_id, detalhe from multiplica.auditoria where acao = 'planilha' order by id desc limit 1`))[0]
  p.ok('planilha registrada', JSON.stringify(r.linhas) === JSON.stringify(tela) && h.alvo_id === k && h.detalhe.linhas === tela.length, `${k}: ${r.linhas.length} linhas, iguais às da tela, no Histórico`)
}
const part = await acessoDe(db, 'partido-admin@example.com')
p.ok('planilha registrada', (await f(part, `planilha($1, 'acessos')`)).linhas.length > 0 && (await f(part, `planilha($1, 'perfis')`)).linhas.length > 0, 'a organização baixa acessos e perfis')
p.ok('planilha registrada', await e(coord, `planilha($1, 'outra')`) === 'planilha_invalida', 'planilha fora da lista: planilha_invalida')

// ---------- 5. plataforma ----------
const plat = await acessoDe(db, 'tesouraria.c1@example.com')
await q('insert into multiplica.plataforma_admin (conta_id) values ($1)', [plat.usuario])
const g = async (sql, args = []) => como(db, 'anon', plat.usuario, async (tx) => (await tx.query(`select multiplica.${sql} r`, args)).rows[0].r)
const res = await g('plataforma_resumo()')
const direto = (await q(`select count(*)::int rede_total, count(*) filter (where situacao = 'confirmado')::int confirmados, count(distinct municipio_cod)::int cidades,
  count(*) filter (where (entrada_em at time zone 'America/Sao_Paulo')::date > (now() at time zone 'America/Sao_Paulo')::date - 7)::int novos_7d from multiplica.pessoa where removido_em is null and papel <> 'candidato'`))[0]
const tot = Object.fromEntries(res.totais.numeros.map((x) => [x.chave, Number(x.valor)]))
p.ok('soma da plataforma', Object.entries(direto).every(([k, v]) => tot[k] === v), `rede ${tot.rede_total}, confirmados ${tot.confirmados}, 7 dias ${tot.novos_7d}, cidades ${tot.cidades}: iguais ao SQL direto`)
const porOrg = res.organizacoes.flatMap((o) => o.candidaturas), todas = [...porOrg, ...res.avulsas], unicas = [...new Map(todas.map((c) => [c.campanha_id, c])).values()]
const somaDe = (l, k) => l.reduce((s, c) => s + Number(c.numeros.find((n) => n.chave === k).valor), 0)
p.ok('soma da plataforma', todas.length > unicas.length && res.totais.candidaturas === unicas.length && tot.rede_total === somaDe(unicas, 'rede_total') && tot.liderancas === somaDe(unicas, 'liderancas') && tot.rede_total < somaDe(todas, 'rede_total'),
  `${res.totais.candidaturas} candidaturas em ${todas.length} linhas, porque há candidatura em 2 organizações: cada uma conta 1 vez (${tot.rede_total}; a soma repetida daria ${somaDe(todas, 'rede_total')})`)
p.ok('soma da plataforma', tot.cidades < somaDe(unicas, 'cidades'), `município conta 1 vez: ${tot.cidades}; somando por candidatura seriam ${somaDe(unicas, 'cidades')}`)
const pa = await g(`plataforma_planilha('acessos', $1)`, [c1])
const hp = (await q(`select conta_id, detalhe from multiplica.auditoria where acao = 'planilha' order by id desc limit 1`))[0]
p.ok('soma da plataforma', pa.linhas.length === (await g('plataforma_acessos($1)', [c1])).length && hp.conta_id === plat.usuario && hp.detalhe.qual === 'acessos', 'plataforma_planilha registra a baixa em nome da conta')
p.ok('soma da plataforma', await erroDe(g(`plataforma_planilha('acessos')`)) === 'alvo_nao_existe' && await erroDe(g(`plataforma_planilha('x')`)) === 'planilha_invalida'
  && await erroDe(como(db, 'anon', lid.usuario, (tx) => tx.query(`select multiplica.plataforma_planilha('administradores')`))) !== null, 'sem alvo, tipo errado e conta de fora são recusados')

// ---------- 6. ligação com a organização ----------
const c4 = await acessoDe(db, 'coordenacao.c4@example.com')
p.ok('ligação', (await f(c4, 'campanha_abrir($1)')).organizacoes.ligada === false, 'candidatura avulsa: ligada = falso')
const o1 = (await f(coord, 'campanha_abrir($1)')).organizacoes
p.ok('ligação', o1.ligada === true && o1.lista[0].nome === 'Partido Exemplo A', `c1 sabe que está ligada ao Partido (${JSON.stringify(o1)})`)
const frAdm = await acessoDe(db, 'frente-admin@example.com')
const o2 = (await f({ id: camp.bruno, usuario: frAdm.usuario }, 'campanha_abrir($1)')).organizacoes
p.ok('ligação', o2.ligada && o2.lista.length === 1 && !JSON.stringify(o2).includes('Partido'), `pela Frente, o Partido não aparece (${JSON.stringify(o2)})`)
const antesL = (await q(`select count(*)::int n from multiplica.auditoria where acao = 'organizacao_campanha_incluir'`))[0].n
const liga1 = await f(c4, `organizacao_campanha_incluir($1, 'frente-exemplo')`), liga2 = await f(c4, `organizacao_campanha_incluir($1, 'frente-exemplo')`)
const depoisL = (await q(`select count(*)::int n from multiplica.auditoria where acao = 'organizacao_campanha_incluir'`))[0].n
p.ok('ligação', JSON.stringify(liga1) === JSON.stringify(liga2) && depoisL === antesL + 1 && (await f(c4, 'campanha_abrir($1)')).organizacoes.ligada, 'o convite de candidatura liga; repetir devolve o mesmo e não grava outra linha')
await q(`delete from multiplica.organizacao_campanha where campanha_id = $1`, [camp.diego])
await q(`update multiplica.link set validade = now() - interval '1 hour' where slug = 'frente-exemplo'`)
p.ok('ligação', await e(c4, `organizacao_campanha_incluir($1, 'frente-exemplo')`) === 'link_vencido', 'convite vencido não liga')
await q(`update multiplica.link set validade = null where slug = 'frente-exemplo'`)
await q(`update multiplica.organizacao set ativo = false where slug = 'frente-exemplo'`)
p.ok('ligação', await e(c4, `organizacao_campanha_incluir($1, 'frente-exemplo')`) === 'link_inativo', 'organização desativada não liga')
await q(`update multiplica.organizacao set ativo = true where slug = 'frente-exemplo'`)

// ---------- 7. convites: quem liga, desliga e muda ----------
await f(coord, `link_criar($1, 'feira-de-prova', 'nomeado', 'Feira de prova')`)
await f(coord, `link_criar($1, 'do-lider-prova', 'nomeado', 'Do líder', $2)`, [lidNo])
const semPessoa = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'convites'], ver: true })
const outraNo = (await q(`select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 and id <> $2 and removido_em is null limit 1`, [c1, lidNo]))[0].id
await f(coord, `link_criar($1, 'de-outra-prova', 'nomeado', 'De outra', $2)`, [outraNo])
const ativo = async (s) => (await q('select ativo from multiplica.link where slug = $1', [s]))[0].ativo
for (const [nome, a, slug, pode] of [['Liderança, o próprio', lid, 'do-lider-prova', true], ['Liderança, o de outra', lid, 'de-outra-prova', false], ['Liderança, o da candidatura', lid, 'feira-de-prova', false],
  ['perfil sem editar e sem pessoa', semPessoa, 'feira-de-prova', false], ['perfil com editar', gestor, 'feira-de-prova', true], ['perfil com editar, de outra pessoa', gestor, 'de-outra-prova', true],
  ['perfil sem editar', leitor, 'de-outra-prova', false], ['preso à região, o da candidatura', regional, 'feira-de-prova', false], ['Acesso total', coord, 'de-outra-prova', true]]) {
  const r1 = await e(a, 'link_desativar($1, $2)', [slug]), d1 = await ativo(slug), r2 = await e(a, 'link_reativar($1, $2)', [slug]), d2 = await ativo(slug)
  p.ok('liga e desliga', pode ? r1 === null && !d1 && r2 === null && d2 : r1 === 'fora_do_escopo' && r2 === 'fora_do_escopo' && d1, `${nome}: ${pode ? 'pode' : 'não pode'} (${r1}, ${r2})`)
}
p.ok('liga e desliga', await e(semPessoa, `link_criar($1, 'sem-dono-prova', 'nomeado', 'Sem dono')`) === 'sem_permissao', 'perfil sem pessoa e sem editar não cria link sem dono')
p.ok('liga e desliga', await e(gestor, `link_criar($1, 'equipe-forte-prova', 'equipe', 'Equipe', null, $2)`, [pfTotal]) === 'perfil_acima_do_seu', 'convite de equipe também respeita o teto do perfil')
const ll = await f(gestor, 'link_listar($1)'), lc = await f(coord, 'link_listar($1)')
p.ok('liga e desliga', ll.length === lc.filter((l) => l.tipo !== 'pessoal').length && ll.every((l) => l.pode_mudar) && (await f(leitor, 'link_listar($1)')).every((l) => !l.pode_mudar), `perfil criado com Convites vê os ${ll.length} da candidatura; pode_mudar segue a permissão`)
p.ok('liga e desliga', (await f(lid, 'link_listar($1)')).every((l) => l.dono === lidNo), 'Liderança vê só os próprios')

const m1 = await f(coord, 'link_mudar($1, $2, $3)', ['feira-de-prova', { rotulo: '  Feira   nova ', dono: lidNo, validade: '2027-01-31' }])
const gl = (await q(`select rotulo, dono_pessoa, to_char(validade at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS') v from multiplica.link where slug = 'feira-de-prova'`))[0]
const au = (await q(`select detalhe d from multiplica.auditoria where acao = 'link_mudar' order by id desc limit 1`))[0].d
p.ok('link_mudar', gl.rotulo === 'Feira nova' && gl.dono_pessoa === lidNo && gl.v === '2027-01-31 23:59:59' && m1.rotulo === 'Feira nova', `nome, dono e prazo mudam (${JSON.stringify(gl)})`)
p.ok('link_mudar', au.antes.rotulo === 'Feira de prova' && au.depois.rotulo === 'Feira nova' && au.antes.dono === null && au.depois.dono === lidNo, 'o Histórico guarda antes e depois')
await f(coord, 'link_mudar($1, $2, $3)', ['feira-de-prova', { rotulo: 'Feira nova' }])
p.ok('link_mudar', (await q(`select count(*)::int n from multiplica.auditoria where acao = 'link_mudar'`))[0].n === 1, 'gravar o mesmo valor não gera outra linha')
await f(coord, 'link_mudar($1, $2, $3)', ['feira-de-prova', { dono: null, validade: null }])
p.ok('link_mudar', (await q(`select dono_pessoa is null and validade is null ok from multiplica.link where slug = 'feira-de-prova'`))[0].ok, 'nulo limpa dono e prazo')
const pessoal = (await q(`select slug from multiplica.link where dono_pessoa = $1 and tipo = 'pessoal'`, [lidNo]))[0].slug
for (const [nome, a, slug, d, esperado] of [['Liderança muda o nome do próprio', lid, 'do-lider-prova', { rotulo: 'Meu evento' }, null], ['Liderança não troca o dono', lid, 'do-lider-prova', { dono: null }, 'sem_permissao'],
  ['Liderança não muda o de outra', lid, 'de-outra-prova', { rotulo: 'X1' }, 'fora_do_escopo'], ['link pessoal não muda', lid, pessoal, { rotulo: 'X1' }, 'tipo_de_link_invalido'],
  ['prazo no passado', coord, 'feira-de-prova', { validade: '2020-01-01' }, 'validade_invalida'], ['prazo inválido', coord, 'feira-de-prova', { validade: 'amanhã' }, 'dados_invalidos'],
  ['nome vazio', coord, 'feira-de-prova', { rotulo: ' ' }, 'rotulo_invalido'], ['campo fora da lista', coord, 'feira-de-prova', { slug: 'x' }, 'campo_nao_editavel'], ['nada a mudar', coord, 'feira-de-prova', {}, 'dados_invalidos'],
  ['dono de outra candidatura', coord, 'feira-de-prova', { dono: (await q(`select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 limit 1`, [camp.bruno]))[0].id }, 'fora_do_escopo'], ['link que não existe', coord, 'nao-existe-prova', { rotulo: 'X1' }, 'fora_do_escopo']]) {
  const r = await e(a, 'link_mudar($1, $2, $3)', [slug, d])
  p.ok('link_mudar', r === esperado, `${nome}: ${r}`)
}

// ---------- 8. números por dia ----------
const forte = lc.filter((l) => l.tipo === 'nomeado').sort((a, b) => b.cadastros - a.cadastros)[0]
const hoje = (await q(`select (now() at time zone 'America/Sao_Paulo')::date::text d, ((now() at time zone 'America/Sao_Paulo')::date - 364)::text de`))[0]
const ano = await f(coord, 'link_dias($1, $2, $3, $4)', [forte.slug, hoje.de, hoje.d])
const sqlDia = Object.fromEntries((await q(`select to_char(entrada_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') d, count(*)::int n from multiplica.pessoa where link_slug = $1 and removido_em is null and papel <> 'candidato' group by 1`, [forte.slug])).map((r) => [r.d, r.n]))
p.ok('números por dia', ano.dias.length === 365 && Number(ano.cadastros) === Number(forte.cadastros) && ano.dias.every((d) => Number(d.cadastros) === (sqlDia[d.dia] || 0)), `365 dias, ${ano.cadastros} cadastros, dia a dia iguais ao SQL direto e ao total do convite`)
const mes = await f(coord, 'link_dias($1, $2)', [forte.slug])
p.ok('números por dia', mes.dias.length === 30 && forte.dias.every((d) => { const x = mes.dias.find((y) => y.dia === d.dia); return Number(x.cadastros) === Number(d.cadastros) && Number(x.visitas) === Number(d.visitas) }), 'sem período: 30 dias, iguais aos de link_listar')
p.ok('números por dia', Number((await f(coord, 'pessoas_listar($1, $2)', [ano.filtro])).total) === Number(ano.cadastros), 'o filtro do período abre a lista com o mesmo total')
for (const [de, ate] of [['2026-02-01', '2026-01-01'], ['2024-01-01', '2026-01-01']]) p.ok('números por dia', await e(coord, 'link_dias($1, $2, $3, $4)', [forte.slug, de, ate]) === 'periodo_invalido', `${de} a ${ate}: periodo_invalido`)
p.ok('números por dia', await e(lid, 'link_dias($1, $2)', [forte.slug]) === (forte.dono === lidNo ? null : 'fora_do_escopo'), 'Liderança não abre os números do convite de outra pessoa')
p.ok('números por dia', (await f(part, `link_dias($1, 'partido-exemplo-a')`)).dias.length === 30, 'a organização abre os números do próprio convite')

process.exit(p.imprimir('Prova 24: perfis, convites, histórico, plataforma') ? 1 : 0)
