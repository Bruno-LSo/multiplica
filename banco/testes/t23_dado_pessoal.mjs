// Prova 23 (onda B1), permanente: perfil sem "ver dados pessoais" não recebe dado pessoal em função nenhuma.
// Como funciona: chama cada função com grant que devolve dados, com perfis sem a permissão e com todos os destinos, e
// procura na resposta nome, celular, e-mail, endereço, rede social e link pessoal de qualquer pessoa, e nome e e-mail de conta.
// Função nova com grant tem de entrar em CHAMADAS ou em ISENTAS, com o motivo. Sem isso, a prova falha.
import { bancoCompleto, novoBanco, aplicar, arquivos, placar, acessoDe, chamar, erroDe, novoAcesso, como } from './base.mjs'

const ESTA = '202612240930_dado_pessoal.sql'
const p = placar()
const DESTINOS = ['inicio', 'pessoas', 'mapa', 'convites', 'minha_rede', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes']
const TUDO = { destinos: DESTINOS, ver: false, editar: true, financeiro: true }

const ISENTAS = {
  convite_abrir: 'pública: mostra o primeiro nome de quem convidou, como diz o contrato', convite_cadastrar: 'pública: devolve só o cadastro de quem envia',
  listas_cadastro: 'pública, sem pessoa', municipios_buscar: 'pública, sem pessoa', populacao_listar: 'a população do IBGE por município, sem pessoa', titular_pedir: 'pública: a mesma resposta com e sem par', entrar: 'a própria conta', sair: 'a própria conta',
  acesso_abrir: 'só o bilhete e os endereços do código, sem dado', senha_codigo_pedir: 'pública: a mesma resposta com e sem conta', senha_codigo_usar: 'pública: só diz se gravou', plataforma_emails: 'administrador da plataforma; situação do envio, com o e-mail mascarado, sem o e-mail por inteiro',
  conta_minha: 'a própria conta', conta_nome_mudar: 'a própria conta', senha_trocar: 'a própria conta', slug_livre: 'só diz se o endereço está livre',
  plataforma_resumo: 'só números', plataforma_acessos: 'administrador da plataforma (D16)', plataforma_perfis: 'administrador da plataforma; nome e tipo dos perfis, sem pessoa', plataforma_planilha: 'administrador da plataforma (D16)', plataforma_historico: 'administrador da plataforma (D16), com o próprio corte',
  plataforma_organizacao_criar: 'administrador da plataforma', plataforma_organizacao_mudar: 'administrador da plataforma', plataforma_candidatura_mudar: 'administrador da plataforma',
  plataforma_acesso_incluir: 'administrador da plataforma', plataforma_acesso_tirar: 'administrador da plataforma', plataforma_senha_nova: 'administrador da plataforma',
  plataforma_admin_incluir: 'administrador da plataforma', plataforma_admin_tirar: 'administrador da plataforma',
  organizacao_candidatura_criar: 'só Acesso total da organização, que vê dado pessoal', organizacao_candidatura_ajustar: 'só Acesso total da organização', organizacao_campanha_incluir: 'só Acesso total da candidatura',
  planilhas_contar: 'só números', gestao_resumo: 'números, situação e nome da organização', equipe_pedido_aprovar: 'devolve ids e a senha inicial', equipe_pedido_recusar: 'devolve o id e a situação',
  equipe_incluir: 'devolve ids e a senha inicial da conta nova', equipe_senha_nova: 'devolve o id e a senha nova', titular_atender: 'devolve o id e o tipo do pedido',
  gasto_mudar: 'devolve o id, o valor e o tipo', aliado_gravar: 'devolve o id', aliado_tirar: 'devolve o id', cenario_gravar: 'devolve o id', cenario_tirar: 'devolve o id',
  meta_gravar: 'devolve o alvo pedido, por id', meta_tirar: 'devolve o id', pessoa_trocar_indicador: 'só Acesso total; devolve ids', organizacao_ajustar: 'a marca da organização',
}
// argumentos depois do acesso. X: pessoa com rede, link com dona, endereço e gasto.
const CHAMADAS = (x) => ({
  metricas: [['metricas()', []]], meus_acessos: [['meus_acessos()', []]],
  inicio: [['inicio($1)']], organizacao_resumo: [['organizacao_resumo($1)']], campanha_abrir: [['campanha_abrir($1)']],
  campanha_ajustar: [[`campanha_ajustar($1, '{"situacao":"ativa"}')`]],
  pessoas_listar: [['pessoas_listar($1)'], ['pessoas_listar($1, $2)', [{ indicado_por: x.id }]]],
  liderancas_listar: [['liderancas_listar($1)']], pessoa_abrir: [['pessoa_abrir($1, $2)', [x.id]], ['pessoa_abrir($1, $2)', [x.filho]]],
  rede_de_fora: [['rede_de_fora($1, $2)', [x.id]], ['rede_de_fora($1)'], [`rede_de_fora($1, null, '{"chave":"novos_14d"}')`]],
  rede_abrir: [['rede_abrir($1, $2)', [x.id]], ['rede_abrir($1)'], [`rede_abrir($1, $2, '{"chave":"novos_14d"}')`, [x.id]], [`rede_abrir($1, null, '{}', true)`]],
  mapa_dados: [['mapa_dados($1)'], ['mapa_dados($1, $2, null, $3)', ['liderancas', { sub_rede_de: x.id }]]],
  pessoa_acao: [[`pessoa_acao($1, array[$2]::uuid[], 'baixar_planilha')`, [x.id]], [`pessoa_acao($1, array[$2]::uuid[], 'marcar_confirmado')`, [x.id]]],
  regiao_listar: [['regiao_listar($1)']], meta_listar: [['meta_listar($1)']], gasto_listar: [['gasto_listar($1)']],
  link_listar: [['link_listar($1)']], link_criar: [[`link_criar($1, $2, 'nomeado', 'Convite de prova')`, ['convite-prova-' + Math.random().toString(36).slice(2, 8)]]],
  link_dias: [['link_dias($1, $2)', [x.linkCampanha]]], link_mudar: [[`link_mudar($1, $2, '{"rotulo":"Convite mudado"}')`, [x.linkCampanha]]],
  link_final_mudar: [['link_final_mudar($1, $2)', ['final-prova-' + Math.random().toString(36).slice(2, 8)]]],
  equipe_listar: [['equipe_listar($1)']], perfil_listar: [['perfil_listar($1)']], historico_listar: [['historico_listar($1)']], titular_listar: [['titular_listar($1)']], equipe_pedido_listar: [['equipe_pedido_listar($1)']],
  planilha_pagina: [[`planilha_pagina($1, 'pessoas')`], [`planilha_pagina($1, 'liderancas')`]],
  aliado_listar: [['aliado_listar($1)']], cenario_listar: [['cenario_listar($1)']], cenario_calcular: [[`cenario_calcular($1, '{"tipo":"meta","parametros":{"votos":1000}}')`]],
  planilha: ['pessoas', 'liderancas', 'numeros', 'links', 'gastos', 'equipe', 'acessos', 'perfis', 'metas', 'cenarios', 'aliados', 'historico'].map((k) => ['planilha($1, $2)', [k]]),
})

async function preparar(db) {
  const q = async (sql, args) => (await db.query(sql, args)).rows
  const c1 = (await q(`select id from multiplica.campanha where slug like 'ana%'`))[0].id
  const coord = await acessoDe(db, 'coordenacao.c1@example.com')
  const x = (await q(`select i.id, (select f.id from multiplica.pessoa f join multiplica.link l on l.slug = f.link_slug and l.tipo = 'pessoal' where f.indicado_por = i.id and f.removido_em is null limit 1) filho
    from multiplica.pessoa i where i.campanha_id = $1 and i.nivel = 1 and i.removido_em is null and exists (select 1 from multiplica.pessoa f join multiplica.link l on l.slug = f.link_slug and l.tipo = 'pessoal' where f.indicado_por = i.id) order by seq limit 1`, [c1]))[0]
  x.linkCampanha = (await q(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and dono_pessoa is null limit 1`, [c1]))[0].slug
  await q(`update multiplica.pessoa set nome_exibicao = 'Apelido Provado', cep = '01001000', logradouro = 'Rua da Prova Unica', numero = '12', bairro = 'Bairro da Prova' where id = $1`, [x.id])
  await q(`insert into multiplica.pessoa_rede (pessoa_id, rede, identificador) values ($1, 'instagram', 'conta.da.prova') on conflict do nothing`, [x.id])
  await chamar(db, coord, `select multiplica.gasto_incluir($1, $2) r`, [{ tipo_gasto: 'material', valor_combinado: 100, pessoa: x.id }])
  await chamar(db, coord, `select multiplica.meta_gravar($1, $2) r`, [{ alvo_tipo: 'pessoa', alvo_id: x.id, pessoas: 50 }])
  await chamar(db, coord, `select multiplica.link_criar($1, 'fulana-de-prova', 'nomeado', 'Convite da Fulana de Prova', $2) r`, [x.id])
  await chamar(db, coord, `select multiplica.pessoa_acao($1, array[$2]::uuid[], 'nome_exibicao', '{"nome_exibicao":"Apelido Provado Dois"}') r`, [x.id])
  await q(`insert into multiplica.pedido_titular (campanha_id, pessoa_id, tipo, prazo_em) values ($1, $2, 'excluir', now())`, [c1, x.filho])
  if ((await q(`select to_regclass('multiplica.pedido_acesso') t`))[0].t) await q(`insert into multiplica.pedido_acesso (campanha_id, pessoa_id, link_slug, perfil_id, email)
    select $1, $2, (select slug from multiplica.link where campanha_id = $1 limit 1), (select id from multiplica.perfil where campanha_id = $1 and fixo limit 1), 'pede.acesso@example.com'`, [c1, x.id])
  const pess = await q(`select nome, nome_exibicao, celular_e164, email, logradouro, bairro, cep from multiplica.pessoa where papel <> 'candidato'`)
  const conjunto = new Set()
  for (const r of pess) for (const v of Object.values(r)) if (v) conjunto.add(v)
  for (const r of await q(`select slug v from multiplica.link where tipo = 'pessoal' or dono_pessoa is not null union select rotulo from multiplica.link where dono_pessoa is not null and rotulo is not null
    union select identificador from multiplica.pessoa_rede union select 'pede.acesso@example.com' union select email from multiplica.conta union select nome from multiplica.conta union select 'Apelido Provado'`)) conjunto.add(r.v)
  return { q, c1, coord, x, conjunto }
}
// Todo texto da resposta: valor igual a um dado pessoal, ou celular e e-mail no meio de um texto.
function achar(conjunto, obj, meus = new Set()) {
  const achados = []
  const ver = (v, k) => {
    if (typeof v === 'string') {
      if (conjunto.has(v) && !meus.has(v)) achados.push(`${k}=${v}`)
      else for (const m of v.match(/\+\d{12,15}|[\w.]+@example\.com/g) || []) if (conjunto.has(m) && !meus.has(m)) achados.push(`${k}~${m}`)
    } else if (v && typeof v === 'object') for (const [a, b] of Object.entries(v)) ver(b, Array.isArray(v) ? k : a)
  }
  ver(obj, '')
  return achados
}
async function varrer(db, acesso, x, conjunto, meus) {
  const saida = {}
  for (const [nome, lista] of Object.entries(CHAMADAS(x))) {
    saida[nome] = { achados: [], erros: new Set(), respostas: 0 }
    for (const [sql, args = []] of lista) {
      try {
        const r = await como(db, 'anon', acesso.usuario, async (tx) => (await tx.query(`select multiplica.${sql} r`, /\$1/.test(sql) ? [acesso.id, ...args] : [])).rows[0].r)
        saida[nome].respostas++
        saida[nome].achados.push(...achar(conjunto, r, meus))
      } catch (e) { saida[nome].erros.add(e.message) }
    }
  }
  return saida
}

const db = await bancoCompleto({ exemplo: true })
const { q, c1, coord, x, conjunto } = await preparar(db)

// ---------- 1. toda função com grant está na prova ----------
const abertas = await q(`select f.proname nome, pg_get_function_result(f.oid) tipo from pg_proc f join pg_namespace n on n.oid = f.pronamespace
  where n.nspname = 'multiplica' and has_function_privilege('anon', f.oid, 'execute') order by 1`)
const chamadas = CHAMADAS(x)
const semProva = abertas.filter((f) => !['void', 'uuid', 'integer', 'boolean'].includes(f.tipo) && !(f.nome in chamadas) && !(f.nome in ISENTAS)).map((f) => f.nome)
p.ok('toda função na prova', semProva.length === 0, `função com grant sem chamada e sem isenção: ${semProva.join(', ')}`)
const sobra = [...Object.keys(chamadas), ...Object.keys(ISENTAS)].filter((k) => !abertas.some((f) => f.nome === k))
p.ok('toda função na prova', sobra.length === 0, `nome na prova que não existe no banco: ${sobra.join(', ')}`)
p.ok('toda função na prova', Object.keys(chamadas).every((k) => !(k in ISENTAS)), 'nenhuma função chamada e isenta ao mesmo tempo')
console.log(`funções com grant: ${abertas.length}; chamadas: ${Object.keys(chamadas).length}; isentas com motivo: ${Object.keys(ISENTAS).length}; o resto devolve id, número ou nada`)

// ---------- 2. contraprova: com a permissão, o detector acha ----------
const comDados = await varrer(db, coord, x, conjunto, new Set())
for (const f of ['pessoas_listar', 'liderancas_listar', 'pessoa_abrir', 'rede_abrir', 'gasto_listar', 'link_listar', 'equipe_listar', 'historico_listar', 'titular_listar', 'meta_listar', 'planilha', 'planilha_pagina', 'equipe_pedido_listar', 'inicio', 'pessoa_acao']) {
  p.ok('contraprova com permissão', comDados[f].achados.length > 0, `${f}: o detector acha dado pessoal para o Acesso total (${comDados[f].achados.length})`)
}

// ---------- 3. perfis sem a permissão ----------
const regiao = (await q(`select r.id from multiplica.regiao r where campanha_id = $1 and nivel = 0 and exists (select 1 from multiplica.regiao_municipios(r.id) m join multiplica.pessoa p on p.municipio_cod = m where p.id = $2)`, [c1, x.id]))[0]?.id
const org = (await q(`select o.id from multiplica.organizacao o join multiplica.organizacao_campanha oc on oc.organizacao_id = o.id where oc.campanha_id = $1 and o.tipo = 'partido'`, [c1]))[0].id
const perfis = [['campanha inteira', await novoAcesso(db, { campanha: c1 }, TUDO), 24]]
if (regiao) perfis.push(['preso à região', await novoAcesso(db, { campanha: c1 }, { ...TUDO, financeiro: false, preso: true }, { regiao }), 20])
perfis.push(['só a própria rede', await novoAcesso(db, { campanha: c1 }, { ...TUDO, financeiro: false, so_rede: true }, { pessoa: x.id }), 20])
const daOrg = await novoAcesso(db, { organizacao: org }, { destinos: ['candidaturas', 'convites', 'acessos', 'marca', 'historico'], ver: false, editar: true, financeiro: true })
perfis.push(['pela organização', { ...daOrg, id: c1 }, 16], ['na organização', daOrg, 6], ['organização, só números', await acessoDe(db, 'frente-numeros@example.com'), 4])
for (const [rotulo, a, minimo] of perfis) {
  // O próprio nome, e-mail e link da pessoa do login não são dado de outra pessoa.
  const meus = new Set((await q(`select co.email v from multiplica.conta co where id = $1 union select co.nome from multiplica.conta co where id = $1
    union select l.slug from multiplica.link l join multiplica.membro m on m.pessoa_id = l.dono_pessoa where m.usuario = $1
    union select l.rotulo from multiplica.link l join multiplica.membro m on m.pessoa_id = l.dono_pessoa where m.usuario = $1 and l.rotulo is not null`, [a.usuario])).map((r) => r.v))
  const s = await varrer(db, a, x, conjunto, meus)
  let responderam = 0
  for (const [f, r] of Object.entries(s)) {
    if (r.respostas) responderam++
    p.ok(`sem dados, ${rotulo}`, r.achados.length === 0, `${f}: ${r.achados.length} dado(s) pessoal(is): ${[...new Set(r.achados)].slice(0, 4).join('; ')}`)
    const estranho = [...r.erros].filter((e) => !/^[a-z_]+$/.test(e))
    p.ok(`sem dados, ${rotulo}`, estranho.length === 0, `${f}: só erro de regra (${estranho.join('; ')})`)
  }
  p.ok(`sem dados, ${rotulo}`, responderam >= minimo, `${responderam} funções responderam (mínimo ${minimo}): a prova não passa por recusa geral`)
}

// ---------- 4. busca e filtro por link não confirmam ninguém ----------
const semDados = perfis[0][1]
const alvo = (await q(`select nome, celular_e164 cel, (select slug from multiplica.link where dono_pessoa = p.id and tipo = 'pessoal') slug from multiplica.pessoa p where id = $1`, [x.id]))[0]
const FUNCOES = ['pessoas_listar($1, $2)', `mapa_dados($1, 'rede_total', null, $2)`, 'rede_abrir($1, null, $2, true)', `planilha($1, 'pessoas', $2)`, `planilha($1, 'liderancas', $2)`, 'liderancas_listar($1, $2)']
for (const [rotulo, f] of [['nome', { texto: alvo.nome }], ['celular', { texto: alvo.cel }], ['nome que não existe', { texto: 'zzzz' }], ['link pessoal', { link: alvo.slug }], ['link nomeado de pessoa', { link: 'fulana-de-prova' }], ['link que não existe', { link: 'nao-existe-este' }]]) {
  const r = []
  for (const s of FUNCOES) r.push(await erroDe(chamar(db, semDados, `select multiplica.${s} r`, [f])))
  p.ok('busca sem dados', r.every((e) => e === 'sem_permissao'), `${rotulo}: recusado nas ${FUNCOES.length} chamadas (${[...new Set(r)].join(', ')})`)
}
const org0 = await acessoDe(db, 'frente-numeros@example.com')
const cBruno = (await q(`select id from multiplica.campanha where slug like 'bruno%'`))[0].id
p.ok('busca sem dados', (await erroDe(chamar(db, org0, `select multiplica.mapa_dados($1, 'rede_total', $2, '{"texto":"ana"}') r`, [cBruno]))) === 'sem_permissao', 'organização, só números: o mapa não aceita busca')
p.ok('busca sem dados', Number((await chamar(db, semDados, 'select multiplica.pessoas_listar($1, $2) r', [{ link: x.linkCampanha }])).total) >= 0, 'link da candidatura, sem dona, filtra normalmente')
p.ok('busca sem dados', Number((await chamar(db, semDados, `select multiplica.pessoas_listar($1, '{"texto":""}') r`)).total) > 0, 'busca vazia não é busca: a lista vem inteira')
// Metas sem nome: a ordem não segue o nome.
const lista = (await chamar(db, semDados, 'select multiplica.meta_listar($1) r')).filter((m) => m.alvo_tipo === 'pessoa').map((m) => m.id)
p.ok('busca sem dados', lista.join() === [...lista].sort().join(), 'metas de pessoa em ordem de id, não de nome')
await db.close()

// ---------- 5. o detector acha o vazamento no estado anterior ----------
const antes = await novoBanco()
await aplicar(antes, 'migracoes', arquivos('migracoes').filter((f) => f < ESTA))
await aplicar(antes, 'cargas')
await aplicar(antes, 'exemplo')
const a0 = await preparar(antes)
const velho = await novoAcesso(antes, { campanha: a0.c1 }, TUDO)
const s0 = await varrer(antes, velho, a0.x, a0.conjunto, new Set())
for (const f of ['pessoa_abrir', 'rede_abrir', 'gasto_listar', 'planilha']) p.ok('vazamento no estado anterior', s0[f].achados.length > 0, `${f} trazia dado pessoal antes da migração 34 (${[...new Set(s0[f].achados)].slice(0, 2).join('; ')})`)
const antesBusca = await chamar(antes, velho, 'select multiplica.pessoas_listar($1, $2) r', [{ texto: 'Apelido Provado' }])
p.ok('vazamento no estado anterior', Number(antesBusca.total) === 1, 'a busca pelo nome respondia 1: a pessoa está na rede')

process.exit(p.imprimir('Prova 23: dado pessoal só com a permissão') ? 1 : 0)
