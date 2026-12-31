// Prova 52 (onda B9): gastos só para quem tem a permissão financeira.
// 1. Quem dá: só o Acesso total, com linha na auditoria. 2. Não combina com área restrita. 3. A varredura: cada função que a tela
// chama, por perfil sem a permissão, e nenhuma resposta (nem texto de erro) traz palavra, valor, identificador ou nome de perfil
// financeiro. A mesma varredura com a volta da 69 e da 68 acha o defeito antigo: ela enxerga o que procura.
import { bancoCompleto, aplicar, placar, acessoDe, chamar, como, erroDe, novoAcesso, arquivos } from './base.mjs'

const p = placar(), db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const partido = await acessoDe(db, 'partido-admin@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id])
const org = await um('select organizacao_id from multiplica.membro where id = $1', [partido.id])
const daOrg = await um(`select campanha_id from multiplica.organizacao_campanha where organizacao_id = $1 and situacao = 'ativa' limit 1`, [org])
const regiao = await um('select id from multiplica.regiao where campanha_id = $1 limit 1', [c1])
const pessoa = await um('select pessoa_id from multiplica.membro where id = $1', [lider.id])
const todos = ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'simular', 'planilhas', 'historico', 'ajustes']

// ---------- 1. quem dá a permissão ----------
const pf = (nome, extra = {}) => ({ nome, destinos: ['inicio', 'pessoas'], ver_dados_pessoais: true, editar: true, ...extra })
const tesouraria = await fn(coord, 'perfil_criar($1, $2)', [pf('Tesouraria Nove', { destinos: ['inicio', 'gastos'], financeiro: true })])
p.ok('quem dá', (await um('select financeiro from multiplica.perfil where id = $1', [tesouraria])) === true, 'Acesso total cria perfil com a permissão')
p.ok('quem dá', (await um(`select detalhe ->> 'financeiro' from multiplica.auditoria where acao = 'perfil_criar' and alvo_id = $1`, [tesouraria])) === 'true', 'a auditoria registra')
const comFin = await novoAcesso(db, { campanha: c1 }, { destinos: [...todos, 'gastos'], ver: true, editar: true, financeiro: true })
const semFin = await novoAcesso(db, { campanha: c1 }, { destinos: todos, ver: true, editar: true })
for (const [quem, a] of [['perfil com a permissão, sem Acesso total', comFin], ['perfil sem a permissão', semFin]]) {
  p.ok('quem dá', await erroDe(fn(a, 'perfil_criar($1, $2)', [pf('Outro Caixa', { financeiro: true })])) === 'perfil_acima_do_seu', `${quem}: não cria perfil com ela`)
  p.ok('quem dá', await erroDe(fn(a, 'perfil_criar($1, $2)', [pf('Outro Caixa', { destinos: ['gastos'] })])) === 'perfil_telas_invalidas', `${quem}: "gastos" responde como tela que não existe`)
  const novo = await fn(a, 'perfil_criar($1, $2)', [pf(`Apoio de ${quem}`.slice(0, 40), { financeiro: false })])
  p.ok('quem dá', await erroDe(fn(a, 'perfil_mudar($1, $2, $3)', [novo, { financeiro: true }])) === 'perfil_acima_do_seu', `${quem}: não liga a permissão num perfil`)
  p.ok('quem dá', await erroDe(fn(a, 'perfil_mudar($1, $2, $3)', [tesouraria, { nome: 'Nome Novo' }])) === 'perfil_acima_do_seu', `${quem}: não muda perfil que a tem`)
  p.ok('quem dá', await erroDe(fn(a, `equipe_incluir($1, 'Pessoa Prova Nove', 'nove@example.com', $2)`, [tesouraria])) === 'perfil_acima_do_seu', `${quem}: não inclui acesso com ela`)
  p.ok('quem dá', await erroDe(fn(a, `link_criar($1, 'equipe-nove', 'equipe', 'Equipe nove', null, $2)`, [tesouraria])) === 'perfil_acima_do_seu', `${quem}: não cria convite de equipe com ela`)
  p.ok('quem dá', await erroDe(fn(a, 'equipe_mudar($1, $2, $3)', [comFin.id === a.id ? semFin.id : lider.id, { perfil: tesouraria }])) === 'perfil_acima_do_seu', `${quem}: não troca o perfil de ninguém por ela`)
}
// administradora da plataforma sem acesso a nenhuma candidatura
const plataforma = { id: c1, usuario: await um(`insert into multiplica.conta (email, nome, senha_hash, trocar_senha) values ('plataforma.nove@example.com', 'Plataforma Prova Nove', extensions.crypt('x', extensions.gen_salt('bf', 4)), false) returning id`) }
await q('insert into multiplica.plataforma_admin (conta_id) values ($1)', [plataforma.usuario])
const daPlataforma = (sql, args = []) => como(db, 'anon', plataforma.usuario, async (tx) => (await tx.query(`select multiplica.${sql} r`, args)).rows[0].r)
p.ok('quem dá', await erroDe(daPlataforma(`plataforma_acesso_incluir($1, 'Pessoa Prova Dez', 'dez@example.com', $2)`, [c1, tesouraria])) === 'perfil_de_outro_lugar', 'a administração da plataforma não liga conta a perfil criado com ela')
const incluida = await fn(coord, `equipe_incluir($1, 'Tesoureira Prova Silva', 'tesoureira.nove@example.com', $2)`, [tesouraria])
await fn(coord, `link_criar($1, 'equipe-caixa', 'equipe', 'Equipe da coordenação', null, $2)`, [tesouraria])
await como(db, 'anon', null, async (tx) => tx.query(`select multiplica.convite_cadastrar('equipe-caixa', $1)`, [{ nome: 'Pedido Prova Nove', celular: '11900009009', email: 'pedido.nove@example.com', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }]))
p.ok('quem dá', !!incluida.acesso, 'Acesso total inclui acesso com ela')

