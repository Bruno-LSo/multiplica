// Prova 37 (onda B4), permanente: nenhuma função com grant deixa sair erro cru de restrição (23xxx) com entrada inválida.
// Como funciona: cada função com grant tem 1 chamada boa. A prova troca 1 valor por vez, argumento por argumento e campo por
// campo, por uma entrada inválida prevista (vazio, curto, longo, fora da lista, id que não existe, número fora da faixa).
// Cada chamada roda numa transação desfeita. Função nova com grant tem de entrar em BASES. Sem isso, a prova falha.
// Uso: node t37_erro_tratado.mjs [55]. Com 55, para na migração 55 e mostra os defeitos de antes.
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { novoBanco, aplicar, arquivos, placar, acessoDe, chamar, como, sessaoDe } from './base.mjs'
import { LIGAR, NET_MINIMO } from './correio.mjs'

const p = placar()
const db = await novoBanco()
await aplicar(db, 'migracoes', arquivos('migracoes').filter((f) => process.argv[2] !== '55' || f < '202612270000'))
await aplicar(db, 'cargas'); await aplicar(db, 'exemplo')
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]

// ---------- quem chama e com o quê ----------
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), org = await acessoDe(db, 'partido-admin@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id])
const orgId = await um('select organizacao_id from multiplica.membro where id = $1', [org.id])
await um(`select multiplica.plataforma_iniciar('Plataforma da Prova', 'plataforma.prova@example.com')`)
const plat = await um(`update multiplica.conta set trocar_senha = false where email = 'plataforma.prova@example.com' returning id`)
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
const pessoa = await um('select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 and removido_em is null order by seq limit 1', [c1])
const outraPessoa = await um('select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 and removido_em is null order by seq desc limit 1', [c1])
const perfil = await fn(coord, 'perfil_criar($1, $2)', [{ nome: 'Perfil da Prova', destinos: ['pessoas'] }])
const perfilOrg = await fn(org, 'perfil_criar($1, $2)', [{ nome: 'Perfil da Prova', destinos: ['acessos'] }])
const regiao = await fn(coord, `regiao_criar($1, 'Região da Prova', 0)`)
const campOrg = await um(`select campanha_id from multiplica.organizacao_campanha where organizacao_id = $1 and situacao = 'ativa' limit 1`, [orgId])
const uf = await um('select ufs[1] from multiplica.campanha where id = $1', [c1])
const municipio = await um('select cod_ibge from multiplica.municipio where uf = $1 order by 1 limit 1', [uf])
const membro = (await fn(coord, `equipe_incluir($1, 'Rui Prova Exemplo', 'rui.prova@example.com', $2)`, [perfil])).acesso
const membroOrg = (await fn(org, `equipe_incluir($1, 'Rui Prova Exemplo', 'rui.org@example.com', $2)`, [perfilOrg])).acesso
const gasto = await fn(coord, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'material', valor_combinado: 100 }])
const aliado = (await fn(coord, 'aliado_gravar($1, $2)', [{ nome: 'Aliado da Prova', base: 10, forca: 'media', relacao: 'federacao' }])).id
const cenario = (await fn(coord, 'cenario_gravar($1, $2)', [{ nome: 'Cenário da Prova', tipo: 'meta', parametros: { votos: 1000 } }])).id
const meta = (await fn(coord, 'meta_gravar($1, $2)', [{ alvo_tipo: 'pessoa', alvo_id: pessoa, pessoas: 50 }])).meta
await fn(coord, `link_criar($1, 'link-da-prova', 'nomeado', 'Link da prova')`)
await fn(coord, `link_criar($1, 'equipe-da-prova', 'equipe', 'Equipe', null, $2)`, [perfil])
const conviteOrg = await um(`select slug from multiplica.link where organizacao_id = $1 and tipo = 'candidatura'`, [orgId])
const linkPessoal = await um(`select slug from multiplica.link where dono_pessoa = $1 and tipo = 'pessoal'`, [pessoa])
await q('update multiplica.campanha set campos_cadastro = $2 where id = $1', [c1, ['email', 'cpf', 'nascimento', 'segmento', 'endereco', 'redes']])
const pedido = await um(`insert into multiplica.pedido_acesso (campanha_id, pessoa_id, link_slug, perfil_id, email) values ($1, $2, 'equipe-da-prova', $3, 'pede.prova@example.com') returning id`, [c1, outraPessoa, perfil])
const titular = await um(`insert into multiplica.pedido_titular (campanha_id, pessoa_id, tipo, prazo_em) values ($1, $2, 'excluir', now()) returning id`, [c1, outraPessoa])
const segmento = await um('select chave from multiplica.segmento order by 1 limit 1')
const sigla = await um('select partido_sigla from multiplica.organizacao where id = $1', [orgId])

