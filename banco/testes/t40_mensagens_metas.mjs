// Prova 40 (onda B5): autorização de mensagens, ritmo da meta, marca da prestação de contas e fonte do cenário.
// 1. A autorização calculada aqui, sobre as linhas cruas de consentimento, bate com o filtro, com a linha da pessoa, com
//    as planilhas e com as ações de Hoje, para 5 perfis. Quem não autorizou não aparece em nenhuma ação que pede mensagem.
// 2. O banco recusa o registro de contato por mensagem com quem não autorizou. Parar as mensagens em Meus dados vale na hora.
// 3. Entradas de 7 dias de cada meta = total da lista da meta com o grupo novos_7d. 4. lancado_spce antes e depois da aprovação.
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe, novoAcesso } from './base.mjs'

const db = await bancoCompleto({ exemplo: true }), p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const c1 = (await q('select campanha_id c from multiplica.membro where id = $1', [coord.id]))[0].c
const regiao = (await q(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1]))[0].id
const preso = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'planilhas', 'ajustes'], ver: true, editar: true, preso: true }, { regiao })
const semDado = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'planilhas', 'ajustes'] })
// a organização que abre a candidatura passa o id dela como acesso
const partido = await acessoDe(db, 'partido-admin@example.com'), daOrg = (await q(`select v.campanha_id c from multiplica.organizacao_campanha v join multiplica.membro m on m.organizacao_id = v.organizacao_id where m.id = $1 and v.situacao = 'ativa' limit 1`, [partido.id]))[0].c
// 1 pessoa que autorizou e retirou: conta como quem não autorizou
const alvo = (await q(`select p.id from multiplica.pessoa p join multiplica.consentimento k on k.pessoa_id = p.id and k.tipo = 'mensagens' where p.campanha_id = $1 and p.papel <> 'candidato' and p.removido_em is null order by p.seq limit 1`, [c1]))[0].id
await q(`update multiplica.consentimento set revogado_em = now() where pessoa_id = $1 and tipo = 'mensagens'`, [alvo])
// a 2ª conta: as linhas cruas, sem a função nem o filtro
const autorizou = async () => new Set((await q(`select pessoa_id id from multiplica.consentimento where tipo = 'mensagens' and revogado_em is null`)).map((x) => x.id))
const comContato = async () => new Set((await q('select pessoa_id id from multiplica.contato_feito')).map((x) => x.id))
const todas = async (a, f) => (await fn(a, `planilha($1, 'pessoas', $2)`, [f])).linhas