// ---------- 2. não combina com área restrita ----------
for (const k of ['so_propria_rede', 'preso_a_regiao']) {
  p.ok('área restrita', await erroDe(fn(coord, 'perfil_criar($1, $2)', [pf('Caixa Restrito', { financeiro: true, destinos: ['gastos'], [k]: true })])) === 'perfil_financeiro_restrito', `criar com ${k}: recusado, até para o Acesso total`)
  p.ok('área restrita', await erroDe(fn(coord, 'perfil_mudar($1, $2, $3)', [tesouraria, { [k]: true }])) === 'perfil_financeiro_restrito', `ligar ${k} em quem a tem: recusado`)
}
const soTela = await fn(coord, 'perfil_criar($1, $2)', [pf('Só a Tela', { destinos: ['inicio', 'gastos'] })])
p.ok('área restrita', (await um('select destinos::text from multiplica.perfil where id = $1', [soTela])) === '{inicio}', 'a tela sem a permissão não fica no perfil')
// o perfil antigo com as 2, na migração
await aplicar(db, 'voltas', arquivos('voltas').filter((f) => f > '202701010900' && f < '2028').reverse())
const antigo = (await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'gastos'], ver: true, editar: true, financeiro: true, preso: true }, { regiao })).perfil
const antigo2 = (await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'gastos'], ver: true, financeiro: true, so_rede: true }, { pessoa })).perfil
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => f > '202701010900'))
const ficou = await q('select financeiro f, destinos::text d from multiplica.perfil where id = any ($1)', [[antigo, antigo2]])
p.ok('área restrita', ficou.length === 2 && ficou.every((x) => !x.f && x.d === '{inicio}'), `a migração tira a permissão dos 2 perfis fictícios: ${JSON.stringify(ficou)}`)
p.ok('área restrita', (await um(`select count(*)::int from multiplica.auditoria where alvo_id = any ($1) and detalhe ->> 'motivo' like '%área restrita'`, [[antigo, antigo2]])) === 2, 'com 1 linha na auditoria para cada um')
p.ok('área restrita', (await um('select financeiro from multiplica.perfil where id = $1', [tesouraria])) === true, 'o perfil sem restrição continua com ela')