const A = coord.id, O = org.id, hoje = new Date().toISOString().slice(0, 10)
const cadastro = { nome: 'Lia Prova Exemplo', nome_exibicao: 'Lia', celular: '11900004444', pais: 'BR', municipio, email: 'lia.prova@example.com', nascimento: '1990-01-02', segmento, cep: '01001000',
  logradouro: 'Rua da Prova', numero: '10', sem_numero: false, complemento: 'casa', bairro: 'Centro', titulo_eleitor: '', zona: '1', secao: '2', canal: 'link', redes: [{ rede: 'instagram', conta: 'lia.prova' }], tem_16_anos: true, consentimentos: { cadastro: true, mensagens: true } }
const candidatura = { nome: 'Candidatura da Prova', nome_urna: 'Prova', cargo: 'depest', ufs: ['SP'], numero: '45999', slug: 'candidatura-prova', eleicao_ano: Number(hoje.slice(0, 4)), meta_pessoas: 100, campos_cadastro: ['email'], municipio: '' }
const filtro = { chave: 'novos_7d', busca: 'a', regiao, cidade: municipio, sub_rede_de: pessoa, desde: hoje, ate: hoje }
// função: [quem chama, argumentos pelo nome]
const BASES = {
  aliado_gravar: [coord, { p_acesso: A, p_dados: { id: aliado, nome: 'Aliado Dois', cargo: 'Vereador', municipio, base: 5, forca: 'forte', relacao: 'federacao' } }], aliado_listar: [coord, { p_acesso: A }], aliado_tirar: [coord, { p_acesso: A, p_aliado: aliado }],
  campanha_abrir: [coord, { p_acesso: A }], campanha_ajustar: [coord, { p_acesso: A, p_dados: { nome_urna: 'Ana', campos_cadastro: ['email'], convite_texto: 'Venha', situacao: 'ativa' } }],
  cenario_calcular: [coord, { p_acesso: A, p_dados: { tipo: 'meta', parametros: { votos: 1000 } } }], cenario_gravar: [coord, { p_acesso: A, p_dados: { id: cenario, nome: 'Cenário Dois', tipo: 'meta', parametros: { votos: 900 } } }], cenario_listar: [coord, { p_acesso: A }], cenario_tirar: [coord, { p_acesso: A, p_cenario: cenario }],
  conta_minha: [coord, {}], conta_nome_mudar: [coord, { p_nome_exibicao: 'Ana' }], convite_abrir: [null, { p_slug: linkPessoal }], convite_cadastrar: [null, { p_slug: 'equipe-da-prova', p_dados: cadastro }],
  acesso_abrir: [coord, { p_acesso: A }], acesso_conferir: [null, { p_bilhete: 'a'.repeat(64), p_sessao: 'b'.repeat(64) }],
  entrar: [null, { p_email: 'rui.prova@example.com', p_senha: 'senha-errada-1' }],
  equipe_incluir: [coord, { p_acesso: A, p_nome: 'Bia Prova Exemplo', p_email: 'bia.prova@example.com', p_perfil: perfil, p_regiao: regiao, p_pessoa: pessoa }],
  equipe_listar: [coord, { p_acesso: A }], equipe_mudar: [coord, { p_acesso: A, p_membro: membro, p_dados: { perfil, regiao, pessoa, ativo: true } }],
  equipe_pedido_aprovar: [coord, { p_acesso: A, p_pedido: pedido, p_dados: { email: 'outro.prova@example.com', perfil, regiao } }], equipe_pedido_listar: [coord, { p_acesso: A }], equipe_pedido_recusar: [coord, { p_acesso: A, p_pedido: pedido }], equipe_senha_nova: [coord, { p_acesso: A, p_membro: membro }],
  gasto_aprovar: [coord, { p_acesso: A, p_gasto: gasto }], gasto_incluir: [coord, { p_acesso: A, p_dados: { pessoa, tipo_gasto: 'material', valor_combinado: 10, lancado_spce: false } }],
  gasto_listar: [coord, { p_acesso: A }], gasto_mudar: [coord, { p_acesso: A, p_gasto: gasto, p_dados: { valor_combinado: 90, tipo_gasto: 'material' } }],
  gestao_resumo: [coord, { p_acesso: A }], historico_listar: [coord, { p_acesso: A, p_filtro: { desde: hoje, ate: hoje, acao: 'gasto_incluir' }, p_pagina: 1 }], inicio: [coord, { p_acesso: A }],
  liderancas_listar: [coord, { p_acesso: A, p_filtro: filtro, p_pagina: 1 }],
  link_criar: [coord, { p_acesso: A, p_slug: 'link-novo', p_tipo: 'nomeado', p_rotulo: 'Link novo', p_dono: pessoa, p_perfil: perfil, p_validade: '2030-01-01T00:00:00Z' }],
  link_desativar: [coord, { p_acesso: A, p_slug: 'link-da-prova' }], link_dias: [coord, { p_acesso: A, p_slug: 'link-da-prova', p_de: hoje, p_ate: hoje }], link_listar: [coord, { p_acesso: A }],
  link_final_mudar: [coord, { p_acesso: A, p_final: 'final-novo' }],
  link_mudar: [coord, { p_acesso: A, p_slug: 'link-da-prova', p_dados: { rotulo: 'Link mudado', dono: pessoa, validade: '2030-01-01' } }], link_reativar: [coord, { p_acesso: A, p_slug: 'link-da-prova' }],
  listas_cadastro: [null, {}], mapa_dados: [coord, { p_acesso: A, p_indicador: 'rede_total', p_campanha: null, p_filtro: filtro }],
  meta_gravar: [coord, { p_acesso: A, p_dados: { alvo_tipo: 'municipio', alvo_id: municipio, pessoas: 30, ate: '2030-01-01' } }], meta_listar: [coord, { p_acesso: A }], meta_tirar: [coord, { p_acesso: A, p_meta: meta }], metricas: [coord, {}], meus_acessos: [coord, {}],
  municipios_buscar: [null, { p_texto: 'sao', p_uf: 'SP' }], populacao_listar: [coord, { p_acesso: A, p_uf: 'SP' }], organizacao_ajustar: [org, { p_acesso: O, p_dados: { exibicao: 'marca', marca_nome: 'Marca', marca_logo: 'logo.png', responsavel_nome: 'Rui Prova Exemplo' } }],
  organizacao_campanha_incluir: [coord, { p_acesso: A, p_slug_organizacao: conviteOrg }], organizacao_candidatura_ajustar: [org, { p_acesso: O, p_campanha: campOrg, p_dados: { partido_sigla: sigla, cargo: 'depest', ufs: ['SP'], municipio: '', numero: '45999' } }],
  organizacao_candidatura_criar: [org, { p_acesso: O, p_dados: candidatura, p_admin_nome: 'Lia Prova Exemplo', p_admin_email: 'lia.cand@example.com' }], organizacao_resumo: [org, { p_acesso: O }],
  pagamento_incluir: [coord, { p_acesso: A, p_gasto: gasto, p_dados: { data: hoje, valor: 10, forma: 'pix' } }],
  perfil_criar: [coord, { p_acesso: A, p_dados: { nome: 'Perfil Novo', destinos: ['pessoas'], ver_dados_pessoais: false, editar: false, financeiro: false, so_propria_rede: false, preso_a_regiao: false } }], perfil_listar: [coord, { p_acesso: A }],
  perfil_mudar: [coord, { p_acesso: A, p_perfil: perfil, p_dados: { nome: 'Perfil Mudado', destinos: ['pessoas'], ver_dados_pessoais: false, editar: false, financeiro: false, so_propria_rede: false, preso_a_regiao: false } }],
  pessoa_abrir: [coord, { p_acesso: A, p_pessoa: pessoa }], pessoa_acao: [coord, { p_acesso: A, p_ids: [pessoa], p_acao: 'registrar_contato', p_valor: { tipo: 'visita', resultado: 'respondeu' } }],
  pessoa_trocar_indicador: [coord, { p_acesso: A, p_pessoa: pessoa, p_novo: outraPessoa }], pessoas_listar: [coord, { p_acesso: A, p_filtro: filtro, p_pagina: 1 }],
  planilha: [coord, { p_acesso: A, p_qual: 'pessoas', p_filtro: filtro }], planilha_pagina: [coord, { p_acesso: A, p_qual: 'pessoas', p_filtro: filtro, p_depois: null }], planilhas_contar: [coord, { p_acesso: A }],
  plataforma_acesso_incluir: [plat, { p_alvo: c1, p_nome: 'Bia Prova Exemplo', p_email: 'bia.plat@example.com', p_perfil: perfil }], plataforma_acesso_tirar: [plat, { p_membro: membro }], plataforma_acessos: [plat, { p_alvo: c1 }], plataforma_perfis: [plat, { p_alvo: c1 }],
  plataforma_admin_incluir: [plat, { p_nome: 'Bia Prova Exemplo', p_email: 'bia.admin@example.com' }], plataforma_admin_tirar: [plat, { p_conta: plat }],
  plataforma_candidatura_mudar: [plat, { p_campanha: c1, p_dados: { nome: 'Candidatura Dois', nome_urna: 'Dois', situacao: 'ativa', partido_sigla: sigla, cargo: 'depest', ufs: ['SP'], municipio: '', numero: '45999' } }],
  plataforma_historico: [plat, { p_filtro: { desde: hoje, ate: hoje }, p_pagina: 1 }], plataforma_organizacao_criar: [plat, { p_dados: { tipo: 'frente', nome: 'Frente da Prova', exibicao: 'nada', marca_nome: 'Marca', marca_logo: 'logo.png', responsavel_nome: 'Rui Prova Exemplo', partido_sigla: '', slug: 'frente-prova' }, p_admin_nome: 'Bia Prova Exemplo', p_admin_email: 'bia.frente@example.com' }],
  plataforma_organizacao_mudar: [plat, { p_organizacao: orgId, p_dados: { nome: 'Partido Dois', ativo: true } }], plataforma_planilha: [plat, { p_qual: 'acessos', p_alvo: c1 }], plataforma_resumo: [plat, {}], plataforma_senha_nova: [plat, { p_conta: coord.usuario }],
  rede_de_fora: [coord, { p_acesso: A, p_pessoa: pessoa, p_filtro: {}, p_pagina: 1 }],
  rede_abrir: [coord, { p_acesso: A, p_pessoa: pessoa, p_filtro: filtro, p_raizes: false }],
  regiao_criar: [coord, { p_acesso: A, p_nome: 'Região Nova', p_nivel: 1, p_pai: regiao, p_cor: '#0a7d8c' }], regiao_listar: [coord, { p_acesso: A }], regiao_mudar: [coord, { p_acesso: A, p_regiao: regiao, p_dados: { nome: 'Região Dois', cor: '#0a7d8c' } }],
  regiao_municipio_incluir: [coord, { p_acesso: A, p_regiao: regiao, p_municipios: [municipio], p_excecao: false }], regiao_municipio_tirar: [coord, { p_acesso: A, p_regiao: regiao, p_municipios: [municipio] }],
  plataforma_emails: [plat, { p_filtro: { email: 'rui.prova@example.com' } }], senha_codigo_pedir: [null, { p_email: 'rui.prova@example.com' }], senha_codigo_usar: [null, { p_email: 'rui.prova@example.com', p_codigo: '123456', p_nova: 'senha-nova-2026' }],
  sair: [coord, {}], senha_trocar: [coord, { p_atual: 'x', p_nova: 'senha-nova-2026' }], slug_livre: [coord, { p_slug: 'livre' }],
  titular_atender: [coord, { p_acesso: A, p_pedido: titular }], titular_listar: [coord, { p_acesso: A }], titular_pedir: [null, { p_slug: linkPessoal, p_pais: 'BR', p_celular: '11900004444', p_tipo: 'excluir' }],
}
// Segunda chamada boa, para o ramo que a primeira não abre.
const EXTRAS = [
  ['perfil_criar', org, { p_acesso: O, p_dados: { nome: 'Perfil Novo', destinos: ['acessos'], editar: false } }], ['perfil_mudar', org, { p_acesso: O, p_perfil: perfilOrg, p_dados: { nome: 'Perfil Mudado', so_propria_rede: false, preso_a_regiao: false } }],
  ['link_criar', coord, { p_acesso: A, p_slug: 'equipe-nova', p_tipo: 'equipe', p_rotulo: 'Equipe', p_dono: null, p_perfil: perfil, p_validade: null }],
  ['regiao_criar', coord, { p_acesso: A, p_nome: 'Região Raiz', p_nivel: 0, p_pai: null, p_cor: null }], ['equipe_incluir', org, { p_acesso: O, p_nome: 'Bia Prova Exemplo', p_email: 'bia.org@example.com', p_perfil: perfilOrg, p_regiao: null, p_pessoa: null }],
  ['equipe_mudar', org, { p_acesso: O, p_membro: membroOrg, p_dados: { perfil: perfilOrg, regiao: null, pessoa: null } }], ['meta_gravar', coord, { p_acesso: A, p_dados: { alvo_tipo: 'campanha', pessoas: 30, ate: '2030-01-01' } }],
  ['aliado_gravar', coord, { p_acesso: A, p_dados: { nome: 'Aliado Três', base: 5, forca: 'forte', relacao: 'federacao' } }], ['cenario_gravar', coord, { p_acesso: A, p_dados: { nome: 'Cenário Três', tipo: 'meta', parametros: { votos: 900 } } }],
  ['plataforma_organizacao_criar', plat, { p_dados: { tipo: 'partido', nome: 'Partido da Prova', partido_sigla: sigla, slug: 'partido-prova' }, p_admin_nome: 'Bia Prova Exemplo', p_admin_email: 'bia.partido@example.com' }],
  ...['marcar_confirmado', 'marcar_pendente', 'mudar_papel', 'remover', 'nome_exibicao'].map((p_acao) => ['pessoa_acao', coord, { p_acesso: A, p_ids: [pessoa], p_acao, p_valor: { papel: 'lideranca', nome_exibicao: 'Ana' } }]),
  ['titular_pedir', null, { p_slug: linkPessoal, p_pais: 'BR', p_celular: '11900004444', p_tipo: 'parar_mensagens' }],
]

