// Prova 9: celular já cadastrado e pedido do titular (LGPD, art. 18; Resolução TSE 23.610, arts. 10 e 33).
// Celular repetido só devolve o link quando o primeiro nome também bate; nada mais vaza.
// titular_pedir responde igual para dados que batem e que não batem; excluir anonimiza e deixa o nó na rede.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const slugC1 = (await q(`select slug from multiplica.campanha where id = $1`, [camp.ana]))[0].slug
const anon = (sql, args, ip) => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r, ip)
const cadastrar = (slug, dados, ip) => anon(`select multiplica.convite_cadastrar($1, $2) r`, [slug, dados], ip)
// Cada pedido sai de uma origem diferente, salvo na prova do limite.
let origem = 0
const pedir = (slug, pais, cel, tipo, ip = `192.0.2.${++origem}`) =>
  anon(`select multiplica.titular_pedir($1, $2, $3, $4) r`, [slug, pais, cel, tipo], ip)
const pessoas = async () => (await q(`select count(*)::int n from multiplica.pessoa`))[0].n
const MSG_SEM_LINK = 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.'

// ---------- celular já cadastrado ----------
const joana = await cadastrar(slugC1, { nome: 'Joana Teixeira Lima', celular: '11900077701', municipio: '3550308',
  tem_16_anos: true, consentimentos: { cadastro: true, mensagens: true, organizacao: true } }, '198.51.100.1')