for (const [quem, a] of [['Acesso total', coord], ['Liderança', lider], ['preso à região', preso], ['sem dado pessoal', semDado], ['Partido na candidatura', { id: daOrg, usuario: partido.usuario }]]) {
  const sim = await autorizou(), falou = await comContato(), rede = await todas(a, {})
  p.ok('linha da pessoa', rede.length > 0 && rede.every((l) => l.mensagens === sim.has(l.id)), `${quem}: planilha, ${rede.length} linhas`)
  const lista = await fn(a, 'pessoas_listar($1, $2, 1)', [{}])
  p.ok('linha da pessoa', lista.linhas.every((l) => l.mensagens === sim.has(l.id)), `${quem}: lista`)
  for (const [valor, serve] of [['mensagens', (l) => sim.has(l.id)], ['sem_mensagens', (l) => !sim.has(l.id)]]) {
    const espera = rede.filter(serve).length, f = { consentimento: valor }
    p.ok('filtro', (await fn(a, 'pessoas_listar($1, $2, 1)', [f])).total === espera && espera > 0, `${quem}, ${valor}: lista ${espera}`)
    p.ok('filtro', (await fn(a, `mapa_dados($1, 'rede_total', null, $2)`, [f])).total === espera, `${quem}, ${valor}: mapa`)
    p.ok('filtro', (await fn(a, 'rede_abrir($1, null, $2, true)', [f])).total === espera, `${quem}, ${valor}: árvore`)
    p.ok('filtro', (await todas(a, f)).every((l) => l.mensagens === (valor === 'mensagens')), `${quem}, ${valor}: planilha`)
  }
  const h = await fn(a, 'inicio($1)', []), sete = (await fn(a, 'pessoas_listar($1, $2, 1)', [{ chave: 'novos_7d', consentimento: 'mensagens' }])).total
  const chamar7 = { sem_contato: rede.filter((l) => sim.has(l.id) && !falou.has(l.id)).length, novos_7d: sete }
  for (const x of h.acoes.filter((y) => y.chave in chamar7)) {
    const ls = await todas(a, x.filtro)
    p.ok('ações de Hoje', x.valor === chamar7[x.chave] && ls.length === x.valor && ls.every((l) => sim.has(l.id)), `${quem}, ${x.chave}: ${x.valor}, ${chamar7[x.chave]}, lista ${ls.length}`)
    p.ok('ações de Hoje', /autoriz(ou|aram) mensagens\.$/.test(x.texto) && x.texto.includes(x.valor.toLocaleString('pt-BR')), x.texto)
  }
  p.ok('ações de Hoje', chamar7.sem_contato === 0 || h.acoes.some((x) => x.chave === 'sem_contato') || h.acoes.length === 3, `${quem}: a ação de chamar aparece`)
}
p.ok('filtro', await erroDe(fn(coord, 'pessoas_listar($1, $2, 1)', [{ consentimento: 'qualquer' }])) === 'filtro_invalido', 'valor desconhecido é recusado')
p.ok('filtro', (await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.listas_cadastro() r')).rows[0].r)).autorizacoes.map((x) => x.chave).join() === 'mensagens,sem_mensagens', 'listas_cadastro traz as 2 opções')

// ---------- contato por mensagem ----------
const sim = await autorizou(), gente = await todas(coord, {}), com = gente.filter((l) => sim.has(l.id)).slice(0, 2).map((l) => l.id), v = { resultado: 'respondeu' }
const contatos = async () => Number((await q('select count(*) n from multiplica.contato_feito'))[0].n)
const n0 = await contatos()
for (const [quem, a, ids] of [['1 pessoa', coord, [alvo]], ['escolha com 1 sem autorização', coord, [...com, alvo]]]) {
  p.ok('contato', await erroDe(fn(a, `pessoa_acao($1, $2, 'registrar_contato', $3)`, [ids, { ...v, tipo: 'mensagem' }])) === 'mensagem_sem_autorizacao', quem)
}
const daLider = (await todas(lider, { consentimento: 'sem_mensagens' }))[0].id
p.ok('contato', await erroDe(fn(lider, `pessoa_acao($1, $2, 'registrar_contato', $3)`, [[daLider], { ...v, tipo: 'mensagem' }])) === 'mensagem_sem_autorizacao', 'Liderança')
p.ok('contato', (await contatos()) === n0, 'a recusa não grava nada')
for (const tipo of ['ligacao', 'visita', 'evento']) p.ok('contato', (await fn(coord, `pessoa_acao($1, $2, 'registrar_contato', $3)`, [[alvo], { ...v, tipo }])).afetadas === 1, `${tipo} vale para quem não autorizou`)
p.ok('contato', (await fn(coord, `pessoa_acao($1, $2, 'registrar_contato', $3)`, [com, { ...v, tipo: 'mensagem' }])).afetadas === 2, 'mensagem para quem autorizou')

// ---------- parar as mensagens em Meus dados ----------
const t = (await q(`select l.slug, p.celular_e164 cel, p.id from multiplica.link l join multiplica.pessoa p on p.id = l.dono_pessoa join multiplica.consentimento k on k.pessoa_id = p.id and k.tipo = 'mensagens' and k.revogado_em is null
  where p.campanha_id = $1 and l.tipo = 'pessoal' and p.papel <> 'candidato' and p.removido_em is null and p.celular_e164 like '%55%' order by p.seq limit 1`, [c1]))[0]
const antes = (await fn(coord, 'pessoas_listar($1, $2, 1)', [{ consentimento: 'mensagens' }])).total
await como(db, 'anon', null, (tx) => tx.query(`select multiplica.titular_pedir($1, 'BR', $2, 'parar_mensagens')`, [t.slug, t.cel.replace(/^\+?55/, '')]))
p.ok('Meus dados', (await fn(coord, 'pessoas_listar($1, $2, 1)', [{ consentimento: 'mensagens' }])).total === antes - 1, 'sai do filtro na hora')
p.ok('Meus dados', (await fn(coord, 'pessoa_abrir($1, $2)', [t.id])).mensagens === false, 'a ficha diz que não autorizou')
p.ok('Meus dados', await erroDe(fn(coord, `pessoa_acao($1, $2, 'registrar_contato', $3)`, [[t.id], { ...v, tipo: 'mensagem' }])) === 'mensagem_sem_autorizacao', 'o banco recusa a mensagem')

// ---------- ritmo da meta ----------
await q(`update multiplica.campanha set meta_pessoas = 5000, meta_ate = (now() at time zone 'America/Sao_Paulo')::date + 10 where id = $1`, [c1])
const mun = gente[0].municipio_cod, dia = (n) => new Date(Date.now() - 3 * 36e5 + n * 864e5).toISOString().slice(0, 10)
await fn(coord, 'meta_gravar($1, $2)', [{ alvo_tipo: 'regiao', alvo_id: regiao, pessoas: 500, ate: dia(1) }])
await fn(coord, 'meta_gravar($1, $2)', [{ alvo_tipo: 'municipio', alvo_id: mun, pessoas: 90 }])
await fn(coord, 'meta_gravar($1, $2)', [{ alvo_tipo: 'pessoa', alvo_id: lider ? (await q('select pessoa_id p from multiplica.membro where id = $1', [lider.id]))[0].p : null, pessoas: 60, ate: dia(20) }])
const metas = await fn(coord, 'meta_listar($1)', [])
p.ok('metas', new Set(metas.map((m) => m.alvo_tipo)).size === 4, `${metas.length} metas, os 4 tipos`)
for (const m of metas) {
  const sete = (await fn(coord, 'pessoas_listar($1, $2, 1)', [{ ...m.filtro, chave: 'novos_7d' }])).total
  p.ok('metas', m.entradas_7d === sete, `${m.alvo_tipo}: ${m.entradas_7d} e lista ${sete}`)
  p.ok('metas', m.dias_restantes === (m.ate ? Math.round((Date.parse(m.ate) - Date.parse(dia(0))) / 864e5) : null), `${m.alvo_tipo}: ${m.dias_restantes} dias até ${m.ate}`)
}
const h = await fn(coord, 'inicio($1)', []), mc = metas.find((m) => m.alvo_tipo === 'campanha')
p.ok('metas', h.meta.entradas_7d === mc.entradas_7d && h.meta.dias_restantes === 10 && h.meta.ate === mc.ate && h.meta.valor === mc.atual, 'Hoje e Metas com os mesmos números')

// ---------- lançado na prestação de contas ----------
const g = await fn(coord, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'material', valor_combinado: 100 }])
const marca = async () => (await fn(coord, 'gasto_listar($1)', [])).gastos.find((x) => x.id === g).lancado_spce
const muda = (d) => fn(coord, 'gasto_mudar($1, $2, $3)', [g, d])
p.ok('gastos', (await fn(coord, 'gasto_listar($1)', [])).muda_spce === true && (await marca()) === false, 'a lista diz que a marca muda')
await muda({ lancado_spce: true }); p.ok('gastos', await marca(), 'marca antes da aprovação')
await q(`update multiplica.gasto set aprovado_por = (select id from multiplica.membro where campanha_id = $2 and id <> registrado_por limit 1), aprovado_em = now() where id = $1`, [g, c1])
await muda({ lancado_spce: false }); p.ok('gastos', !(await marca()), 'desmarca depois da aprovação')
for (const d of [{ valor_combinado: 5 }, { lancado_spce: true, valor_combinado: 5 }, {}]) p.ok('gastos', await erroDe(muda(d)) === 'gasto_ja_aprovado', JSON.stringify(d))
for (const d of ['sim', null, 1]) p.ok('gastos', await erroDe(muda({ lancado_spce: d })) === 'dados_invalidos', `valor ${d}`)
const aud = await q(`select detalhe d from multiplica.auditoria where acao = 'gasto_mudar' and alvo_id = $1 order by id`, [g])
p.ok('gastos', aud.length === 2 && aud.some((x) => x.d.antes.lancado_spce === false && x.d.depois.lancado_spce === true) && aud.some((x) => x.d.antes.lancado_spce === true && x.d.depois.lancado_spce === false), 'auditoria com antes e depois')
p.ok('gastos', await erroDe(fn(semDado, 'gasto_mudar($1, $2, $3)', [g, { lancado_spce: true }])) === 'sem_permissao', 'sem financeiro não marca')