// Senha por código: o envio ligado, sem servidor (o pedido fica na fila), e o código 123456 pronto para usar.
if (process.argv[2] !== '55') {
  await db.exec(NET_MINIMO + LIGAR(9))
  await q(`insert into multiplica.senha_codigo (conta_id, codigo_hash) select id, extensions.crypt('123456', extensions.gen_salt('bf', 4)) from multiplica.conta where email = 'rui.prova@example.com'`)
}

// ---------- entradas inválidas previstas ----------
const TEXTOS = [null, '', '   ', 'x', '<b>', 'é'.repeat(41), 'a'.repeat(400), 'fora_da_lista', '-1', '99999999999999']
const porTipo = (tipo) => tipo === 'uuid' ? [null, randomUUID()] : tipo === 'uuid[]' ? [null, [], [randomUUID()], [null]] : tipo === 'text[]' ? [null, [], ['0000000'], [null]] : tipo === 'integer' ? [null, -1, 0, 3, 999999]
  : tipo === 'boolean' ? [null, true] : tipo === 'date' ? [null, '1900-01-01', '2999-01-01'] : tipo.startsWith('timestamp') ? [null, '1900-01-01T00:00:00Z'] : TEXTOS
const porCampo = (v) => [...TEXTOS, randomUUID(), -1, 0, 0.001, 1e12, true, [], ['fora_da_lista'], [null], {}].filter((x) => JSON.stringify(x) !== JSON.stringify(v))
const funcoes = await q(`select p.proname n, p.proargnames a, (select array_agg(format_type(t, null) order by o) from unnest(p.proargtypes) with ordinality x (t, o)) t
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'multiplica' and has_function_privilege('anon', p.oid, 'execute') order by 1`)
p.ok('lista', funcoes.length > 0 && funcoes.every((f) => BASES[f.n]), `toda função com grant está na prova: falta ${funcoes.filter((f) => !BASES[f.n]).map((f) => f.n)}`)

