// Prova 64 (onda B17): migração 83. Mudar o final do link da candidatura, da Frente e do Partido. O final antigo abre o
// mesmo convite, os cadastros e as visitas ficam, ninguém mais usa um final que já foi de outro, a mudança entra na
// auditoria e quem não administra é recusado.
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe, novoAcesso } from './base.mjs'

const p = placar()
const db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0])[0]
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const coord2 = await acessoDe(db, 'coordenacao.c2@example.com'), frente = await acessoDe(db, 'frente-admin@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id]), org = await um('select organizacao_id from multiplica.membro where id = $1', [frente.id])
const mudar = (a, final) => chamar(db, a, 'select multiplica.link_final_mudar($1, $2) r', [final])
let ip = 0
const anon = (sql, args) => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r, `198.18.7.${++ip}`)
const abrir = (s) => anon('select multiplica.convite_abrir($1) r', [s])
const v1 = await um('select slug from multiplica.campanha where id = $1', [c1]), o1 = await um('select slug from multiplica.organizacao where id = $1', [org])
const conta = async (s) => (await q(`select (select count(*)::int from multiplica.pessoa where link_slug = $1) pessoas, (select count(*)::int from multiplica.consentimento where link_slug = $1) termos,
  (select coalesce(sum(visitas), 0)::int from multiplica.link_dia where slug = $1) visitas`, [s]).catch((e) => [{ erro: e.message }]))[0]
const fora = async () => um(`select md5(string_agg(x::text, '|' order by x.slug)) from multiplica.link x where slug not in ($1, $2, $3, $4)`, [v1, o1, 'final-novo', 'final-novo-2'])

/* ---------- a candidatura muda ---------- */
const mun = await um(`select cod_ibge from multiplica.municipio where uf = 'SP' order by 1 limit 1`)
const cadastrar = (s, cel) => anon('select multiplica.convite_cadastrar($1, $2) r', [s, { nome: 'Pessoa de Prova Nova', pais: 'BR', celular: cel, municipio: mun, tem_16_anos: true, consentimentos: { cadastro: true } }])
const dentro = await cadastrar(v1, '11955550101')
const antes = await abrir(v1), c0 = await conta(v1), resto = await fora()
const tamanho = async () => JSON.stringify([(await chamar(db, coord, 'select multiplica.link_listar($1) r')).length, (await chamar(db, coord, 'select multiplica.planilhas_contar($1) r')).links])
const lista0 = await tamanho()
let r = await mudar(coord, '  Final-Novo ')
p.ok('candidatura', r.slug === 'final-novo' && r.antes === v1 && await um('select slug from multiplica.campanha where id = $1', [c1]) === 'final-novo', `de ${v1} para ${r.slug}`)
const novo = await abrir('final-novo'), velho = await abrir(v1)
const semSlug = (x) => JSON.stringify({ ...x, slug: 0 })
p.ok('os 2 finais abrem', novo.ok && velho.ok && velho.slug === 'final-novo' && semSlug(novo) === semSlug(velho) && semSlug(velho) === semSlug(antes), 'o mesmo convite, igual ao de antes')
const c = await conta('final-novo')
p.ok('nada se perde', dentro.ok && c.pessoas === 1 && c.pessoas === c0.pessoas && c.termos === c0.termos && c.visitas === c0.visitas + 2, `cadastros ${c.pessoas} de ${c0.pessoas}, termos ${c.termos}, visitas ${c0.visitas} e mais 2`)
p.ok('nada se perde', (await fora()) === resto, 'nenhum outro link mudou')
p.ok('fora das listas', (await tamanho()) === lista0 && !JSON.stringify(await chamar(db, coord, 'select multiplica.link_listar($1) r')).includes(`"${v1}"`), 'o final antigo não entra em lista nem em contagem')
const aud = (await q(`select * from multiplica.auditoria where acao = 'link_final_mudar'`))
p.ok('auditoria', aud.length === 1 && aud[0].campanha_id === c1 && aud[0].membro === coord.id && aud[0].detalhe.antes === v1 && aud[0].detalhe.depois === 'final-novo', JSON.stringify(aud[0]?.detalhe))
p.ok('auditoria', JSON.stringify(await chamar(db, coord, 'select multiplica.historico_listar($1) r')).includes('link_final_mudar'), 'aparece no Histórico')
r = await mudar(coord, 'final-novo')
p.ok('o mesmo final', r.slug === 'final-novo' && !r.antes && (await q(`select 1 from multiplica.auditoria where acao = 'link_final_mudar'`)).length === 1, 'não grava nem entra na auditoria')
await mudar(coord, 'final-novo-2')
p.ok('2 mudanças', (await abrir(v1)).slug === 'final-novo-2' && (await abrir('final-novo')).slug === 'final-novo-2', 'os 2 finais antigos levam ao atual')

