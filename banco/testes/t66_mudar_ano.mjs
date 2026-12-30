// Prova 66 (onda B19): migração 84. O ano da eleição muda em "Mudar dados", pela organização e pela plataforma. Confere a faixa
// (do ano de hoje a 8 anos à frente), o antes e o depois na auditoria, que trocar só o cargo não troca o ano, e a permissão:
// quem hoje não muda o cargo é recusado também ao mandar o ano, com o mesmo erro.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe, novoAcesso } from './base.mjs'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0])[0]
const camp = Object.fromEntries((await q('select slug, id from multiplica.campanha')).map((r) => [r.slug.split('-')[0], r.id]))
const org = Object.fromEntries((await q('select slug, id from multiplica.organizacao')).map((r) => [r.slug, r.id]))
const pi = await um(`select multiplica.plataforma_iniciar('Plataforma Ano Exemplo', 'plataforma.ano@example.com') r`)
await q('update multiplica.conta set trocar_senha = false where id = $1', [pi.conta])
const partA = await acessoDe(db, 'partido-admin@example.com'), frente = await acessoDe(db, 'frente-admin@example.com')
const ajustar = (a, c, d) => chamar(db, a, 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [c, d])
const plat = (conta, c, d) => como(db, 'anon', conta, async (tx) => (await tx.query('select multiplica.plataforma_candidatura_mudar($1, $2) r', [c, d])).rows[0].r)
const anoDe = (c) => um('select eleicao_ano from multiplica.campanha where id = $1', [c])
const trilha = (acao, c) => q('select detalhe from multiplica.auditoria where acao = $1 and campanha_id = $2 order by id desc', [acao, c])
const hoje = await um('select extract(year from multiplica.dia_br(now()))::int')

/* ---------- a troca ---------- */
const antes = await anoDe(camp.ana), alvo = antes === hoje + 4 ? hoje + 3 : hoje + 4
const r = await ajustar(partA, camp.ana, { eleicao_ano: alvo })
p.ok('organização', await anoDe(camp.ana) === alvo && r.dados.eleicao_ano === alvo && r.candidatura.eleicao_ano === alvo, `o Partido troca ${antes} por ${alvo}`)
p.ok('organização', r.editaveis.includes('eleicao_ano'), 'a resposta diz que o ano é editável')
const [a1] = await trilha('organizacao_candidatura_ajustar', camp.ana)
p.ok('auditoria', JSON.stringify(a1.detalhe) === JSON.stringify({ antes: { eleicao_ano: antes }, depois: { eleicao_ano: alvo } }), `antes e depois, só do que mudou: ${JSON.stringify(a1.detalhe)}`)
const n1 = (await trilha('organizacao_candidatura_ajustar', camp.ana)).length
await ajustar(partA, camp.ana, { eleicao_ano: alvo })
p.ok('auditoria', (await trilha('organizacao_candidatura_ajustar', camp.ana)).length === n1, 'o mesmo ano não vira linha nova')
const rF = await ajustar(frente, camp.bruno, { eleicao_ano: hoje + 2 })
p.ok('organização', await anoDe(camp.bruno) === hoje + 2 && rF.editaveis.join() === 'cargo,ufs,municipio,eleicao_ano', 'a Frente, que muda o cargo, troca o ano')
const hF = await chamar(db, { id: camp.bruno, usuario: frente.usuario }, 'select multiplica.historico_listar($1) r')
p.ok('auditoria', hF.linhas.some((l) => l.acao === 'organizacao_candidatura_ajustar' && l.detalhe?.depois?.eleicao_ano === hoje + 2), 'o Histórico visto pela Frente mostra a troca')
const rP = await plat(pi.conta, camp.diego, { eleicao_ano: String(hoje + 1) })
p.ok('plataforma', await anoDe(camp.diego) === hoje + 1 && rP.eleicao_ano === hoje + 1, 'a plataforma troca o ano, também quando vem como texto')
const [a2] = await trilha('plataforma_candidatura_mudar', camp.diego)
p.ok('auditoria', a2.detalhe.depois.eleicao_ano === hoje + 1 && Number.isInteger(a2.detalhe.antes.eleicao_ano), 'a plataforma grava o antes e o depois')
const resumo = await como(db, 'anon', pi.conta, async (tx) => (await tx.query('select multiplica.plataforma_resumo() r')).rows[0].r)
const todas = [...resumo.organizacoes.flatMap((o) => o.candidaturas), ...resumo.avulsas], anos = new Map((await q('select id, eleicao_ano from multiplica.campanha')).map((x) => [x.id, x.eleicao_ano]))
p.ok('plataforma', todas.length > 0 && todas.every((c) => c.eleicao_ano === anos.get(c.campanha_id)), `plataforma_resumo traz o ano de cada candidatura (${todas.length} linhas)`)

/* ---------- a pessoa decide ---------- */
const municipio = await um(`select cod_ibge from multiplica.municipio where uf = 'SP' order by 1 limit 1`)
const cargo0 = await um('select cargo from multiplica.campanha where id = $1', [camp.ana])
await ajustar(partA, camp.ana, { cargo: 'vereador', municipio })
p.ok('cargo e ano', await anoDe(camp.ana) === alvo, 'trocar só o cargo não troca o ano')
await ajustar(partA, camp.ana, { cargo: cargo0, municipio: null, eleicao_ano: hoje })
const [a3] = await trilha('organizacao_candidatura_ajustar', camp.ana)
p.ok('cargo e ano', await anoDe(camp.ana) === hoje && a3.detalhe.depois.cargo === cargo0 && a3.detalhe.depois.eleicao_ano === hoje, 'os 2 juntos viram 1 linha na auditoria')