class Desfaz extends Error {}
async function tentar(f, quem, args) {
  const nomes = (f.t || []).map((_, i) => f.a[i])
  const valores = nomes.map((n, i) => (args[n] !== null && f.t[i] === 'jsonb' ? JSON.stringify(args[n]) : args[n] ?? null))
  const sql = `select multiplica.${f.n}(${nomes.map((n, i) => `${n} => $${i + 1}::${f.t[i]}`).join(', ')}) r`
  const conta = quem && typeof quem === 'object' ? quem.usuario : quem
  try {
    await como(db, 'anon', conta, async (tx) => { const r = (await tx.query(sql, valores)).rows[0]?.r; throw Object.assign(new Desfaz(), { r }) })
  } catch (e) {
    if (e instanceof Desfaz) return { passou: true, r: e.r }
    return { estado: e.code, codigo: e.message, texto: e.detail }
  }
}
for (const a of [coord.usuario, org.usuario, plat]) await sessaoDe(db, a)
const crus = new Map(), outros = new Map()
let chamadas = 0
for (const f of funcoes) {
  if (!BASES[f.n]) continue
  const usos = [BASES[f.n], ...EXTRAS.filter((x) => x[0] === f.n).map((x) => x.slice(1))]
  const ruins = [], semBase = []
  for (const [quem, args] of usos) {
    const boa = await tentar(f, quem, args)
    // A chamada boa tem de passar. Exceções: a recusa que faz parte do uso, com código tratado.
    if (!boa.passou && boa.estado !== 'P0001') semBase.push(`${boa.estado} ${boa.codigo}`)
    if (!boa.passou && !['entrar', 'gasto_aprovar', 'senha_trocar', 'plataforma_admin_tirar', 'mapa_dados', 'liderancas_listar', 'pessoas_listar', 'planilha', 'planilha_pagina', 'rede_abrir'].includes(f.n)) semBase.push(`${boa.codigo}`)
    if (boa.r?.ok === false && f.n !== 'entrar') semBase.push(JSON.stringify(boa.r))
    const casos = []
    for (const [i, nome] of (f.t ? f.a.slice(0, f.t.length) : []).entries()) {
      for (const v of porTipo(f.t[i])) if (f.t[i] !== 'jsonb') casos.push([`${nome} = ${JSON.stringify(v)?.slice(0, 30)}`, { ...args, [nome]: v }])
      if (f.t[i] === 'jsonb') {
        for (const v of [null, [], 'x', 1, {}]) casos.push([`${nome} = ${JSON.stringify(v)}`, { ...args, [nome]: v }])
        for (const k of Object.keys(args[nome] || {})) {
          for (const v of porCampo(args[nome][k])) casos.push([`${nome}.${k} = ${JSON.stringify(v).slice(0, 30)}`, { ...args, [nome]: { ...args[nome], [k]: v } }])
          const sem = { ...args[nome] }; delete sem[k]
          casos.push([`${nome} sem ${k}`, { ...args, [nome]: sem }])
        }
      }
    }
    for (const [caso, a] of casos) {
      chamadas++
      const r = await tentar(f, quem, a)
      if (/^23/.test(r.estado || '')) ruins.push(`${caso}: ${r.estado} ${r.codigo.slice(0, 90)}`)
      else if (r.estado && r.estado !== 'P0001') outros.set(`${f.n} ${r.estado}`, `${caso}: ${r.codigo.slice(0, 70)}`)
    }
  }
  p.ok('chamada boa', !semBase.length, `${f.n}: ${semBase}`)
  p.ok('sem erro cru de restrição', !ruins.length, `${f.n}: ${ruins.length} casos, por exemplo ${ruins.slice(0, 6).join(' | ')}`)
  if (ruins.length) crus.set(f.n, ruins.length)
}
console.log(`${funcoes.length} funções com grant, ${chamadas} chamadas com entrada inválida, ${crus.size} funções com erro cru de restrição`)
if (process.argv.includes('--outros')) for (const [k, v] of outros) console.log('  outro erro cru:', k, v)