// ---------- 3. a varredura ----------
const gasto = await fn(coord, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'material', valor_combinado: 98765.43, pessoa }])
await fn(coord, 'pagamento_incluir($1, $2, $3)', [gasto, { valor: 4321.09, forma: 'pix' }])
await fn(coord, 'gasto_mudar($1, $2, $3)', [gasto, { lancado_spce: true }])
await fn(comFin, 'gasto_aprovar($1, $2)', [gasto])
await fn(coord, `planilha($1, 'gastos')`)
await fn(coord, 'perfil_mudar($1, $2, $3)', [tesouraria, { nome: 'Tesouraria Dez' }])
await fn(coord, 'perfil_mudar($1, $2, $3)', [soTela, { financeiro: true, destinos: ['inicio', 'gastos'] }])
await fn(coord, 'perfil_mudar($1, $2, $3)', [soTela, { financeiro: false }])
const base = { ver: true, editar: true }
const PERFIS = [['Liderança', lider], ['Personalizado, com todas as telas', semFin],
  ['Preso à região', await novoAcesso(db, { campanha: c1 }, { destinos: todos, ...base, preso: true }, { regiao })],
  ['Só a própria rede', await novoAcesso(db, { campanha: c1 }, { destinos: todos, ...base, so_rede: true }, { pessoa })],
  ['Sem dado pessoal', await novoAcesso(db, { campanha: c1 }, { destinos: todos })], ['Consulta', await novoAcesso(db, { campanha: c1 }, { destinos: todos, ver: true })],
  ['Organização, sem a permissão', await novoAcesso(db, { organizacao: org }, { destinos: ['candidaturas', 'marca', 'acessos', 'historico', 'convites', 'planilhas'], ...base })]]
PERFIS.push(['A mesma, na candidatura', { id: daOrg, usuario: PERFIS.at(-1)[1].usuario }])
PERFIS.push(['Plataforma', plataforma])

