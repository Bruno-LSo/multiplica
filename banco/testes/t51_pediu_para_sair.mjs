// Prova 51 (onda B9): "Pediu para sair" retira a autorização de mensagens na mesma gravação, em todos os pontos de contato.
// A volta é ato da pessoa: o convite, com o mesmo celular e o mesmo primeiro nome. A equipe não tem caminho para devolver.
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe } from './base.mjs'

const p = placar(), db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id])
const contato = (a, ids, tipo, resultado) => fn(a, `pessoa_acao($1, $2, 'registrar_contato', $3)`, [ids, { tipo, resultado }])
const autorizam = async () => new Set((await q('select x from multiplica.autorizam_mensagens() x')).map((x) => x.x))
const doFiltro = async (consentimento, chave) => (await fn(coord, 'pessoas_listar($1, $2)', [{ consentimento, ...(chave ? { chave } : {}) }])).total

// 3 pessoas da rede da Liderança: 2 autorizaram e 1 não. Nenhuma com contato, para entrarem nas ações do Hoje
const dentro = await q(`select p.id, a.x is not null as sim from multiplica.pessoa p left join multiplica.autorizam_mensagens() a (x) on a.x = p.id
  where p.campanha_id = $1 and p.removido_em is null and p.papel <> 'candidato' and p.celular_e164 like '+55%'
    and p.caminho operator(extensions.<@) (select x.caminho from multiplica.pessoa x join multiplica.membro m on m.pessoa_id = x.id where m.id = $2)
    and p.id <> (select pessoa_id from multiplica.membro where id = $2) and not exists (select 1 from multiplica.contato_feito k where k.pessoa_id = p.id) order by p.seq`, [c1, lider.id])
const [A, B] = dentro.filter((x) => x.sim).map((x) => x.id), N = dentro.find((x) => !x.sim)?.id
  ?? await um(`select id from multiplica.pessoa p where campanha_id = $1 and removido_em is null and papel <> 'candidato' and id not in (select x from multiplica.autorizam_mensagens() x) limit 1`, [c1])
const antes = { sim: await doFiltro('mensagens'), nao: await doFiltro('sem_mensagens'), hoje: (await fn(coord, 'inicio($1)')).numeros.find((x) => x.chave === 'sem_contato').autorizaram }

await contato(coord, [B], 'ligacao', 'respondeu')
p.ok('o contato comum não mexe', (await autorizam()).has(B), 'ligação com resposta: a autorização continua')
const r = await contato(coord, [A, B, N], 'ligacao', 'pediu_para_sair')
const depois = await autorizam()
p.ok('retira na gravação', r.afetadas === 3 && r.mensagens_retiradas === 2 && ![A, B, N].some((x) => depois.has(x)), `3 contatos gravados, 2 autorizações retiradas: ${JSON.stringify(r)}`)
p.ok('retira na gravação', (await um(`select count(*)::int from multiplica.consentimento k join multiplica.contato_feito c on c.pessoa_id = k.pessoa_id and c.quando = k.revogado_em and c.resultado = 'pediu_para_sair' where k.tipo = 'mensagens' and k.pessoa_id = any ($1)`, [[A, B]])) === 2, 'a hora do contato e a da retirada são a mesma: 1 gravação só')
p.ok('retira na gravação', (await um(`select count(*)::int from multiplica.consentimento where tipo = 'cadastro' and revogado_em is null and pessoa_id = any ($1)`, [[A, B]])) === 2, 'a autorização do cadastro não muda')
const trilha = (await q(`select detalhe d from multiplica.auditoria where acao = 'pessoa_registrar_contato' order by id desc limit 1`))[0].d
p.ok('auditoria', trilha.mensagens_retiradas === 2 && trilha.valor.resultado === 'pediu_para_sair' && trilha.pessoas.length === 3, JSON.stringify(trilha).slice(0, 160))