// ---------- o código e a mensagem de cada regra ----------
const conta = async () => JSON.stringify(await q(`select (select count(*) from multiplica.perfil) p, (select count(*) from multiplica.regiao) r, (select count(*) from multiplica.gasto) g, (select count(*) from multiplica.pagamento) t,
  (select count(*) from multiplica.link) l, (select count(*) from multiplica.auditoria) a, (select md5(string_agg(o::text, '|' order by o.id)) from multiplica.organizacao o) o`))
const antes = await conta()
const NOME = ['perfil_nome_invalido', 'O nome do perfil tem de 3 a 40 caracteres.'], REG = ['regiao_nome_invalido', 'O nome da região tem de 2 a 60 caracteres.']
const NIVEL = ['regiao_nivel_invalido', 'A região fica em 1 de 3 níveis. Só a do primeiro nível não tem região acima.']
const novoPerfil = (a, nome, extra = {}) => [a, 'perfil_criar($1, $2)', [{ nome, destinos: [], ...extra }]], muda = (a, id, d) => [a, 'perfil_mudar($1, $2, $3)', [id, d]]
const cria = (nome, nivel = 0, pai = null, cor = null) => [coord, 'regiao_criar($1, $2, $3, $4, $5)', [nome, nivel, pai, cor]], mudaR = (d) => [coord, 'regiao_mudar($1, $2, $3)', [regiao, d]]
const gastar = (d) => [coord, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'material', valor_combinado: 1, ...d }]], pagar = (d) => [coord, 'pagamento_incluir($1, $2, $3)', [gasto, { forma: 'pix', valor: 1, ...d }]]
const link = (tipo, rotulo, pf = null, slug = 'link-novo') => [coord, 'link_criar($1, $2, $3, $4, null, $5)', [slug, tipo, rotulo, pf]], marca = (d) => [org, 'organizacao_ajustar($1, $2)', [d]]
const ESPERADO = [
  ...[[coord, perfil], [org, perfilOrg]].flatMap(([a, id]) => [...[undefined, '', '  ab  ', 'n'.repeat(41)].map((n) => ['nome do perfil', ...novoPerfil(a, n), ...NOME]), ...['', 'ab', 'n'.repeat(41)].map((nome) => ['nome do perfil', ...muda(a, id, { nome }), ...NOME])]),
  ['nome do perfil', ...novoPerfil(coord, ' Perfil da Prova '), 'perfil_repetido', 'Já existe um perfil com este nome. Escolha outro nome.'], ['nome do perfil', ...novoPerfil(coord, 'Perfil', { destinos: ['cofre'] }), 'perfil_telas_invalidas', 'Escolha as telas do perfil na lista.'],
  ['nome do perfil', ...muda(org, perfilOrg, { preso_a_regiao: true }), 'perfil_so_da_candidatura', 'O perfil da organização não fica preso à própria rede nem a uma região.'],
  ...[null, '', ' x ', 'n'.repeat(61)].map((n) => ['região', ...cria(n), ...REG]), ...['', 'x', 'n'.repeat(61)].map((nome) => ['região', ...mudaR({ nome }), ...REG]),
  ['região', ...cria('Norte', 1), ...NIVEL], ['região', ...cria('Norte', null), ...NIVEL], ['região', ...cria('Norte', -1), ...NIVEL],
  ...[null, -1].map((valor_combinado) => ['gasto e pagamento', ...gastar({ valor_combinado }), 'valor_invalido', 'Informe o valor combinado em reais, 0 ou mais.']), ...[null, 0, -5].map((valor) => ['gasto e pagamento', ...pagar({ valor }), 'valor_invalido', 'Informe o valor do pagamento em reais, maior que 0.']),
  ['gasto e pagamento', ...gastar({ valor_combinado: 1e12 }), 'dados_invalidos', 'Um campo veio fora do formato. Confira os dados.'], ['gasto e pagamento', ...pagar({ data: 'ontem' }), 'dados_invalidos', 'Um campo veio fora do formato. Confira os dados.'],
  ...['x', 'n'.repeat(61)].map((n) => ['convite', ...link('nomeado', n), 'rotulo_invalido', 'O nome do convite tem de 2 a 60 caracteres.']), ['convite', ...link(null, 'Convite'), 'tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.'],
  ['convite', ...link('equipe', 'Equipe'), 'perfil_obrigatorio', 'Escolha o perfil de quem entra por este convite.'], ['convite', ...link('nomeado', 'Convite', null, 'link-da-prova'), 'slug_em_uso', 'Este final do link já está em uso. Escolha outro.'],
  ...[null, '', 'x', 'n'.repeat(81)].map((marca_nome) => ['organização', ...marca({ exibicao: 'marca', marca_nome }), 'marca_nome_invalido', 'O nome da marca tem de 2 a 80 caracteres.']),
]
for (const [grupo, a, sql, args, cod, texto] of ESPERADO) {
  const e = await fn(a, sql, args).then(() => ({ message: 'gravou' }), (x) => x)
  p.ok(grupo, e.message === cod && e.detail === texto, `${sql} ${JSON.stringify(args).slice(0, 70)}: ${e.message} | ${e.detail}`)
}
p.ok('recusa não grava', (await conta()) === antes, 'nenhuma recusa grava cadastro nem histórico')
// O limite é aceito nas 2 pontas, contado em caracteres.
for (const nome of ['abc', 'é'.repeat(40)]) p.ok('nome do perfil', !!(await fn(coord, 'perfil_criar($1, $2)', [{ nome, destinos: [] }]).catch(() => null)), `aceita ${nome.length} caracteres`)
for (const nome of ['SP', 'é'.repeat(60)]) p.ok('região', !!(await fn(coord, 'regiao_criar($1, $2, 0)', [nome]).catch(() => null)), `aceita ${nome.length} caracteres`)
// A recusa solta a chave: corrigir e enviar de novo grava.
const comChave = (nome) => chamar(db, coord, 'select multiplica.regiao_criar($1, $2, 0) r', [nome], { 'x-multiplica-chave': '44444444-4444-4444-8444-444444444444' }).then(() => 'gravou', (e) => e.message)
p.ok('região', (await comChave('x')) === 'regiao_nome_invalido' && (await comChave('Sul')) === 'gravou' && (await comChave('Sul')) === 'gravacao_repetida', 'a recusa solta a chave da gravação')
// A regra é interna: quem chama pela API não a alcança.
p.ok('regra única', (await um(`select has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('public', p.oid, 'execute') from pg_proc p where p.proname = 'erro_de_gravacao'`)) === false, 'erro_de_gravacao não tem grant')

// ---------- população de MT: a estimativa do IBGE em uso ----------
const POP = JSON.parse(readFileSync(new URL('../cargas/populacao.json', import.meta.url), 'utf8')).municipios
const pop = await q(`select cod_ibge c, populacao p from multiplica.municipio where cod_ibge in ('5101837', '5106240', '5107925') order by 1`)
p.ok('população', JSON.stringify(pop.map((x) => [x.c, Number(x.p)])) === JSON.stringify(['5101837', '5106240', '5107925'].map((c) => [c, POP[c]])), JSON.stringify(pop))
process.exit(p.imprimir('Prova 37: erro tratado nas funções com grant (onda B4)') ? 1 : 0)