// 1 chamada ou mais por função que a tela alcança. $1 é o acesso
const nada = '00000000-0000-4000-8000-000000000000', d = (x) => JSON.stringify(x)
const PLANILHAS = ['pessoas', 'liderancas', 'numeros', 'links', 'gastos', 'equipe', 'perfis', 'metas', 'cenarios', 'aliados', 'historico', 'nao_existe']
const CHAMADAS = {
  inicio: ['($1)'], pessoas_listar: ['($1)', `($1, '{"texto": "an"}')`], liderancas_listar: ['($1)'], pessoa_abrir: [`($1, '${pessoa}')`], pessoa_acao: [`($1, array['${pessoa}']::uuid[], 'baixar_planilha')`],
  pessoa_trocar_indicador: [`($1, '${nada}', '${nada}')`], rede_abrir: ['($1)', `($1, null, '{}', true)`], rede_de_fora: ['($1)'], mapa_dados: ['($1)'], populacao_listar: [`($1, 'SP')`], regiao_listar: ['($1)'],
  regiao_criar: [`($1, 'Região da Prova', 0)`], regiao_mudar: [`($1, '${regiao}', '{"nome": "Prova"}')`], regiao_municipio_incluir: [`($1, '${regiao}', array['3550308'])`], regiao_municipio_tirar: [`($1, '${regiao}', array['3550308'])`],
  link_listar: ['($1)'], link_criar: [`($1, 'prova-nove', 'nomeado', 'Prova')`, `($1, 'prova-dez', 'equipe', 'Prova', null, '${tesouraria}')`], link_desativar: [`($1, 'equipe-caixa')`], link_reativar: [`($1, 'equipe-caixa')`],
  link_final_mudar: [`($1, 'final-da-prova')`, `($1, 'equipe-caixa')`], link_mudar: [`($1, 'equipe-caixa', '{"rotulo": "Prova"}')`], link_dias: [`($1, 'equipe-caixa')`], perfil_listar: ['($1)'], perfil_criar: [`($1, '{"nome": "Prova Onze", "destinos": ["inicio"]}')`, `($1, '{"nome": "Prova Doze", "destinos": ["gastos"], "financeiro": true}')`],
  perfil_mudar: [`($1, '${tesouraria}', '{"nome": "Prova"}')`, `($1, '${soTela}', '{"financeiro": true}')`], titular_listar: ['($1)'], titular_atender: [`($1, '${nada}')`], equipe_listar: ['($1)'],
  equipe_incluir: [`($1, 'Prova Nove Silva', 'p9@example.com', '${tesouraria}')`], equipe_senha_nova: [`($1, '${incluida.acesso}')`], equipe_mudar: [`($1, '${incluida.acesso}', '{"ativo": false}')`],
  equipe_pedido_listar: ['($1)'], equipe_pedido_aprovar: [`($1, (select id from multiplica.pedido_acesso limit 1), '{}')`], equipe_pedido_recusar: [`($1, '${nada}')`],
  gasto_listar: ['($1)'], gasto_incluir: [`($1, '{"tipo_gasto": "xx", "pessoa": "nao-e-id"}')`, `($1, '{"tipo_gasto": "material", "valor_combinado": -1}')`], gasto_mudar: [`($1, '${gasto}', '{"valor_combinado": 1}')`, `($1, '${nada}', '{}')`],
  gasto_aprovar: [`($1, '${gasto}')`], pagamento_incluir: [`($1, '${gasto}', '{"valor": 1, "forma": "xx"}')`], planilha: PLANILHAS.map((x) => `($1, '${x}')`), planilha_pagina: [`($1, 'pessoas')`, `($1, 'gastos')`],
  historico_listar: ['($1)', `($1, '{"acao": "gasto_incluir"}')`, `($1, '{"alvo_tipo": "gasto"}')`, `($1, '{"alvo_tipo": "perfil"}')`], meta_listar: ['($1)'], meta_gravar: [`($1, '{}')`], meta_tirar: [`($1, '${nada}')`],
  campanha_abrir: ['($1)'], campanha_ajustar: [`($1, '{}')`], aliado_listar: ['($1)'], aliado_gravar: [`($1, '{}')`], aliado_tirar: [`($1, '${nada}')`], cenario_listar: ['($1)'], cenario_gravar: [`($1, '{}')`], cenario_tirar: [`($1, '${nada}')`],
  cenario_calcular: [`($1, '{"tipo": "meta", "parametros": {"votos": 100}}')`], gestao_resumo: ['($1)'], planilhas_contar: ['($1)'], organizacao_resumo: ['($1)'], organizacao_ajustar: [`($1, '{}')`], organizacao_campanha_incluir: [`($1, 'nao-existe')`],
  organizacao_candidatura_criar: [`($1, '{}', 'Prova Nove Silva', 'p9@example.com')`], organizacao_candidatura_ajustar: [`($1, '${daOrg}', '{}')`],
  acesso_abrir: ['($1)'], acesso_conferir: [`('x', 'x')`],
  meus_acessos: ['()'], conta_minha: ['()'], conta_nome_mudar: [`('Prova')`], metricas: ['()'], slug_livre: [`('equipe-caixa')`], senha_trocar: [`('errada', 'senha-da-prova-99')`], sair: ['()'],
  convite_abrir: [`('equipe-caixa')`], convite_cadastrar: [`('equipe-caixa', '{}')`], listas_cadastro: ['()'], municipios_buscar: [`('campinas')`], titular_pedir: [`('equipe-caixa', 'BR', '11900009009', 'excluir')`], entrar: [`('x@example.com', 'errada')`],
  senha_codigo_pedir: [`('x@example.com')`], senha_codigo_usar: [`('x@example.com', '123456', 'senha-da-prova-99')`], plataforma_emails: [`('{"email":"x@example.com"}')`],
  plataforma_resumo: ['()'], plataforma_acessos: ['()', '($1)'], plataforma_perfis: ['($1)'], plataforma_acesso_incluir: [`($1, 'Prova Nove Silva', 'p9@example.com', '${tesouraria}')`], plataforma_acesso_tirar: [`('${nada}')`], plataforma_senha_nova: [`('${nada}')`], plataforma_admin_incluir: [`('Prova Nove Silva', 'x')`], plataforma_admin_tirar: [`('${nada}')`],
  plataforma_historico: ['()', `('{"acao": "gasto_incluir"}')`, `('{"alvo_tipo": "perfil"}')`], plataforma_planilha: [`('acessos', $1)`, `('gastos')`], plataforma_organizacao_criar: [`('{}', 'x', 'x')`], plataforma_organizacao_mudar: [`('${nada}', '{}')`], plataforma_candidatura_mudar: [`('${nada}', '{}')`],
}
const abertas = (await q(`select distinct proname n from pg_proc f join pg_namespace s on s.oid = f.pronamespace where s.nspname = 'multiplica' and has_function_privilege('anon', f.oid, 'execute')`)).map((x) => x.n)
p.ok('varredura', abertas.every((f) => CHAMADAS[f]) && Object.keys(CHAMADAS).every((f) => abertas.includes(f)), `as ${abertas.length} funções abertas à tela têm chamada: ${abertas.filter((f) => !CHAMADAS[f])} ${Object.keys(CHAMADAS).filter((f) => !abertas.includes(f))}`)
const financeiros = async () => (await q(`select id, nome from multiplica.perfil where financeiro and tipo = 'personalizado'`)).flatMap((x) => [x.id, x.nome])
class Desfaz extends Error {}
async function varrer(perfis) {
  const marcas = [gasto, '98765', '4321.09', '4321,09', ...(await financeiros()), 'Tesouraria Nove']
  const achados = [], contas = { respostas: 0, recusas: 0 }
  for (const [nome, a] of perfis) for (const [f, lista] of Object.entries(CHAMADAS)) for (const args of lista) {
    let texto = '', erro = null
    try {
      // cada chamada se desfaz: nenhuma muda o que a seguinte lê
      await como(db, 'anon', a.usuario, async (tx) => { texto = JSON.stringify((await tx.query(`select multiplica.${f}${args} r`, args.includes('$1') ? [a.id] : [])).rows[0].r); throw new Desfaz() }, `198.19.${contas.respostas % 250}.${contas.recusas % 250}`)
    } catch (e) { if (!(e instanceof Desfaz)) { erro = e; texto = `${e.message} ${e.detail || ''} ${e.hint || ''}` } }
    if (erro) contas.recusas++; else contas.respostas++
    const palavra = texto.match(/gast[oa]|financeir|pagament|despesa|spce|prestação de contas|comprovante|contrato|tesour/i)?.[0] || marcas.find((m) => texto.includes(m))
    if (palavra) achados.push(`${nome} | ${f}${args.slice(0, 50)}: ${palavra} em ${texto.slice(Math.max(0, texto.indexOf(palavra) - 60), texto.indexOf(palavra) + 40)}`)
  }
  return { achados, ...contas }
}
// as contas fictícias têm "tesouraria" no nome e no e-mail, e a Equipe mostra as pessoas: aqui elas ganham nome de gente
await q(`update multiplica.conta set nome = 'Carla Prova Silva', email = 'carla.' || substr(id::text, 1, 8) || '@example.com' where email like 'tesour%'`)
const v = await varrer(PERFIS)
p.ok('varredura', v.achados.length === 0, `sem a permissão, ${v.achados.length} achados:\n    ${v.achados.slice(0, 12).join('\n    ')}`)
console.log(`varredura: ${PERFIS.length} perfis sem a permissão, ${v.respostas} respostas e ${v.recusas} recusas lidas, ${v.achados.length} achados`)
p.ok('varredura', v.respostas > PERFIS.length * 15, `${v.respostas} respostas com conteúdo`)