// os pontos de contato da onda B5: quem não autoriza sai de todos
const linha = (await fn(coord, 'pessoas_listar($1, $2)', [{ texto: await um('select nome from multiplica.pessoa where id = $1', [A]) }])).linhas.find((x) => x.id === A)
p.ok('pontos de contato', linha.mensagens === false, 'Rede, Lista: mensagens falso')
const ficha = await fn(coord, 'pessoa_abrir($1, $2)', [A])
p.ok('pontos de contato', ficha.mensagens === false && ficha.consentimentos.some((k) => k.tipo === 'mensagens' && k.revogado_em), 'Ficha: mensagens falso, com a data da retirada')
p.ok('pontos de contato', (await fn(coord, 'rede_abrir($1, $2)', [A])).pessoa.mensagens === false, 'Rede, Árvore: mensagens falso')
p.ok('pontos de contato', (await fn(coord, `planilha($1, 'pessoas')`)).linhas.find((x) => x.id === A).mensagens === false, 'Planilha de pessoas: mensagens falso')
p.ok('pontos de contato', (await fn(coord, `pessoa_acao($1, $2, 'baixar_planilha')`, [[A]])).linhas[0].mensagens === false, 'Planilha das escolhidas: mensagens falso')
const agora = { sim: await doFiltro('mensagens'), nao: await doFiltro('sem_mensagens') }
p.ok('pontos de contato', agora.sim === antes.sim - 2 && agora.nao === antes.nao + 2, `filtro da Rede: ${antes.sim} para ${agora.sim} que autorizam, ${antes.nao} para ${agora.nao} que não`)
const hoje = await fn(coord, 'inicio($1)')
p.ok('pontos de contato', hoje.numeros.find((x) => x.chave === 'sem_contato').autorizaram === await doFiltro('mensagens', 'sem_contato') && antes.hoje - hoje.numeros.find((x) => x.chave === 'sem_contato').autorizaram === 2, 'Hoje: as 2 pessoas saem de "Chame", e o cartão e a lista dão o mesmo total')
p.ok('pontos de contato', await erroDe(contato(coord, [A], 'mensagem', 'respondeu')) === 'mensagem_sem_autorizacao', 'registrar mensagem a quem pediu para sair: o banco recusa')
await contato(coord, [A], 'ligacao', 'pediu_para_sair')
p.ok('pontos de contato', (await um(`select count(*)::int from multiplica.consentimento where pessoa_id = $1 and tipo = 'mensagens'`, [A])) === 1, 'pedir de novo não cria nem muda linha')

// a Liderança, que registra contato sem editar, também retira
const C = dentro.filter((x) => x.sim).map((x) => x.id)[2]
if (C) { await contato(lider, [C], 'visita', 'pediu_para_sair'); p.ok('retira na gravação', !(await autorizam()).has(C), 'pela Liderança, na própria rede') }

// nenhuma ação da equipe devolve
for (const [acao, v] of [['registrar_contato', { tipo: 'ligacao', resultado: 'confirmou_apoio' }], ['marcar_confirmado', {}], ['marcar_pendente', {}], ['mudar_papel', { papel: 'lideranca' }], ['nome_exibicao', { nome_exibicao: 'Apelido' }]]) await fn(coord, `pessoa_acao($1, $2, '${acao}', $3)`, [[A], v])
p.ok('só a pessoa devolve', !(await autorizam()).has(A), '5 ações da equipe depois do pedido: continua sem autorizar')
const comDevolucao = (await q(`select p.proname n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'multiplica' and (p.prosrc ~* 'revogado_em = null' or p.prosrc ~* 'insert into consentimento')`)).map((x) => x.n)
p.ok('só a pessoa devolve', comDevolucao.join() === 'convite_cadastrar', `funções que gravam autorização: ${comDevolucao}`)
const eu = (await q('select nome, substr(celular_e164, 4) cel from multiplica.pessoa where id = $1', [A]))[0]
const slug = await um(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and ativo and (validade is null or validade > now()) limit 1`, [c1])
let ip = 0
const convite = (d) => como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.convite_cadastrar($1, $2) r', [slug, { pais: 'BR', municipio: '3550308', celular: eu.cel, ...d }])).rows[0].r, `198.18.51.${++ip}`)
await convite({ nome: eu.nome, tem_16_anos: true, consentimentos: { cadastro: true } })
p.ok('só a pessoa devolve', !(await autorizam()).has(A), 'convite sem marcar mensagens: continua sem autorizar')
await convite({ nome: 'Outra Pessoa', tem_16_anos: true, consentimentos: { cadastro: true, mensagens: true } })
p.ok('só a pessoa devolve', !(await autorizam()).has(A), 'convite com outro nome no mesmo celular: continua sem autorizar')
const voltou = await convite({ nome: eu.nome, tem_16_anos: true, consentimentos: { cadastro: true, mensagens: true } })
p.ok('só a pessoa devolve', voltou.erro === 'celular_ja_na_rede' && (await autorizam()).has(A), 'convite com o mesmo nome e a caixa marcada: volta a autorizar, com o cadastro de antes')
const ks = await q(`select revogado_em is not null fora, termo_versao v, link_slug from multiplica.consentimento where pessoa_id = $1 and tipo = 'mensagens' order by aceito_em, id`, [A])
p.ok('só a pessoa devolve', ks.length === 2 && ks[0].fora && !ks[1].fora && ks[1].link_slug === slug && (await um(`select count(*)::int from multiplica.auditoria where acao = 'titular_autorizar_mensagens' and alvo_id = $1`, [A])) === 1, 'a retirada fica no histórico do consentimento, e a volta é linha nova, na auditoria')
process.exit(p.imprimir('Prova 51: "Pediu para sair" retira a autorização') ? 1 : 0)