/* ---------- cadastro pelo final antigo ---------- */
const cad = await cadastrar(v1, '11955550102')
p.ok('cadastro', cad.ok === true && (await conta('final-novo-2')).pessoas === 2 && (await conta(v1)).pessoas === 0, 'quem usa o link antigo entra na mesma candidatura, contado no final atual')

/* ---------- ninguém toma um final que é ou já foi de outro ---------- */
const recusa = async (a, final) => (await erroDe(mudar(a, final))) || 'passou'
const pessoal = await um(`select slug from multiplica.link where tipo = 'pessoal' limit 1`)
const v2 = await um('select c.slug from multiplica.campanha c join multiplica.membro m on m.campanha_id = c.id where m.id = $1', [coord2.id])
for (const [f, que] of [['final-novo-2', 'o atual de outra candidatura'], [v1, 'o antigo de outra candidatura'], [o1, 'o da Frente'], [pessoal, 'o convite de uma pessoa']]) p.ok('final já usado', await recusa(coord2, f) === 'slug_ja_usado', que)
p.ok('final já usado', await recusa(frente, v1) === 'slug_ja_usado', 'a Frente também não usa')
const livre = await como(db, 'anon', coord2.usuario, async (tx) => (await tx.query('select multiplica.slug_livre($1) r', [v1])).rows[0].r)
p.ok('final já usado', livre.livre === false && livre.motivo === 'slug_em_uso' && livre.sugestao !== v1, 'a conferência ao digitar diz o mesmo')
p.ok('final já usado', !!(await erroDe(chamar(db, frente, `select multiplica.organizacao_candidatura_criar($1, $2, 'Bia Prova', 'bia.final@example.com') r`, [{ nome: 'Pessoa de Prova', nome_urna: 'Prova', cargo: 'governador', ufs: ['SP'], slug: v1 }]))), 'candidatura nova também não')
p.ok('final já usado', await recusa(coord2, 'ab') === 'slug_invalido' && await recusa(coord2, 'entrar') === 'slug_reservado', 'curto e reservado')
p.ok('final já usado', await um('select slug from multiplica.campanha where slug = $1', [v2]) === v2, 'a recusa não muda nada')
await mudar(coord, v1)
p.ok('voltar ao próprio', (await abrir('final-novo')).slug === v1 && (await abrir('final-novo-2')).slug === v1 && await um(`select count(*)::int from multiplica.link where tipo = 'antigo'`) === 2, 'quem já teve o final volta a ele')

/* ---------- Frente ou Partido ---------- */
const co = semSlug(await abrir(o1))
await mudar(frente, 'frente-final-novo')
p.ok('organização', semSlug(await abrir(o1)) === co && semSlug(await abrir('frente-final-novo')) === co, 'os 2 finais abrem o mesmo convite')
p.ok('organização', await um('select slug from multiplica.organizacao where id = $1', [org]) === 'frente-final-novo' && await um(`select atual from multiplica.link where slug = $1`, [o1]) === 'frente-final-novo', `de ${o1} para frente-final-novo`)
const solta = (await q(`select m.id, m.usuario from multiplica.membro m join multiplica.perfil f on f.id = m.perfil_id and f.tipo = 'acesso_total' where m.campanha_id is not null and m.ativo
  and not exists (select 1 from multiplica.organizacao_campanha x where x.campanha_id = m.campanha_id and x.organizacao_id = $1) limit 1`, [org]))[0]