// a recusa é a de qualquer área fechada, e o que não existe responde igual
const pega = async (a, sql) => { try { await fn(a, sql); return 'devolveu' } catch (e) { return `${e.message}: ${e.detail}` } }
p.ok('recusa genérica', await pega(lider, 'gasto_listar($1)') === await pega(lider, 'campanha_abrir($1)'), await pega(lider, 'gasto_listar($1)'))
p.ok('recusa genérica', await pega(semFin, `planilha($1, 'gastos')`) === await pega(semFin, `planilha($1, 'nao_existe')`), await pega(semFin, `planilha($1, 'gastos')`))
p.ok('recusa genérica', await pega(semFin, `perfil_criar($1, '{"nome": "Prova Doze", "destinos": ["gastos"]}')`) === await pega(semFin, `perfil_criar($1, '{"nome": "Prova Doze", "destinos": ["xx"]}')`), 'tela "gastos" e tela que não existe: a mesma resposta')

// ---------- 4. contagem e lista batem dos 2 lados ----------
const resumo = (a) => fn(a, 'gestao_resumo($1)'), contar = (a) => fn(a, 'planilhas_contar($1)')
for (const [quem, a, ve] of [['sem a permissão', semFin, false], ['com a permissão', comFin, true], ['Acesso total', coord, true]]) {
  const perfis = await fn(a, 'perfil_listar($1)'), g = await resumo(a), k = await contar(a), h = await fn(a, 'historico_listar($1)')
  p.ok('número e lista', g.perfis.valor === perfis.length && k.perfis === perfis.length, `${quem}: ${perfis.length} perfis na lista, no resumo e na planilha`)
  p.ok('número e lista', g.historico.valor === h.total && k.historico === h.total && (await fn(a, `planilha($1, 'historico')`)).total >= h.total, `${quem}: ${h.total} linhas no Histórico, no resumo e na planilha`)
  p.ok('número e lista', ('gastos' in g) === ve && ('gastos' in k) === ve, `${quem}: ${ve ? 'com' : 'sem'} o número de gastos`)
  p.ok('número e lista', perfis.some((x) => x.id === tesouraria) === ve && perfis.every((x) => ('financeiro' in x) === ve), `${quem}: ${ve ? 'vê' : 'não vê'} o perfil criado com ela`)
}
const eq = (await fn(semFin, 'equipe_listar($1)')).find((x) => x.id === incluida.acesso), eqTotal = (await fn(coord, 'equipe_listar($1)')).find((x) => x.id === incluida.acesso)
p.ok('número e lista', eq.perfil === 'Outro perfil' && eq.perfil_id === null && eqTotal.perfil === 'Tesouraria Dez', 'Equipe: a pessoa continua na lista, com "Outro perfil"')

