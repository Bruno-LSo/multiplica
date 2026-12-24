// Prova 31 (onda B2): o link de equipe cria um pedido, e o acesso só nasce na aprovação (item 6).
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe, novoAcesso } from './base.mjs'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id])

// ---------- 1. link de equipe: pedido, e não acesso ----------
const perfis = Object.fromEntries((await q(`select nome, id from multiplica.perfil where campanha_id = $1`, [c1])).map((r) => [r.nome, r.id]))
const simples = await fn(coord, 'perfil_criar($1, $2)', [{ nome: 'Lista e convites', destinos: ['pessoas', 'convites'], ver_dados_pessoais: true, editar: true }])
const idSimples = simples.id || simples
await fn(coord, `link_criar($1, 'equipe-da-prova', 'equipe', 'Equipe da prova', null, $2)`, [idSimples])
await fn(coord, `link_criar($1, 'equipe-total', 'equipe', 'Equipe total', null, $2)`, [perfis['Acesso total']])
let i = 0
const anon = (sql, args) => como(db, 'anon', null, async (tx) => (await tx.query(`select multiplica.${sql} r`, args)).rows[0].r, `198.18.9.${++i}`)
const convidar = (slug, x) => anon('convite_cadastrar($1, $2)', [slug, { pais: 'BR', municipio: '3550308', consentimentos: { cadastro: true }, ...x }])
await q(`update multiplica.campanha set campos_cadastro = '{}' where id = $1`, [c1])
const ab = await anon(`convite_abrir('equipe-da-prova')`)
p.ok('link de equipe', ab.ok && ab.campos.includes('email') && ab.espera_aprovacao === true, 'o convite pede o e-mail e avisa que espera aprovação')
const comum = await um(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and ativo and (validade is null or validade > now()) limit 1`, [c1])
p.ok('link de equipe', (await anon('convite_abrir($1)', [comum])).espera_aprovacao === false && !(await anon('convite_abrir($1)', [comum])).campos.includes('email'), 'o convite comum não muda')
const conta0 = await um('select count(*)::int from multiplica.conta'); const membro0 = await um('select count(*)::int from multiplica.membro')
const ped1 = await convidar('equipe-da-prova', { nome: 'Rita Equipe Silva', celular: '11900006001', email: 'rita.equipe@example.com' })
p.ok('link de equipe', ped1.ok && ped1.espera_aprovacao === true && (await um('select count(*)::int from multiplica.conta')) === conta0 && (await um('select count(*)::int from multiplica.membro')) === membro0, 'o envio cria a pessoa e o pedido, sem conta e sem acesso')
const tentou = await anon(`entrar('rita.equipe@example.com', 'qualquer senha 1')`)
p.ok('link de equipe', tentou.erro === 'entrada_recusada', 'quem tem só o endereço do link não entra')
const lista = async (a = coord) => (await fn(a, 'equipe_pedido_listar($1)')).linhas
const l1 = await lista()
p.ok('link de equipe', l1.length === 1 && l1[0].nome === 'Rita Equipe Silva' && l1[0].email === 'rita.equipe@example.com' && l1[0].perfil === 'Lista e convites' && l1[0].pode_decidir === true && l1[0].ja_estava === false, 'a coordenação vê o pedido')
const ped1b = await convidar('equipe-da-prova', { nome: 'Rita Equipe Silva', celular: '11900006001', email: 'invasor@example.com' })
const l1b = await lista()
p.ok('link de equipe', ped1b.erro === 'celular_ja_na_rede' && l1b.length === 1 && l1b[0].email === 'rita.equipe@example.com', 'outro envio com o mesmo celular não troca o e-mail do pedido aberto')
p.ok('link de equipe', (await convidar('equipe-da-prova', { nome: 'Mail Ruim', celular: '11900006002', email: 'nao-e-email' })).ok === false, 'e-mail fora do formato é recusado')
const semMail = await convidar('equipe-da-prova', { nome: 'Sem Mail Nenhum', celular: '11900006003' })
p.ok('link de equipe', semMail.ok, 'a web de hoje, que pode não mandar o e-mail, continua cadastrando')
const daRede = await convidar(comum, { nome: 'Caio Rede Silva', celular: '11900006004' })
const caio = await convidar('equipe-total', { nome: 'Caio Rede Silva', celular: '11900006004', email: 'caio@example.com' })
p.ok('link de equipe', daRede.ok && caio.erro === 'celular_ja_na_rede' && caio.espera_aprovacao === true && (await lista()).some((x) => x.nome === 'Caio Rede Silva' && x.ja_estava === true), 'quem já está na rede também pede, e a equipe vê que ela já estava')

// ---------- 2. quem decide ----------
const chefe = await novoAcesso(db, { campanha: c1 }, { destinos: ['equipe', 'pessoas', 'convites'], ver: true, editar: true })
const soLe = await novoAcesso(db, { campanha: c1 }, { destinos: ['equipe', 'pessoas', 'convites'], ver: false, editar: false })
const semEquipe = await novoAcesso(db, { campanha: c1 }, { destinos: ['pessoas', 'convites'], ver: true, editar: true })
const fraco = await novoAcesso(db, { campanha: c1 }, { destinos: ['equipe'], ver: true, editar: true })
const outra = await acessoDe(db, 'coordenacao.c2@example.com')
const idDe = async (nome) => (await lista()).find((x) => x.nome === nome)?.pedido
const rita = await idDe('Rita Equipe Silva'), cai = await idDe('Caio Rede Silva'), sem = await idDe('Sem Mail Nenhum')
const aprova = (a, id, d = {}) => fn(a, 'equipe_pedido_aprovar($1, $2, $3)', [id, d])
const vistoSoLe = await lista(soLe)
p.ok('quem decide', vistoSoLe.length === 3 && vistoSoLe.every((x) => !x.nome && !x.email && !x.celular && x.pode_decidir === false), 'sem dado pessoal e sem editar: vê os pedidos sem nome, celular nem e-mail')
for (const [a, id, cod, desc] of [[soLe, rita, 'sem_permissao', 'sem editar'], [semEquipe, rita, 'sem_permissao', 'sem o destino Equipe'], [outra, rita, 'pedido_nao_existe', 'de outra candidatura'],
  [chefe, cai, 'perfil_acima_do_seu', 'perfil Acesso total acima do próprio'], [fraco, rita, 'perfil_acima_do_seu', 'perfil com destino que ele não tem']]) {
  const e = await erroDe(aprova(a, id))
  p.ok('quem decide', e === cod, `aprovar ${desc}: ${e}`)
}
p.ok('quem decide', (await erroDe(aprova(chefe, rita, { perfil: perfis['Acesso total'] }))) === 'perfil_acima_do_seu', 'trocar o perfil na aprovação também não passa do próprio')
p.ok('quem decide', (await erroDe(aprova(chefe, rita, { admin: true }))) === 'dados_invalidos', 'campo desconhecido na aprovação: dados_invalidos')
p.ok('quem decide', (await erroDe(fn(semEquipe, 'equipe_pedido_listar($1)'))) === 'sem_permissao' && (await erroDe(fn(semEquipe, 'equipe_pedido_recusar($1, $2)', [rita]))) === 'sem_permissao', 'sem o destino Equipe: não lista nem recusa')
p.ok('quem decide', (await erroDe(aprova(chefe, sem))) === 'email_obrigatorio', 'pedido sem e-mail: a aprovação pede o e-mail')
p.ok('quem decide', (await lista(chefe)).find((x) => x.pedido === cai).pode_decidir === false, 'a lista já diz que o perfil não cabe')
p.ok('quem decide', (await um('select count(*)::int from multiplica.membro where pessoa_id is not null and pessoa_id in (select pessoa_id from multiplica.pedido_acesso)')) === 0, 'nenhuma recusa deixou acesso')

// ---------- 3. aprovar, entrar, recusar ----------
const ok1 = await aprova(chefe, rita)
p.ok('aprovar', ok1.situacao === 'aprovado' && ok1.conta_nova && ok1.senha_inicial.length >= 10, 'a aprovação cria a conta e mostra a senha inicial')
p.ok('aprovar', (await erroDe(aprova(chefe, rita))) === 'pedido_ja_decidido', 'aprovar 2 vezes: pedido_ja_decidido, sem outra senha')
const guardado = JSON.stringify([await q('select * from multiplica.pedido_acesso'), await q(`select detalhe from multiplica.auditoria where alvo_tipo = 'pedido_acesso'`)])
p.ok('aprovar', !guardado.includes(ok1.senha_inicial), 'a senha não fica guardada')
const ent = await anon(`entrar('rita.equipe@example.com', $1)`, [ok1.senha_inicial])
p.ok('aprovar', ent.ok && ent.trocar_senha === true, 'a pessoa entra e tem de trocar a senha')
const mr = (await q('select perfil_id, pessoa_id, ativo from multiplica.membro where id = $1', [ok1.acesso]))[0]
p.ok('aprovar', mr.perfil_id === idSimples && mr.pessoa_id === l1[0].pessoa_id && mr.ativo, 'o acesso tem o perfil do link e fica ligado à pessoa da rede')
await convidar('equipe-da-prova', { nome: 'Rita Equipe Silva', celular: '11900006001', email: 'rita.equipe@example.com' })
p.ok('aprovar', !(await lista()).some((x) => x.nome === 'Rita Equipe Silva'), 'quem já tem acesso não abre outro pedido')
const ok2 = await aprova(chefe, sem, { email: 'sem.mail@example.com' })
p.ok('aprovar', ok2.conta_nova && (await um('select email from multiplica.conta where id = $1', [ok2.conta])) === 'sem.mail@example.com', 'o e-mail pode vir na aprovação')
const rec = await fn(coord, 'equipe_pedido_recusar($1, $2)', [cai])
p.ok('recusar', rec.situacao === 'recusado' && (await lista()).length === 0 && (await um('select email from multiplica.pedido_acesso where id = $1', [cai])) === null, 'o pedido recusado sai da lista e perde o e-mail')
p.ok('recusar', (await erroDe(fn(coord, 'equipe_pedido_recusar($1, $2)', [cai]))) === 'pedido_ja_decidido' && (await um(`select count(*)::int from multiplica.conta where email = 'caio@example.com'`)) === 0, 'recusar 2 vezes: pedido_ja_decidido; nenhuma conta nasceu')
await convidar('equipe-total', { nome: 'Caio Rede Silva', celular: '11900006004', email: 'caio@example.com' })
p.ok('recusar', (await lista()).length === 1, 'depois da recusa, a pessoa pode pedir de novo')
const trilha = (await q(`select acao, count(*)::int n from multiplica.auditoria where alvo_tipo = 'pedido_acesso' group by 1 order by 1`)).map((x) => `${x.acao} ${x.n}`).join(', ')
p.ok('registro', trilha === 'equipe_pedido_aprovar 2, equipe_pedido_recusar 1, equipe_pedir 4', `cada passo na trilha: ${trilha}`)
p.ok('registro', !/example\.com|Rita|Caio/.test(JSON.stringify(await q(`select detalhe from multiplica.auditoria where alvo_tipo = 'pedido_acesso'`))), 'a trilha guarda id, sem nome nem e-mail')
p.ok('registro', (await fn(coord, 'gestao_resumo($1)')).equipe.pedidos === 1, 'gestao_resumo diz quantos pedidos esperam')
// Exclusão do titular: o pedido aberto fecha e o e-mail sai.
const idCaio = await um(`select id from multiplica.pessoa where nome = 'Caio Rede Silva'`)
await anon(`titular_pedir($1, 'BR', '11900006004', 'excluir')`, [daRede.slug])
await fn(coord, 'titular_atender($1, $2)', [await um(`select id from multiplica.pedido_titular where pessoa_id = $1 and atendido_em is null`, [idCaio])])
p.ok('registro', (await um(`select count(*)::int from multiplica.pedido_acesso where pessoa_id = $1 and (email is not null or situacao = 'aberto')`, [idCaio])) === 0, 'a exclusão do titular fecha o pedido e apaga o e-mail')

process.exit(p.imprimir('Prova 31: pedido de acesso pelo link de equipe') ? 1 : 0)