if (solta) { await chamar(db, solta, 'select multiplica.organizacao_campanha_incluir($1, $2) r', [o1]); p.ok('organização', await um('select count(*)::int from multiplica.organizacao_campanha x join multiplica.membro m on m.campanha_id = x.campanha_id where m.id = $1 and x.organizacao_id = $2', [solta.id, org]) === 1, 'a candidatura entra na Frente pelo final antigo') } else p.ok('organização', false, 'falta candidatura fora da Frente no exemplo')

/* ---------- quem pode ---------- */
const perfis = [['Liderança', lider], ['vê Ajustes sem editar', await novoAcesso(db, { campanha: c1 }, { destinos: ['ajustes'], ver: true })], ['edita sem Ajustes', await novoAcesso(db, { campanha: c1 }, { destinos: ['pessoas', 'convites'], ver: true, editar: true })],
  ['só a própria rede', await novoAcesso(db, { campanha: c1 }, { destinos: ['ajustes'], editar: true, so_rede: true }, { pessoa: await um('select pessoa_id from multiplica.membro where id = $1', [lider.id]) })],
  ['organização sem Convites', await novoAcesso(db, { organizacao: org }, { destinos: ['candidaturas', 'marca'], editar: true })], ['organização sem editar', await novoAcesso(db, { organizacao: org }, { destinos: ['convites'] })]]
for (const [nome, a] of perfis) p.ok('permissão', await recusa(a, 'final-sem-permissao') === 'sem_permissao', `${nome} é recusado`)
p.ok('permissão', await recusa({ id: coord.id, usuario: coord2.usuario }, 'final-sem-permissao') === 'sem_permissao', 'quem usa o acesso de outra pessoa é recusado')
p.ok('permissão', !!(await erroDe(como(db, 'anon', null, (tx) => tx.query('select multiplica.link_final_mudar($1, $2)', [coord.id, 'final-sem-permissao'])))), 'sem sessão é recusado')
const comAjustes = await novoAcesso(db, { campanha: c1 }, { destinos: ['ajustes'], editar: true })
p.ok('permissão', (await mudar(comAjustes, 'final-do-perfil')).slug === 'final-do-perfil', 'perfil com Ajustes e gravação muda')
p.ok('permissão', await um(`select count(*)::int from multiplica.link where slug = 'final-sem-permissao'`) === 0, 'nenhuma recusa gravou')
const pelaFrente = await um(`select campanha_id from multiplica.organizacao_campanha where organizacao_id = $1 and situacao = 'ativa' and campanha_id = $2`, [org, c1]).catch(() => null)
if (pelaFrente) p.ok('permissão', (await mudar({ id: c1, usuario: frente.usuario }, 'final-pela-frente')).slug === 'final-pela-frente', 'a Frente com Acesso total muda o da candidatura ligada, como nos outros Ajustes')
for (const s of [`insert into multiplica.link (slug, tipo) values ('solto-antigo', 'antigo')`, `insert into multiplica.link (slug, tipo, atual, campanha_id) values ('solto-antigo', 'antigo', 'final-do-perfil', '${c1}')`, `insert into multiplica.link (slug, tipo, atual, organizacao_id) values ('solto-antigo', 'candidatura', 'final-do-perfil', '${org}')`])
  p.ok('regra da tabela', !!(await erroDe(db.query(s))), s.slice(31, 110))
process.exit(p.imprimir('Prova 64: mudar o final do link') ? 1 : 0)