p.ok('celular repetido', joana.ok === true, `cadastro de referência (${JSON.stringify(joana)})`)
const antes = await pessoas()
const c1 = await cadastrar(slugC1, { nome: 'Joana Souza', celular: '(11) 90007-7701', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.1')
p.ok('celular repetido', c1.erro === 'celular_ja_na_rede' && c1.link === joana.slug, `celular e primeiro nome batem: devolve o link (${JSON.stringify(c1)})`)
const c2 = await cadastrar(slugC1, { nome: '  JOÁNA  lima', celular: '+55 11 90007-7701', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.1')
p.ok('celular repetido', c2.link === joana.slug, `primeiro nome comparado sem acento, sem maiúscula e sem espaço sobrando (${JSON.stringify(c2)})`)
const c3 = await cadastrar(slugC1, { nome: 'Maria Teixeira Lima', celular: '11900077701', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.1')
p.ok('celular repetido', c3.erro === 'celular_ja_na_rede' && c3.mensagem === MSG_SEM_LINK && c3.link === undefined,
  `só o celular bate: código e mensagem, sem link (${JSON.stringify(c3)})`)
const chaves = Object.keys(c3).sort().join()
const txt = JSON.stringify(c3).toLowerCase()
p.ok('celular repetido', chaves === 'erro,mensagem,ok' && !txt.includes('joana') && !txt.includes(joana.slug) && !txt.includes('90007'),
  `nada vaza: só ok, erro e mensagem; sem nome, slug nem número (${chaves})`)
const c4 = await cadastrar(slugC1, { nome: '', celular: '11900077701', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.1')
const c5 = await cadastrar(slugC1, { celular: '11900077701', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.1')
p.ok('celular repetido', c4.link === undefined && c5.link === undefined && c4.erro === 'celular_ja_na_rede' && c5.erro === 'celular_ja_na_rede',
  'nome vazio ou ausente não devolve o link')
p.ok('celular repetido', (await pessoas()) === antes, 'nenhuma tentativa repetida cria pessoa')
// Pessoa removida pela coordenação: nome e celular batem, mas o link não volta.
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const outra = await cadastrar(slugC1, { nome: 'Rita Moraes Duarte', celular: '11900077702', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.1')
const ritaId = (await q(`select dono_pessoa from multiplica.link where slug = $1`, [outra.slug]))[0].dono_pessoa
await chamar(db, coord, `select multiplica.pessoa_acao($1, $2::uuid[], 'remover') r`, [[ritaId]])
const c6 = await cadastrar(slugC1, { nome: 'Rita Moraes', celular: '11900077702', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.1')
p.ok('celular repetido', c6.erro === 'celular_ja_na_rede' && c6.link === undefined, `pessoa removida não devolve o link (${JSON.stringify(c6)})`)

// ---------- pedido do titular: preparo ----------
// X entra com os 3 consentimentos; Y entra pelo link de X; Z pelo link de Y. X recebe os dados opcionais por SQL.
const xId = (await q(`select dono_pessoa from multiplica.link where slug = $1`, [joana.slug]))[0].dono_pessoa
const y = await cadastrar(joana.slug, { nome: 'Yara Campos Neves', celular: '11900077703', municipio: '3509502', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.2')
const z = await cadastrar(y.slug, { nome: 'Zeca Prado Alves', celular: '11900077704', municipio: '3509502', tem_16_anos: true, consentimentos: { cadastro: true } }, '198.51.100.2')
const yId = (await q(`select dono_pessoa from multiplica.link where slug = $1`, [y.slug]))[0].dono_pessoa
const zId = (await q(`select dono_pessoa from multiplica.link where slug = $1`, [z.slug]))[0].dono_pessoa
await db.query(`update multiplica.pessoa set email = 'joana.teixeira@example.com', nascimento = '1980-05-10', cep = '01310100',
  logradouro = 'Avenida Exemplo', numero = '100', complemento = 'Sala 1', bairro = 'Centro', titulo_eleitor = '000000000191',
  zona = '1', secao = '10', cpf_cifrado = x.cifrado, cpf_hash = x.hash
  from multiplica.cpf_proteger('52998224725') x where id = $1`, [xId])
await db.query(`insert into multiplica.pessoa_rede (pessoa_id, rede, identificador) values ($1, 'instagram', '@joana.exemplo')`, [xId])
await db.query(`insert into multiplica.link (slug, campanha_id, dono_pessoa, tipo, rotulo) values ('joana-evento', $1, $2, 'nomeado', 'Evento')`, [camp.ana, xId])
const caminhoAntes = (await q(`select id, caminho::text c, nivel, indicado_por from multiplica.pessoa where id = any($1::uuid[]) order by nivel`, [[yId, zId]]))
const consVigente = async (tipo) => (await q(`select count(*)::int n from multiplica.consentimento where pessoa_id = $1 and tipo = $2 and revogado_em is null`, [xId, tipo]))[0].n
const pedidos = async (where = 'true') => (await q(`select * from multiplica.pedido_titular where ${where} order by pedido_em`))
const rede0 = Number((await chamar(db, coord, 'select multiplica.inicio($1) r')).numeros.find((n) => n.chave === 'rede_total').valor)

// ---------- parar_mensagens e revogar_organizacao valem na hora ----------
p.ok('titular: tipos', (await consVigente('mensagens')) === 1 && (await consVigente('organizacao')) === 0, 'X começa com mensagens vigente e sem autorização da organização (o convite não oferece mais)')
const r1 = await pedir(joana.slug, 'BR', '(11) 90007-7701', 'parar_mensagens')
const ped1 = await pedidos(`pessoa_id = '${xId}' and tipo = 'parar_mensagens'`)
p.ok('titular: tipos', r1.ok === true && (await consVigente('mensagens')) === 0 && ped1.length === 1 && ped1[0].atendido_em && !ped1[0].atendido_por,
  'parar_mensagens revoga na hora e fica registrado já atendido')
const r2 = await pedir(joana.slug, 'BR', '11900077701', 'revogar_organizacao')
const ped2 = await pedidos(`pessoa_id = '${xId}' and tipo = 'revogar_organizacao'`)
p.ok('titular: tipos', r2.ok === false && r2.erro === 'tipo_indisponivel' && (await consVigente('cadastro')) === 1 && ped2.length === 0,
  `revogar_organizacao devolve tipo_indisponivel, não abre pedido e mantém o cadastro (${r2.erro})`)
const r3 = await pedir(joana.slug, 'BR', '11900077701', 'excluir')
const ped3 = await pedidos(`pessoa_id = '${xId}' and tipo = 'excluir'`)
const prazoOk = ped3.length === 1 && ped3[0].atendido_em === null && ped3[0].prazo_em.getTime() - ped3[0].pedido_em.getTime() === 48 * 3600 * 1000
p.ok('titular: tipos', r3.ok === true && prazoOk && /^[0-9a-f]{64}$/.test(ped3[0].origem_hash), 'excluir abre o pedido com prazo de 48 horas e o hash da origem')
await pedir(joana.slug, 'BR', '11900077701', 'excluir')
p.ok('titular: tipos', (await pedidos(`pessoa_id = '${xId}' and tipo = 'excluir'`)).length === 1, 'excluir repetido não abre 2º pedido')

// ---------- dados que não batem: resposta igual, nada gravado ----------
const total0 = (await pedidos()).length
const iguais = []
for (const [slug, cel] of [[joana.slug, '11900077799'], ['nao-existe-esse-link', '11900077701'], ['joana-evento', '11900077701'],
  [y.slug, '11900077701'], [joana.slug, 'abc'], [joana.slug, '']]) {
  for (const tipo of ['excluir', 'parar_mensagens']) {
    const ok = await pedir(joana.slug, 'BR', '11900077701', tipo)
    const ruim = await pedir(slug, 'BR', cel, tipo)
    iguais.push(JSON.stringify(ok) === JSON.stringify(ruim))
  }
}
const total1 = (await pedidos()).length
p.ok('titular: resposta igual', iguais.every(Boolean), `slug errado, link que não é pessoal, link de outra pessoa e celular errado ou inválido: resposta idêntica (${iguais.filter(Boolean).length}/${iguais.length})`)
p.ok('titular: resposta igual', total1 - total0 === 6, `só os 6 pedidos com dados certos de parar_mensagens foram gravados (${total1 - total0})`)
const semPar = (await q(`select count(*)::int n from multiplica.auditoria where acao = 'titular_pedir_sem_par'`))[0].n
p.ok('titular: resposta igual', semPar === 12, `cada tentativa sem par fica no histórico (${semPar})`)
p.ok('titular: resposta igual', (await pedir(joana.slug, 'BR', '11900077701', 'apagar')).erro === 'tipo_invalido', 'tipo fora da lista devolve tipo_invalido')

// ---------- limite por origem ----------
const ip = '198.51.100.77'
let ultimo
for (let i = 0; i < 11; i++) ultimo = await pedir('nao-existe-esse-link', 'BR', '11900077799', 'excluir', ip)
p.ok('titular: limite', ultimo.erro === 'muitas_tentativas', `11ª chamada da mesma origem em 10 minutos recusada (${ultimo.erro})`)
p.ok('titular: limite', (await pedir('nao-existe-esse-link', 'BR', '11900077799', 'excluir', '198.51.100.78')).ok === true, 'outra origem segue livre')

// ---------- permissão: anon, liderança e organização ----------
const pedidoX = ped3[0].id
for (const [nome, sql, args] of [['titular_listar', `select multiplica.titular_listar('00000000-0000-0000-0000-000000000000') r`, []],
  ['titular_atender', `select multiplica.titular_atender('00000000-0000-0000-0000-000000000000', $1) r`, [pedidoX]]]) {
  const e = await erroDe(anon(sql, args))
  p.ok('titular: permissão', e === 'sessao_invalida', `anon sem sessão recusado em ${nome} (${(e || 'passou').slice(0, 40)})`)
}
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
p.ok('titular: permissão', (await erroDe(chamar(db, lid, 'select multiplica.titular_listar($1) r'))) === 'sem_permissao', 'liderança não lista pedidos')
p.ok('titular: permissão', (await erroDe(chamar(db, lid, 'select multiplica.titular_atender($1, $2) r', [pedidoX]))) === 'sem_permissao', 'liderança não atende')
const org = await acessoDe(db, 'frente-admin@example.com')
p.ok('titular: permissão', (await erroDe(chamar(db, org, 'select multiplica.titular_atender($1, $2) r', [pedidoX]))) === 'sem_permissao', 'organização não atende')
const coord2 = await acessoDe(db, 'coordenacao.c2@example.com')
p.ok('titular: permissão', (await erroDe(chamar(db, coord2, 'select multiplica.titular_atender($1, $2) r', [pedidoX]))) === 'pedido_nao_existe', 'outra campanha não acha o pedido')
const inicioLid = await chamar(db, lid, 'select multiplica.inicio($1) r')
p.ok('titular: permissão', !inicioLid.numeros.some((n) => n.chave === 'pedidos_abertos'), 'liderança não recebe o número pedidos_abertos')

// ---------- lista, número e "O que fazer agora" ----------
// 2º pedido de exclusão, de Z, aberto depois: o de X tem o prazo mais curto.
await pedir(z.slug, 'BR', '11900077704', 'excluir')
const lista = await chamar(db, coord, 'select multiplica.titular_listar($1) r')
const ini = await chamar(db, coord, 'select multiplica.inicio($1) r')
const num = Number(ini.numeros.find((n) => n.chave === 'pedidos_abertos')?.valor)
const direto = (await q(`select count(*)::int n from multiplica.pedido_titular where campanha_id = $1 and atendido_em is null`, [camp.ana]))[0].n
p.ok('titular: números', num === 2 && lista.total === 2 && direto === 2, `pedidos_abertos ${num}, lista ${lista.total}, SQL direto ${direto}`)
p.ok('titular: números', lista.linhas[0].pedido === pedidoX && lista.linhas[0].nome === 'Joana Teixeira Lima' && lista.linhas[0].prazo_em <= lista.linhas[1].prazo_em,
  'lista do prazo mais curto ao mais longo, com o nome para quem vê dados')
p.ok('titular: números', ini.acoes[0]?.chave === 'pedidos_abertos' && ini.acoes[0]?.pedido === pedidoX && /Prazo até \d\d\/\d\d às \d\d:\d\d/.test(ini.acoes[0]?.texto),
  `"O que fazer agora" traz primeiro o pedido de prazo mais curto (${ini.acoes[0]?.texto})`)
const tes = await acessoDe(db, 'tesouraria.c1@example.com')
p.ok('titular: números', Number((await chamar(db, tes, 'select multiplica.inicio($1) r')).numeros.find((n) => n.chave === 'pedidos_abertos')?.valor) === 2,
  'outro Acesso total vê o mesmo número')

// ---------- atender: anonimização campo a campo ----------
const slugsAntes = (await q(`select slug from multiplica.link where dono_pessoa = $1 order by slug`, [xId])).map((r) => r.slug)
const at = await chamar(db, coord, 'select multiplica.titular_atender($1, $2) r', [pedidoX])
const x = (await q(`select * from multiplica.pessoa where id = $1`, [xId]))[0]
const campos = {
  nome: x.nome === 'Pessoa removida', nome_busca: x.nome_busca === 'pessoa removida', celular: x.celular_e164 === null,
  email: x.email === null, cpf_cifrado: x.cpf_cifrado === null, cpf_hash: x.cpf_hash === null, nascimento: x.nascimento === null,
  endereco: [x.cep, x.logradouro, x.numero, x.complemento, x.bairro].every((v) => v === null) && x.sem_numero === false,
  titulo_zona_secao: [x.titulo_eleitor, x.zona, x.secao].every((v) => v === null), removido_em: x.removido_em !== null,
}
for (const [k, v] of Object.entries(campos)) p.ok('titular: anonimização', v, `campo ${k} anonimizado`)
p.ok('titular: anonimização', (await q(`select count(*)::int n from multiplica.pessoa_rede where pessoa_id = $1`, [xId]))[0].n === 0, 'redes apagadas')
const links = await q(`select slug, ativo from multiplica.link where dono_pessoa = $1`, [xId])
p.ok('titular: anonimização', links.length === 2 && links.every((l) => !l.ativo && /^removida-[0-9a-f]{16}$/.test(l.slug)) && !slugsAntes.some((s) => links.some((l) => l.slug === s)),
  `links desativados e slug sem o nome (${links.map((l) => l.slug).join(', ')})`)
p.ok('titular: anonimização', (await q(`select count(*)::int n from multiplica.consentimento where pessoa_id = $1 and revogado_em is null`, [xId]))[0].n === 0, 'autorizações vigentes revogadas')
p.ok('titular: anonimização', (await anon(`select multiplica.convite_abrir($1) r`, [joana.slug])).erro === 'slug_nao_existe', 'o link antigo não abre mais')
const pedAt = (await pedidos(`id = '${pedidoX}'`))[0]
p.ok('titular: anonimização', at.pedido === pedidoX && pedAt.atendido_em !== null && pedAt.atendido_por === coord.id, 'pedido registra quando e quem atendeu')
p.ok('titular: anonimização', (await erroDe(chamar(db, coord, 'select multiplica.titular_atender($1, $2) r', [pedidoX]))) === 'pedido_ja_atendido', 'pedido atendido não é atendido de novo')

// ---------- pessoa removida fora das listas; sub-rede intacta ----------
const busca = await chamar(db, coord, `select multiplica.pessoas_listar($1, '{"texto": "removida"}'::jsonb) r`)
const planilha = await chamar(db, coord, `select multiplica.planilha($1, 'pessoas') r`)
const ficha = await erroDe(chamar(db, coord, 'select multiplica.pessoa_abrir($1, $2) r', [xId]))
p.ok('titular: fora das listas', busca.total === 0 && !planilha.linhas.some((l) => l.id === xId) && ficha === 'fora_do_escopo',
  `fora da busca (${busca.total}), da planilha e da ficha (${ficha})`)
const ini2 = await chamar(db, coord, 'select multiplica.inicio($1) r')
const rede1 = Number(ini2.numeros.find((n) => n.chave === 'rede_total').valor)
p.ok('titular: fora das listas', rede1 === rede0 - 1 && Number(ini2.numeros.find((n) => n.chave === 'pedidos_abertos').valor) === 1,
  `rede_total caiu 1 (${rede0} para ${rede1}) e pedidos_abertos caiu para 1`)
const caminhoDepois = (await q(`select id, caminho::text c, nivel, indicado_por from multiplica.pessoa where id = any($1::uuid[]) order by nivel`, [[yId, zId]]))
const lista2 = await chamar(db, coord, `select multiplica.pessoas_listar($1, '{"texto": "Zeca Prado Alves"}'::jsonb) r`)
const fichaZ = await chamar(db, coord, 'select multiplica.pessoa_abrir($1, $2) r', [zId])
p.ok('titular: sub-rede', JSON.stringify(caminhoAntes) === JSON.stringify(caminhoDepois) && caminhoDepois[0].indicado_por === xId,
  'caminho, nível e indicador de quem veio abaixo não mudam')
p.ok('titular: sub-rede', lista2.total === 1 && fichaZ.trilha.some((t) => t.id === yId) && fichaZ.trilha.some((t) => t.id === xId && t.nome === 'Pessoa removida'),
  'quem veio abaixo segue na lista; a trilha mostra o nó como "Pessoa removida"')
const redeY = await chamar(db, coord, 'select multiplica.rede_abrir($1, $2) r', [yId])
p.ok('titular: sub-rede', Number(redeY.numeros.rede) === 1, `a sub-rede de Y continua contada (${redeY.numeros.rede})`)
p.ok('titular: sub-rede', (await pedir(joana.slug, 'BR', '11900077701', 'excluir')).ok === true
  && (await pedidos(`pessoa_id = '${xId}' and atendido_em is null`)).length === 0, 'depois de anonimizada, o slug e o celular antigos não abrem pedido')

// ---------- registro: só inclusão e auditoria ----------
p.ok('titular: registro', (await erroDe(db.query(`delete from multiplica.pedido_titular where id = $1`, [pedidoX]))) === 'pedido_so_inclusao', 'pedido não é apagado')
p.ok('titular: registro', (await erroDe(db.query(`update multiplica.pedido_titular set tipo = 'parar_mensagens' where id = $1`, [pedidoX]))) === 'pedido_so_inclusao', 'pedido não muda de tipo')
p.ok('titular: registro', (await erroDe(db.query(`update multiplica.pessoa set celular_e164 = null where id = $1`, [yId]))) !== null, 'pessoa ativa não fica sem celular')
const aud = (await q(`select acao, count(*)::int n from multiplica.auditoria where acao like 'titular%' group by acao order by acao`)).map((r) => `${r.acao} ${r.n}`)
p.ok('titular: registro', ['titular_atender', 'titular_listar', 'titular_pedir ', 'titular_pedir_sem_par'].every((a) => aud.some((x) => x.startsWith(a))),
  `auditoria de pedir, pedir sem par, listar e atender (${aud.join('; ')})`)

process.exit(p.imprimir('Prova 9: celular repetido e pedido do titular') ? 1 : 0)