/* ---------- a faixa ---------- */
for (const bom of [hoje, hoje + 8]) p.ok('faixa', (await ajustar(partA, camp.ana, { eleicao_ano: bom })).dados.eleicao_ano === bom, `aceita ${bom}`)
const guardado = JSON.stringify(await q('select * from multiplica.campanha order by id'))
const texto = async (f) => { try { await f; return null } catch (e) { return [e.message, e.detail, e.hint].join(' ') } }
for (const ruim of [hoje - 1, hoje + 9, 0, -2028, 2028.5, 99999, '', ' ', 'abc', '20 28', null, true, [hoje], { ano: hoje }]) {
  const e1 = await erroDe(ajustar(partA, camp.ana, { eleicao_ano: ruim })), e2 = await erroDe(plat(pi.conta, camp.ana, { eleicao_ano: ruim }))
  p.ok('faixa', e1 === 'ano_invalido' && e2 === 'ano_invalido', `recusa ${JSON.stringify(ruim)} nos 2 caminhos (${e1}, ${e2})`)
}
p.ok('faixa', (await texto(ajustar(partA, camp.ana, { eleicao_ano: hoje + 9 }))).includes(`O ano da eleição vai de ${hoje} a ${hoje + 8}.`), 'a mensagem diz a faixa')
p.ok('faixa', (await erroDe(ajustar(partA, camp.ana, { cargo: 'governador', eleicao_ano: hoje + 9 }))) === 'ano_invalido', 'ano ruim com cargo bom não grava nada')

/* ---------- ano que já ficou para trás ---------- */
p.ok('faixa', JSON.stringify(await q('select * from multiplica.campanha order by id')) === guardado, 'nenhuma recusa mudou candidatura')
await q('update multiplica.campanha set eleicao_ano = 2024 where id = $1', [camp.ana])
await ajustar(partA, camp.ana, { numero: '9704' })
p.ok('cargo e ano', await anoDe(camp.ana) === 2024, 'candidatura de eleição passada muda outro dado sem precisar trocar o ano')

/* ---------- permissão: quem não muda o cargo não muda o ano ---------- */
const O = { organizacao: org['partido-exemplo-a'] }, K = { campanha: camp.ana }
const completo = { destinos: ['candidaturas'], ver: true, editar: true, financeiro: true }
const naCandidatura = await q(`select u.email, f.nome from multiplica.membro m join multiplica.conta u on u.id = m.usuario join multiplica.perfil f on f.id = m.perfil_id where m.campanha_id = $1 and m.ativo order by 1`, [camp.ana])
const quem = [...await Promise.all(naCandidatura.map(async (x) => [`candidatura, ${x.nome} (${x.email})`, await acessoDe(db, x.email)]))]
quem.push(['organização, só números', await acessoDe(db, 'frente-numeros@example.com'), camp.bruno])
quem.push(['organização, perfil criado que edita e vê tudo', await novoAcesso(db, O, completo)], ['organização, perfil criado que só lê', await novoAcesso(db, O, { ...completo, editar: false })])
quem.push(['candidatura, perfil criado que edita e vê tudo', await novoAcesso(db, K, completo)], ['candidatura, perfil criado só da própria rede', await novoAcesso(db, K, { ...completo, financeiro: false, so_rede: true }, { pessoa: await um(`select id from multiplica.pessoa where campanha_id = $1 and removido_em is null and papel = 'apoiador' order by seq limit 1`, [camp.ana]) })])
quem.push(['Partido, pelo acesso da candidatura', { id: camp.ana, usuario: partA.usuario }], ['outro Partido', await acessoDe(db, 'partido-b-admin@example.com')], ['Frente, em candidatura que não é dela', frente], ['conta sem este acesso', { id: partA.id, usuario: frente.usuario }])
const foto = JSON.stringify(await q('select * from multiplica.campanha order by id')), linhas = await um('select count(*)::int from multiplica.auditoria')
console.log('\nquem não muda os dados de cima, ao mandar o ano:')
for (const [nome, a, c = camp.ana] of quem) {
  const doCargo = await erroDe(ajustar(a, c, { cargo: 'depest' })), doAno = await erroDe(ajustar(a, c, { eleicao_ano: hoje + 4 }))
  const naPlat = await erroDe(plat(a.usuario, c, { eleicao_ano: hoje + 4 }))
  const nosAjustes = await erroDe(chamar(db, a, 'select multiplica.campanha_ajustar($1, $2) r', [{ eleicao_ano: hoje + 4 }]))
  console.log(`  ${nome}: ${doAno}; pela plataforma: ${naPlat}; em Ajustes: ${nosAjustes}`)
  p.ok('permissão', ['sem_permissao', 'fora_do_escopo'].includes(doAno) && doAno === doCargo && naPlat === 'sem_permissao' && !!nosAjustes, `${nome}: ano ${doAno}, cargo ${doCargo}, plataforma ${naPlat}, Ajustes ${nosAjustes}`)
}
for (const papel of ['anon', 'authenticated']) {
  p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, partA.usuario, (tx) => tx.query('select multiplica.candidatura_gravar($1, $2, false)', [camp.ana, { eleicao_ano: hoje }])))), `${papel}: candidatura_gravar é interna`)
  p.ok('permissão', (await erroDe(como(db, papel, null, (tx) => tx.query('select multiplica.organizacao_candidatura_ajustar($1, $2, $3)', [partA.id, camp.ana, { eleicao_ano: hoje }])))) === 'sessao_invalida', `${papel} sem sessão é recusado`)
}
p.ok('permissão', JSON.stringify(await q('select * from multiplica.campanha order by id')) === foto && await um('select count(*)::int from multiplica.auditoria') === linhas, 'nenhuma recusa mudou candidatura nem auditoria')
process.exit(p.imprimir('Prova 66: trocar o ano da eleição depois de criada a candidatura') ? 1 : 0)