// ---------- 5. nada some para quem tem ----------
const lista = await fn(comFin, 'gasto_listar($1)')
p.ok('quem tem continua', lista.gastos.some((x) => x.id === gasto && Number(x.pago) === 4321.09 && x.aprovado_por), 'lista, com pagamento e aprovação')
const g2 = await fn(comFin, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'outros', valor_combinado: 10 }])
await fn(comFin, 'pagamento_incluir($1, $2, $3)', [g2, { valor: 5, forma: 'pix' }]); await fn(comFin, 'gasto_mudar($1, $2, $3)', [g2, { valor_combinado: 12 }]); await fn(coord, 'gasto_aprovar($1, $2)', [g2])
p.ok('quem tem continua', (await fn(comFin, `planilha($1, 'gastos')`)).linhas.length === (await fn(comFin, 'gasto_listar($1)')).gastos.length, 'inclui, paga, muda, aprova e baixa a planilha')
const acoes = new Set((await fn(coord, `planilha($1, 'historico')`)).linhas.map((x) => x.acao))
p.ok('quem tem continua', ['gasto_incluir', 'gasto_mudar', 'gasto_aprovar', 'pagamento_incluir'].every((x) => acoes.has(x)), 'o Histórico do Acesso total traz as 4 ações de gasto')
const meus = await como(db, 'anon', coord.usuario, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r)
p.ok('quem tem continua', meus.find((x) => x.acesso === coord.id).financeiro === true && meus.find((x) => x.acesso === coord.id).destinos.includes('gastos'), 'a sessão do Acesso total diz que tem')
const meusSem = await como(db, 'anon', semFin.usuario, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r)
p.ok('quem tem continua', meusSem.every((x) => !('financeiro' in x)), 'a de quem não tem não traz nem a chave')
const pelaOrg = { id: daOrg, usuario: partido.usuario }
p.ok('quem tem continua', Array.isArray((await fn(pelaOrg, 'gasto_listar($1)')).gastos), 'o Acesso total da organização, na candidatura dela')

// ---------- 6. a varredura enxerga: com as voltas da 69 e da 68, o defeito antigo aparece ----------
await aplicar(db, 'voltas', arquivos('voltas').filter((f) => f > '202701010901' && f < '2028').reverse())
delete CHAMADAS.populacao_listar
const antes = await varrer(PERFIS)
const onde = new Set(antes.achados.map((x) => x.split(' | ')[1].split('(')[0]))
p.ok('a varredura enxerga', antes.achados.length > 60 && ['gasto_listar', 'historico_listar', 'perfil_listar', 'equipe_listar', 'meus_acessos', 'planilha'].every((f) => onde.has(f)), `com 67 migrações, ${antes.achados.length} achados em ${onde.size} funções`)
console.log(`antes da 68, a mesma varredura: ${antes.achados.length} achados em ${onde.size} funções: ${[...onde].sort().join(', ')}`)
process.exit(p.imprimir('Prova 52: gastos só para quem tem a permissão financeira') ? 1 : 0)
