// Prova 28 (onda B2): Frente sem partido fora de Ajustes (B3), origem, espera da senha, sessão vencida, destino do
// perfil em toda leitura (P1 e pedido 4), convite que não diz se o dado existe (pedido 2) e exclusão na trilha (LGPD).
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe, novoAcesso, novaSessao } from './base.mjs'
import { createHash } from 'node:crypto'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const anon = (sql, args, ip, extra) => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r, ip, undefined, extra)
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = await um(`select campanha_id from multiplica.membro where id = $1`, [coord.id])

// ---------- 1. B3: Frente esconde, Partido mostra ----------
const tudo = { destinos: ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes'], ver: true, editar: true, financeiro: true }
const org = async (tipo, sigla) => um(`insert into multiplica.organizacao (nome, slug, tipo, partido_sigla, exibicao, marca_nome) values ($1, $2, $3, $4, 'marca', $1) returning id`,
  [`Org de prova ${tipo}`, `org-prova-${tipo}`, tipo, sigla])
const alvo = c1
const dados = (await q(`select partido_sigla, numero from multiplica.campanha where id = $1`, [alvo]))[0]
await q(`update multiplica.organizacao_campanha set situacao = 'encerrada' where campanha_id = $1`, [alvo]).catch(async () => q(`delete from multiplica.organizacao_campanha where campanha_id = $1`, [alvo]))
const slugC = await um(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and organizacao_id is null and ativo and (validade is null or validade > now()) limit 1`, [alvo])
await chamar(db, coord, `select multiplica.campanha_ajustar($1, '{"convite_texto":"Texto da prova"}') r`)
await q(`insert into multiplica.auditoria (membro, campanha_id, acao, alvo_tipo, alvo_id, detalhe) values ($1, $2, 'organizacao_candidatura_ajustar', 'campanha', ($2::uuid)::text, $3)`,
  [coord.id, alvo, { antes: { numero: dados.numero, partido_sigla: dados.partido_sigla }, depois: { numero: dados.numero, partido_sigla: dados.partido_sigla } }])
const mostra = (o) => { const t = JSON.stringify(o); return t.includes(`"${dados.numero}"`) || new RegExp(`"${dados.partido_sigla}"`).test(t) }
const saidas = async () => ({
  convite_abrir: await anon('select multiplica.convite_abrir($1) r', [slugC]),
  inicio: await chamar(db, coord, 'select multiplica.inicio($1) r'),
  historico_listar: await chamar(db, coord, `select multiplica.historico_listar($1, '{"acao":"organizacao_candidatura_ajustar"}') r`),
  planilha: await chamar(db, coord, `select multiplica.planilha($1, 'historico', '{"acao":"organizacao_candidatura_ajustar"}') r`),
  campanha_abrir: await chamar(db, coord, 'select multiplica.campanha_abrir($1) r'),
  campanha_ajustar: await chamar(db, coord, `select multiplica.campanha_ajustar($1, '{"situacao":"ativa"}') r`),
})
const EM_AJUSTES = ['campanha_abrir', 'campanha_ajustar']
for (const [f, o] of Object.entries(await saidas())) p.ok('sem organização', mostra(o), `${f}: candidatura sem organização mostra partido e número`)
const partido = await org('partido', dados.partido_sigla)
const ligar = (o) => q(`insert into multiplica.organizacao_campanha (organizacao_id, campanha_id) values ($1, $2)`, [o, alvo])
await ligar(partido)
for (const [f, o] of Object.entries(await saidas())) p.ok('candidatura de Partido', mostra(o), `${f}: candidatura de Partido continua mostrando`)
const frente = await org('frente', null)
await ligar(frente)
for (const [f, o] of Object.entries(await saidas())) p.ok('candidatura da Frente', mostra(o) === EM_AJUSTES.includes(f), `${f}: ${EM_AJUSTES.includes(f) ? 'mostra (Ajustes)' : 'esconde'} partido e número`)
const pt = (await saidas()).convite_abrir
p.ok('candidatura da Frente', !/"partido"|"numero"/.test(JSON.stringify(pt.apresentacao.candidatura)) && pt.apresentacao.contexto === 'campanha', 'convite sem as chaves partido e numero, e sem dizer que há uma Frente')
const semAjustes = await novoAcesso(db, { campanha: alvo }, { ...tudo, destinos: tudo.destinos.filter((d) => d !== 'ajustes') })
p.ok('candidatura da Frente', (await erroDe(chamar(db, semAjustes, 'select multiplica.campanha_abrir($1) r'))) === 'sem_permissao', 'perfil sem Ajustes não abre partido e número')
await q(`insert into multiplica.link (slug, campanha_id, organizacao_id, tipo, rotulo) values ('prova-do-partido', $1, $2, 'nomeado', 'Do Partido'), ('prova-da-frente', $1, $3, 'nomeado', 'Da Frente')`, [alvo, partido, frente])
p.ok('link com organização', mostra(await anon(`select multiplica.convite_abrir('prova-do-partido') r`)), 'o link do próprio Partido mostra, mesmo com Frente ativa')
p.ok('link com organização', !mostra(await anon(`select multiplica.convite_abrir('prova-da-frente') r`)), 'o link da Frente esconde')
await q(`update multiplica.organizacao set ativo = false where id = $1`, [frente])
p.ok('candidatura da Frente', mostra((await saidas()).convite_abrir), 'Frente desativada deixa de esconder')

// ---------- 2. origem ----------
const origem = (cab) => db.transaction(async (tx) => { await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(cab)]); return (await tx.query('select multiplica.origem_hash() r')).rows[0].r })
const h = (ip) => createHash('sha256').update('multiplica|' + ip).digest('hex')
p.ok('origem', (await origem({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '1.1.1.1, 198.51.100.7' })) === h('198.51.100.7'), 'vale o cf-connecting-ip, com o mesmo hash de antes em IPv4')
p.ok('origem', (await origem({ 'x-forwarded-for': '1.1.1.1, 198.51.100.7' })) === h('198.51.100.7'), 'sem ele, vale o último item de x-forwarded-for, que o cliente não escolhe')
p.ok('origem', (await origem({ 'x-forwarded-for': '9.9.9.9, 198.51.100.7' })) === (await origem({ 'x-forwarded-for': '8.8.8.8, 198.51.100.7' })), 'trocar o 1º item não troca a origem')
p.ok('origem', (await origem({ 'x-real-ip': '1.2.3.4' })) === h('sem-origem'), 'x-real-ip do cliente não vale')
p.ok('origem', (await origem({ 'cf-connecting-ip': '2001:db8:1:2::1' })) === (await origem({ 'cf-connecting-ip': '2001:db8:1:2:ffff::9' })), 'IPv6 da mesma rede /64 é a mesma origem')
p.ok('origem', (await origem({ 'cf-connecting-ip': '2001:db8:1:2::1' })) !== (await origem({ 'cf-connecting-ip': '2001:db8:1:3::1' })), 'IPv6 de outra /64 é outra origem')

// ---------- 3. espera da senha por origem ----------
const EMAIL = 'coordenacao.c1@example.com'
await q(`update multiplica.conta set senha_hash = extensions.crypt('Senha certa 2026', extensions.gen_salt('bf', 4)), trocar_senha = false where email = $1`, [EMAIL])
const entrar = (email, senha, ip) => anon('select multiplica.entrar($1, $2) r', [email, senha], ip)
const A = '203.0.113.50', B = '203.0.113.51'
const semTempo = (r) => { const { espere_segundos, ...x } = r; return JSON.stringify(x) }
let r
for (let i = 1; i <= 4; i++) r = await entrar(EMAIL, 'errada', A)
p.ok('espera da senha', !('espere_segundos' in r), '4 erros: ainda sem espera')
r = await entrar(EMAIL, 'errada', A)
p.ok('espera da senha', r.espere_segundos === 60, `5º erro: ${r.espere_segundos} s de espera`)
const certaA = await entrar(EMAIL, 'Senha certa 2026', A)
p.ok('espera da senha', certaA.erro === 'entrada_recusada' && certaA.espere_segundos > 0, 'na espera, a origem que errou não entra, nem com a senha certa')
p.ok('espera da senha', (await entrar(EMAIL, 'Senha certa 2026', B)).ok === true, 'a pessoa dona da conta entra de outra origem na mesma hora')
const passos = []
for (let i = 0; i < 5; i++) {
  await q(`update multiplica.entrada_espera set ate = now() - interval '1 second' where ate is not null`)
  passos.push((await entrar(EMAIL, 'errada', A)).espere_segundos / 60)
}
p.ok('espera da senha', passos.join() === '2,4,8,15,15', `a espera cresce: 1, ${passos.join(', ')} minutos`)
await q(`delete from multiplica.tentativa`)
const inex = []; const exis = []
for (let i = 0; i < 6; i++) { inex.push(await entrar('ninguem@example.com', 'errada', '203.0.113.60')); exis.push(await entrar(EMAIL, 'errada', '203.0.113.61')) }
p.ok('espera da senha', inex.every((x, i) => semTempo(x) === semTempo(exis[i]) && ('espere_segundos' in x) === ('espere_segundos' in exis[i])), 'e-mail que não existe responde e espera igual ao que existe')
await q(`update multiplica.entrada_espera set ate = now() - interval '1 second' where ate is not null`)
p.ok('espera da senha', (await entrar(EMAIL, 'Senha certa 2026', A)).ok === true && (await um(`select count(*)::int from multiplica.entrada_espera where origem_hash = $1`, [h(A)])) === 0, 'passada a espera, a senha certa entra e zera a conta de erros')
for (let i = 0; i < 5; i++) await entrar(EMAIL, 'errada', A)
const nova = await db.transaction(async (tx) => (await tx.query(`select multiplica.senha_nova_gravar(id, id) r from multiplica.conta where email = $1`, [EMAIL])).rows[0].r)
p.ok('espera da senha', (await entrar(EMAIL, nova, A)).ok === true, 'a senha nova dada pela equipe entra na hora, da mesma origem')
p.ok('espera da senha', (await um(`select count(*)::int from multiplica.auditoria where acao = 'conta_bloqueio' and detalhe ->> 'so_esta_origem' = 'true'`)) > 0, 'a espera fica no histórico')
p.ok('espera da senha', !JSON.stringify(await q('select * from multiplica.entrada_espera')).includes('@'), 'a tabela guarda só hash')
await q(`delete from multiplica.tentativa`)

// ---------- 4. sessão vencida apagada ----------
await q(`update multiplica.conta set trocar_senha = false where email = $1`, [EMAIL])
await q(`insert into multiplica.sessao (token_hash, conta_id, criada_em, usada_em, expira_em)
  select encode(extensions.digest('velha' || i, 'sha256'), 'hex'), $1, now() - interval '3 days', now() - interval '13 hours', now() + interval '1 day' from generate_series(1, 30) i`, [coord.usuario])
const viva = await novaSessao(db, coord.usuario)
await q(`update multiplica.sessao set usada_em = now() - interval '11 hours' where token_hash = encode(extensions.digest($1::text, 'sha256'), 'hex')`, [viva])
await q(`update multiplica.conta set senha_hash = extensions.crypt('Senha certa 2026', extensions.gen_salt('bf', 4)) where id = $1`, [coord.usuario])
p.ok('sessão vencida', (await entrar(EMAIL, 'Senha certa 2026', B)).ok && (await um(`select count(*)::int from multiplica.sessao where usada_em < now() - interval '12 hours'`)) === 0, '1 entrada apaga as sessões vencidas')
p.ok('sessão vencida', Array.isArray(await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r, undefined, viva)), 'a sessão com 11 horas sem uso continua valendo')

// ---------- 5. toda leitura confere o destino ----------
const pessoa = await um(`select id from multiplica.pessoa where campanha_id = $1 and nivel = 1 and removido_em is null order by seq limit 1`, [c1])
const LEITURAS = {
  'inicio($1)': ['inicio', 'planilhas'], 'pessoas_listar($1)': ['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes', 'planilhas'],
  [`pessoas_listar($1, '{"texto":"ana"}')`]: ['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes', 'planilhas', 'gastos', 'equipe'],
  [`pessoa_abrir($1, '${pessoa}')`]: ['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes'], [`rede_abrir($1, '${pessoa}')`]: ['pessoas', 'minha_rede', 'mapa'],
  'liderancas_listar($1)': ['pessoas', 'minha_rede'], 'mapa_dados($1)': ['mapa', 'pessoas', 'minha_rede', 'inicio'], 'regiao_listar($1)': ['mapa', 'pessoas', 'minha_rede', 'equipe', 'ajustes'],
  'link_listar($1)': ['convites', 'planilhas'], [`link_dias($1, '${slugC}')`]: ['convites'], 'meta_listar($1)': ['ajustes'], 'gasto_listar($1)': ['gastos'],
  'aliado_listar($1)': ['simular'], 'cenario_listar($1)': ['simular'], 'equipe_listar($1)': ['equipe'], 'perfil_listar($1)': ['equipe'], 'historico_listar($1)': ['historico'],
  'titular_listar($1)': ['pessoas'], 'campanha_abrir($1)': ['ajustes'],
  [`planilha($1, 'pessoas')`]: ['planilhas', 'pessoas', 'minha_rede', 'mapa'], [`planilha($1, 'liderancas')`]: ['planilhas', 'pessoas', 'minha_rede', 'mapa'],
  [`planilha($1, 'numeros')`]: ['planilhas', 'inicio'], [`planilha($1, 'links')`]: ['planilhas', 'convites'], [`planilha($1, 'gastos')`]: ['gastos'], [`planilha($1, 'metas')`]: ['ajustes'],
  [`planilha($1, 'equipe')`]: ['equipe'], [`planilha($1, 'historico')`]: ['historico'], [`planilha($1, 'aliados')`]: ['simular'],
  [`pessoa_acao($1, array['${pessoa}']::uuid[], 'baixar_planilha')`]: ['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes'],
}
const DESTINOS = ['inicio', 'pessoas', 'mapa', 'convites', 'minha_rede', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes']
for (const d of [null, ...DESTINOS]) {
  const a = await novoAcesso(db, { campanha: c1 }, { destinos: d ? [d] : [], ver: true, editar: true, financeiro: true })
  const errados = []
  for (const [sql, abre] of Object.entries(LEITURAS)) {
    const e = await erroDe(chamar(db, a, `select multiplica.${sql} r`))
    if ((e === null) !== abre.includes(d) || (e !== null && e !== 'sem_permissao')) errados.push(`${sql.slice(0, 40)}: ${e}`)
  }
  p.ok('destino do perfil', errados.length === 0, `perfil só com ${d || 'nada'}: ${errados.join('; ')}`)
}
// Função de leitura nova tem de conferir o destino: com o perfil vazio, nada que receba p_acesso responde.
// Exceção: as 2 que contam. Elas só trazem o que o perfil abre, então voltam vazias.
const vazio = await novoAcesso(db, { campanha: c1 }, { destinos: [], ver: true, editar: true, financeiro: true })
const comAcesso = await q(`select p.proname nome, p.pronargs - p.pronargdefaults obrig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'multiplica' and has_function_privilege('anon', p.oid, 'execute') and p.proargnames[1] = 'p_acesso' and p.pronargs - p.pronargdefaults = 1`)
const CONTAM = ['gestao_resumo', 'planilhas_contar'], abertas = []
// acesso_abrir confere a permissão financeira, não o destino, e não traz dado: só o bilhete e os endereços
const semDado = await chamar(db, vazio, 'select multiplica.acesso_abrir($1) r')
p.ok('destino do perfil', JSON.stringify(Object.keys((semDado.rows ?? semDado)[0]?.r ?? semDado).sort()) === '["bilhete","junto","modulo"]', 'acesso_abrir com a permissão e sem destino: só bilhete e endereços')
for (const f of comAcesso) if (!CONTAM.includes(f.nome) && f.nome !== 'acesso_abrir' && (await erroDe(chamar(db, vazio, `select multiplica.${f.nome}($1) r`))) !== 'sem_permissao') abertas.push(f.nome)
p.ok('destino do perfil', abertas.length === 0 && comAcesso.length >= 14, `perfil sem destino recebe sem_permissao nas ${comAcesso.length - CONTAM.length - 1} funções que pedem só o acesso (abertas: ${abertas.join(', ')})`)
for (const f of CONTAM) {
  const r = (await chamar(db, vazio, `select multiplica.${f}($1) r`))
  p.ok('destino do perfil', JSON.stringify(r?.r ?? r?.[0]?.r ?? r) === '{}', `${f} volta vazia para o perfil sem destino: ${JSON.stringify(r)}`)
}
const contato = (a) => erroDe(chamar(db, a, `select multiplica.pessoa_acao($1, array[$2]::uuid[], 'registrar_contato', '{"tipo":"ligacao","resultado":"respondeu"}') r`, [pessoa]))
p.ok('destino do perfil', (await contato(await novoAcesso(db, { campanha: c1 }, { destinos: ['pessoas'], ver: true }))) === 'sem_permissao', 'registrar contato sem a permissão de editar: recusado')
p.ok('destino do perfil', (await contato(await novoAcesso(db, { campanha: c1 }, { destinos: ['pessoas'], ver: true, editar: true }))) === null, 'com a permissão de editar: registra')

// ---------- 6. convite que não diz se o dado existe ----------
await q(`update multiplica.campanha set campos_cadastro = array['email', 'cpf', 'redes', 'nascimento'] where id = $1`, [c1])
const mun = await um(`select municipio_cod from multiplica.pessoa where id = $1`, [pessoa])
const ip = (() => { let i = 0; return () => `198.18.${Math.floor(++i / 200)}.${i % 200 + 1}` })()
const base = (x) => ({ pais: 'BR', municipio: mun, tem_16_anos: true, consentimentos: { cadastro: true, mensagens: true }, ...x })
const convidar = (x, slug = slugC) => anon('select multiplica.convite_cadastrar($1, $2) r', [slug, base(x)], ip())
const abrir = (slug) => anon('select multiplica.convite_abrir($1) r', [slug], ip())
const CPF = '52998224725'
const dona = await convidar({ nome: 'Dalva Prova Silva', celular: '11900008001', email: 'dalva@example.com', cpf: CPF, redes: [{ rede: 'instagram', conta: 'dalva.prova' }] })
const donaId = await um(`select id from multiplica.pessoa where email = 'dalva@example.com'`)
const seguinte = await convidar({ nome: 'Filho Da Dalva', celular: '11900008002' }, dona.slug)
const total = () => um('select count(*)::int from multiplica.pessoa')
const forma = (x) => JSON.stringify(Object.keys(x).sort())
const CASOS = {
  'CPF de quem já está': [{ nome: 'Rosa Teste Um', cpf: CPF }, { nome: 'Rosa Teste Um', cpf: '11144477735' }, 0],
  'e-mail, mesmo nome': [{ nome: 'Dalva Outra Vez', email: 'dalva@example.com' }, { nome: 'Dalva Outra Vez', email: 'livre1@example.com' }, 0],
  'e-mail, outro nome': [{ nome: 'Marcos Teste Dois', email: 'DALVA@example.com' }, { nome: 'Marcos Teste Dois', email: 'livre2@example.com' }, 1],
  'rede social, outro nome': [{ nome: 'Marcos Teste Tres', redes: [{ rede: 'instagram', conta: '@Dalva.Prova' }] }, { nome: 'Marcos Teste Tres', redes: [{ rede: 'instagram', conta: 'livre.tres' }] }, 1],
  'rede social, mesmo nome': [{ nome: 'Dalva De Novo', redes: [{ rede: 'instagram', conta: 'dalva.prova' }] }, { nome: 'Dalva De Novo', redes: [{ rede: 'instagram', conta: 'livre.quatro' }] }, 0],
  'os 3 juntos': [{ nome: 'Dalva Tudo Junto', email: 'dalva@example.com', cpf: CPF, redes: [{ rede: 'instagram', conta: 'dalva.prova' }] },
    { nome: 'Dalva Tudo Junto', email: 'livre5@example.com', cpf: '39053344705', redes: [{ rede: 'instagram', conta: 'livre.cinco' }] }, 0],
}
let cel = 11900009000
for (const [nome, [comDado, livre, nasce]] of Object.entries(CASOS)) {
  const t0 = await total()
  const cA = String(++cel), cB = String(++cel)
  const a = await convidar({ ...comDado, celular: cA }); const t1 = await total(); const b = await convidar({ ...livre, celular: cB })
  p.ok('convite sem aviso', a.ok === true && b.ok === true && forma(a) === forma(b) && a.nome === b.nome && a.nivel === b.nivel && a.situacao === b.situacao, `${nome}: a mesma resposta (${JSON.stringify(a)} e ${JSON.stringify(b)})`)
  p.ok('convite sem aviso', t1 - t0 === nasce, `${nome}: nasceram ${t1 - t0} pessoas (esperado ${nasce})`)
  const va = await abrir(a.slug); const vb = await abrir(b.slug)
  const limpo = (v) => JSON.stringify({ ...v, slug: 0 })
  p.ok('convite sem aviso', limpo(va) === limpo(vb), `${nome}: o link recebido abre igual nos 2 casos, sem o nome nem a conta de quem já estava`)
  const ra = await convidar({ ...comDado, celular: cA }); const rb = await convidar({ ...livre, celular: cB })
  p.ok('convite sem aviso', ra.erro === 'celular_ja_na_rede' && rb.erro === ra.erro && ra.link === a.slug && rb.link === b.slug && ra.mensagem === rb.mensagem, `${nome}: enviar de novo também responde igual`)
  const ia = await convidar({ ...comDado, celular: String(++cel), tem_16_anos: false }); const ib = await convidar({ ...livre, nome: livre.nome, email: undefined, cpf: undefined, redes: [], celular: String(++cel), tem_16_anos: false })
  p.ok('convite sem aviso', ia.erro === 'idade_nao_declarada' && ib.erro === ia.erro, `${nome}: erro de outro campo sai igual`)
}
const doisInsta = [{ rede: 'instagram', conta: 'dalva.prova' }, { rede: 'instagram', conta: 'outra.conta' }]
p.ok('convite sem aviso', (await convidar({ nome: 'Marcos Rede', celular: '11900008100', redes: doisInsta })).erro === 'rede_repetida', '2 contas da mesma rede: o mesmo erro, com ou sem dado repetido')
const donos = await q(`select nome, email, cpf_hash is not null cpf from multiplica.pessoa where id = $1`, [donaId])
p.ok('convite sem aviso', donos[0].nome === 'Dalva Prova Silva' && donos[0].email === 'dalva@example.com' && donos[0].cpf, 'o cadastro de quem já estava não muda')
const rep = (await q(`select slug from multiplica.link where tipo = 'repetido' and dono_pessoa = $1 order by criado_em limit 1`, [donaId]))[0].slug
const filho = await convidar({ nome: 'Quem Veio Pelo Repetido', celular: '11900008101' }, rep)
p.ok('convite sem aviso', filho.ok && (await um(`select indicado_por from multiplica.pessoa where nome = 'Quem Veio Pelo Repetido'`)) === donaId, 'quem entra pelo link repetido fica indicado pela pessoa que já estava')
p.ok('convite sem aviso', (await um(`select count(*)::int from multiplica.auditoria where acao = 'cadastro_dado_repetido' and campanha_id = $1`, [c1])) === 6
  && !/dalva|529982|@/i.test(JSON.stringify(await q(`select detalhe from multiplica.auditoria where acao = 'cadastro_dado_repetido'`))), 'a equipe vê os 6 casos no Histórico, sem o dado')
p.ok('convite sem aviso', !JSON.stringify(await chamar(db, coord, 'select multiplica.link_listar($1) r')).includes(rep), 'a lista de convites não mostra o link repetido')
const celRep = await um(`select $1::text`, ['11900009001'])
const pedRep = await anon(`select multiplica.titular_pedir($1, 'BR', $2, 'excluir') r`, [(await q(`select slug from multiplica.link where repetido_nome = 'Rosa Teste Um'`))[0].slug, celRep], ip())
p.ok('convite sem aviso', pedRep.ok && (await um(`select count(*)::int from multiplica.pedido_titular where pessoa_id = $1 and tipo = 'excluir'`, [donaId])) === 1, 'Meus dados funciona com o link repetido e o celular daquele envio')

// ---------- 7. exclusão na trilha ----------
await q(`update multiplica.pessoa set segmento = (select chave from multiplica.segmento limit 1) where id = $1`, [donaId])
await chamar(db, coord, `select multiplica.pessoa_acao($1, array[$2]::uuid[], 'nome_exibicao', '{"nome_exibicao":"Dalvinha Da Prova"}') r`, [donaId])
await chamar(db, coord, `select multiplica.planilha($1, 'pessoas', '{"texto":"dalva prova"}') r`)
p.ok('exclusão na trilha', !/Dalvinha|dalva/i.test(JSON.stringify(await q(`select detalhe from multiplica.auditoria where acao in ('pessoa_nome_exibicao', 'planilha') and campanha_id = $1`, [c1]))), 'linha nova não guarda o nome nem o texto da busca')
await chamar(db, coord, `select multiplica.link_criar($1, 'convite-da-dalva', 'nomeado', 'Convite da Dalva', $2) r`, [donaId])
await chamar(db, coord, `select multiplica.link_mudar($1, 'convite-da-dalva', '{"rotulo":"Rua da Dalva"}') r`)
// Linhas no formato antigo, como as que já existem.
const velha = (acao, detalhe, camp = c1) => q(`insert into multiplica.auditoria (membro, campanha_id, acao, alvo_tipo, detalhe) values ($1, $2, $3, 'x', $4)`, [coord.id, camp, acao, detalhe])
await velha('pessoa_nome_exibicao', { pessoas: [donaId], afetadas: 1, valor: { nome_exibicao: 'Dalvinha Antiga' } })
await velha('planilha', { filtro: { texto: 'DALVA' }, linhas: 1 }); await velha('planilha', { filtro: { texto: '900008001' }, linhas: 1 })
await velha('planilha', { filtro: { link: dona.slug }, linhas: 1 }); await velha('planilha', { filtro: { texto: 'zoraide' }, linhas: 1 })
await velha('pessoa_nome_exibicao', { pessoas: [pessoa], afetadas: 1, valor: { nome_exibicao: 'Fica Aqui' } })
const antes = await um('select count(*)::int from multiplica.auditoria')
const alvoAud = (await q(`select id, detalhe from multiplica.auditoria where detalhe #>> '{valor,nome_exibicao}' = 'Dalvinha Antiga'`))[0]
const livre = (sql, args = [], pess = donaId) => erroDe(db.transaction(async (tx) => { if (pess) await tx.query(`select set_config('multiplica.apaga_pessoa', $1, true)`, [pess]); await tx.query(sql, args) }))
p.ok('trilha protegida', (await livre(`update multiplica.auditoria set detalhe = '{}' where id = $1`, [alvoAud.id])) === 'auditoria_so_inclusao', 'com pedido aberto, trocar o detalhe por outro valor é recusado')
p.ok('trilha protegida', (await livre(`update multiplica.auditoria set quando = now() where id = $1`, [alvoAud.id])) === 'auditoria_so_inclusao', 'trocar a hora é recusado')
p.ok('trilha protegida', (await livre(`update multiplica.auditoria set detalhe = multiplica.trilha_apagada(detalhe) where id = $1`, [alvoAud.id], null)) === 'auditoria_so_inclusao', 'sem a pessoa do pedido, apagar é recusado')
p.ok('trilha protegida', (await livre(`update multiplica.auditoria set detalhe = multiplica.trilha_apagada(detalhe) where id = $1`, [alvoAud.id], pessoa)) === 'auditoria_so_inclusao', 'pessoa sem pedido de exclusão aberto: recusado')
p.ok('trilha protegida', (await livre(`delete from multiplica.auditoria where id = $1`, [alvoAud.id])) === 'auditoria_so_inclusao', 'excluir linha é recusado')
const pedido = await um(`select id from multiplica.pedido_titular where pessoa_id = $1 and tipo = 'excluir' and atendido_em is null`, [donaId])
await chamar(db, coord, 'select multiplica.titular_atender($1, $2) r', [pedido])
const restos = await q(`select id, acao, alvo_id, detalhe from multiplica.auditoria where (coalesce(alvo_id, '') || detalhe::text) ~* 'dalva|dalvinha|900008001'`)
p.ok('exclusão na trilha', restos.length === 0, `nenhuma linha guarda nome, celular ou link da pessoa excluída (${JSON.stringify(restos).slice(0, 300)})`)
p.ok('exclusão na trilha', (await um('select count(*)::int from multiplica.auditoria')) === antes + 1, 'nenhuma linha sai: entra só a do atendimento')
const at = await um(`select detalhe from multiplica.auditoria where acao = 'titular_atender' order by id desc limit 1`)
p.ok('exclusão na trilha', at.trilha_apagada >= 6, `o atendimento registra ${at.trilha_apagada} linhas apagadas`)
p.ok('exclusão na trilha', (await um(`select count(*)::int from multiplica.auditoria where detalhe::text ~ 'Fica Aqui|zoraide'`)) === 2, 'as linhas de outras pessoas não mudam')
const dep = (await q(`select segmento, nome, nome_exibicao, email from multiplica.pessoa where id = $1`, [donaId]))[0]
p.ok('exclusão na trilha', dep.segmento === null && dep.nome === 'Pessoa removida' && dep.nome_exibicao === null && dep.email === null, 'segmento limpo com o resto do cadastro')
const lk = await q(`select slug, rotulo, repetido_nome, repetido_celular_hash, ativo from multiplica.link where dono_pessoa = $1`, [donaId])
p.ok('exclusão na trilha', lk.length >= 5 && !/dalva|rosa/i.test(JSON.stringify(lk)) && lk.every((l) => !l.ativo && !l.repetido_celular_hash), 'os links da pessoa perdem nome, endereço e hash do celular')
p.ok('exclusão na trilha', (await um(`select count(*)::int from multiplica.pessoa where indicado_por = $1`, [donaId])) >= 2 && seguinte.ok, 'a rede dela continua ligada')

process.exit(p.imprimir('Prova 28: Frente, entrada, destinos, convite e exclusão') ? 1 : 0)