// ---------- fonte do cenário ----------
const par = { vagas: 10, nossa: 0, listas: [{ nome: 'Lista A', votos: 1000 }, { nome: 'Lista B', votos: 700 }] }
const gravar = (fonte) => fn(coord, 'cenario_gravar($1, $2)', [{ tipo: 'quociente', nome: 'Cenário com fonte', parametros: { ...par, fonte } }])
const { id } = await gravar('TSE, resultado de 2022')
p.ok('cenário', (await fn(coord, 'cenario_listar($1)', [])).find((x) => x.id === id).parametros.fonte === 'TSE, resultado de 2022', 'guarda e devolve a fonte')
for (const f of ['', '  ', 'a'.repeat(161), 7, null]) p.ok('cenário', await erroDe(gravar(f)) === 'cenario_invalido', `fonte ${String(f).slice(0, 10)}`)
const conta = (x) => fn(coord, 'cenario_calcular($1, $2)', [{ tipo: 'quociente', parametros: x }])
p.ok('cenário', JSON.stringify(await conta(par)) === JSON.stringify(await conta({ ...par, fonte: 'TSE' })), 'a fonte não muda a conta')
process.exit(p.imprimir('Prova 40: mensagens, ritmo da meta, prestação de contas e fonte do cenário') ? 1 : 0)
