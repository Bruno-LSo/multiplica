// Prova 63 (onda B17): migrações 81 e 82. Quem já tem conta e ganha outro acesso recebe 1 e-mail com o perfil, o lugar e o
// endereço de entrada, sem senha e sem código, dentro dos limites e com a discrição da exibição. "Esqueci a senha": 1 origem
// só não gasta os códigos de outra pessoa, e a resposta não revela se há conta. O total por dia com 2 sessões ao mesmo tempo
// é da prova concorrencia.mjs, no Postgres da pasta integracao: o PGlite tem 1 sessão só.
import { placar, como, acessoDe, chamar, erroDe } from './base.mjs'
import { bancada } from './correio.mjs'
import { writeFileSync } from 'node:fs'

const p = placar()
const { db, q, um, pedir, usar, conta, situacoes, envelhecer, zerar, coord, incluir, ligar, levar } = await bancada()
const correio = await ligar()
const NOVA = 'senha-nova-77', RESPOSTA = '{"ok":true}'
const codigoDe = () => correio.caixa.at(-1).text.match(/^\d{6}$/m)[0]
const desde = async (fn) => { const n = correio.caixa.length, r = await fn(); await levar(); return [r, correio.caixa.slice(n)] }

/* ---------- acesso novo de quem já tem conta ---------- */
const E = 'ja.tem.conta@example.com'
await conta(E)
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id])
const urna = await um('select nome_urna from multiplica.campanha where id = $1', [c1])
let [r, m] = await desde(() => incluir(E))
p.ok('candidatura', r.conta_nova === false && !r.senha_inicial && r.aviso_email === 'pedido' && m.length === 1 && m[0].to[0] === E, '1 e-mail, e a resposta diz que foi pedido')
p.ok('candidatura', m[0].subject === 'Você ganhou um acesso novo na MultipliqueAi' && m[0].from === 'MultipliqueAi <avisos@multipliqueai.com.br>' && m[0].text.includes(`Onde: candidatura de ${urna}.`) && m[0].text.includes('Perfil: Acesso total.') && m[0].text.includes('https://multipliqueai.com.br/entrar'), 'assunto, remetente, lugar, perfil e endereço de entrada')
p.ok('candidatura', !/\d{6}/.test(m[0].text) && !/código|senha inicial|senha:/i.test(m[0].text) && (await q('select 1 from multiplica.senha_codigo')).length === 0, 'sem senha e sem código')
p.ok('candidatura', await situacoes(E) === 'pedido,enviado' && await um(`select string_agg(distinct tipo, ',') from multiplica.email_envio`) === 'acesso_novo', 'no registro, com o tipo próprio')
if (process.argv[2]) { writeFileSync(`${process.argv[2]}/email-acesso-novo.txt`, `Assunto: ${m[0].subject}\n\n${m[0].text}`); writeFileSync(`${process.argv[2]}/email-acesso-novo.html`, m[0].html) }
;[r, m] = await desde(() => erroDe(incluir(E)))
p.ok('candidatura', r === 'ja_na_equipe' && m.length === 0, 'quem já está na equipe não recebe outro')
;[r, m] = await desde(() => incluir('conta.nova.b17@example.com'))
p.ok('candidatura', r.conta_nova === true && m.length === 1 && /foi criada/.test(m[0].subject), 'a conta nova recebe só o e-mail da conta')

/* ---------- plataforma, com cada exibição da organização ---------- */
const adm = await conta('administra.b17@example.com')
await q('update multiplica.conta set trocar_senha = false where id = $1', [adm]); await q('insert into multiplica.plataforma_admin (conta_id) values ($1)', [adm])
await levar()
p.ok('plataforma', await situacoes('administra.b17@example.com') === '', 'gravação fora de conta_garantir não avisa')
const naPlataforma = (sql, args) => como(db, 'anon', adm, async (tx) => (await tx.query(sql, args)).rows[0].r)
const orgs = await q(`select o.*, f.id pf from multiplica.organizacao o join multiplica.perfil f on f.organizacao_id = o.id and f.tipo = 'acesso_total' and f.fixo`)
const frente = orgs.find((o) => o.tipo === 'frente')
const nomes = orgs.flatMap((o) => [o.nome, o.marca_nome, o.responsavel_nome]).filter(Boolean)
let i = 0
const naOrg = async (alvo, pf) => { const e = `org.${++i}@example.com`; await conta(e); return desde(() => naPlataforma('select multiplica.plataforma_acesso_incluir($1, $2, $3, $4) r', [alvo, 'Bia Prova Exemplo', e, pf])) }
for (const [ex, nome] of [['nada', null], ['marca', 'Frente da Marca de Prova'], ['responsavel', 'Responsável de Prova']]) {
  await q(`update multiplica.organizacao set exibicao = $2, marca_nome = 'Frente da Marca de Prova', responsavel_nome = 'Responsável de Prova' where id = $1`, [frente.id, ex])
  ;[r, m] = await naOrg(frente.id, frente.pf)
  const t = m[0]?.text || ''
  p.ok('discrição', m.length === 1 && (nome ? t.includes(`Onde: ${nome}.`) : t.includes('O nome do lugar aparece depois que você entra.') && ![...nomes, 'Frente da Marca de Prova', 'Responsável de Prova'].some((n) => (t + m[0].html + m[0].subject).includes(n))), `exibição ${ex}: ${nome || 'sem nome nenhum'}`)
}
// a candidatura de uma organização com Nada não cita a organização
await q(`update multiplica.organizacao set exibicao = 'nada' where id = $1`, [frente.id])
const ligada = await um(`select campanha_id from multiplica.organizacao_campanha where organizacao_id = $1 and situacao = 'ativa' limit 1`, [frente.id])
;[r, m] = await naOrg(ligada, await um(`select id from multiplica.perfil where campanha_id = $1 and tipo = 'acesso_total' and fixo`, [ligada]))
p.ok('discrição', m.length === 1 && /Onde: candidatura de /.test(m[0].text) && ![...nomes, 'Frente da Marca de Prova'].some((n) => (m[0].text + m[0].html).includes(n)), 'a candidatura ligada não cita a organização')
const caixa = await um(`insert into multiplica.perfil (campanha_id, nome, tipo, destinos, financeiro) values ($1, 'Caixa Prova', 'personalizado', '{inicio,gastos}', true) returning id`, [c1])
await conta('caixa@example.com')
;[r, m] = await desde(() => chamar(db, coord, `select multiplica.equipe_incluir($1, 'Marina Teste', 'caixa@example.com', $2) r`, [caixa]))
p.ok('discrição', m.length === 1 && !/Caixa|Perfil:/.test(m[0].text), 'o perfil com a permissão financeira não é citado')
for (const [nome, sai] of [['Ana <b> & Cia', 'Ana &lt;b&gt; &amp; Cia'], ['Ganhe em golpe.example', null], ['veja https://golpe', null]]) {
  await q('update multiplica.campanha set nome_urna = $2 where id = $1', [c1, nome]).catch(() => null)
  const gravou = await um('select nome_urna from multiplica.campanha where id = $1', [c1]) === nome
  ;[r, m] = await desde(async () => { const e = `nome.${++i}@example.com`; await conta(e); return incluir(e) })
  p.ok('nome no e-mail', m.length === 1 && !m[0].html.includes('<b>') && (gravou ? (sai ? m[0].html.includes(sai) : !m[0].text.includes('golpe')) : !m[0].text.includes(nome)), `${nome}: ${gravou ? 'tratado' : 'o banco nem grava'}`)
}
await q('update multiplica.campanha set nome_urna = $2 where id = $1', [c1, urna])
await conta('outro.adm@example.com')
;[r, m] = await desde(() => naPlataforma('select multiplica.plataforma_admin_incluir($1, $2) r', ['Bia Prova Exemplo', 'outro.adm@example.com']))
p.ok('plataforma', r.aviso_email === 'pedido' && m.length === 1 && m[0].text.includes('Perfil: Administração da plataforma.') && !/lugar/.test(m[0].text), 'administrador novo com conta antiga')
await zerar()
const dono = 'dono.b17@example.com'; await conta(dono)
;[r, m] = await desde(() => naPlataforma('select multiplica.plataforma_organizacao_criar($1, $2, $3) r', [{ tipo: 'frente', nome: 'Frente Nova de Prova', slug: 'frente-nova-de-prova', exibicao: 'nada' }, 'Bia Prova Exemplo', dono]))
p.ok('plataforma', r.aviso_email === 'pedido' && m.length === 1 && !(m[0].text + m[0].html).includes('Frente Nova'), 'organização criada para quem já tem conta: 1 e-mail, sem o nome')
const fa = await acessoDe(db, 'frente-admin@example.com')
;[r, m] = await desde(() => chamar(db, fa, `select multiplica.organizacao_candidatura_criar($1, $2, 'Bia Prova Exemplo', $3) r`, [{ nome: 'Pessoa de Prova', nome_urna: 'Prova Nova', cargo: 'governador', ufs: ['SP'], slug: 'prova-nova-b17' }, dono]))
p.ok('organização', r.aviso_email === 'pedido' && m.length === 1 && m[0].text.includes('Onde: candidatura de Prova Nova.'), 'candidatura criada para quem já tem conta')

/* ---------- conta inativa e os limites de sempre ---------- */
const parada = 'parada@example.com'; await conta(parada); await q('update multiplica.conta set ativo = false where email = $1', [parada])
;[r, m] = await desde(() => incluir(parada).catch((e) => ({ erro: e.message })))
p.ok('limites', m.length === 0, 'conta inativa não recebe e-mail')
await q(`update multiplica.email_parametro set total_dia = (select count(*) from multiplica.email_envio where situacao = 'pedido' and quando > now() - interval '1 day')`)
await conta('sem.vaga@example.com')
;[r, m] = await desde(() => incluir('sem.vaga@example.com'))
p.ok('limites', r.acesso && r.aviso_email === 'recusado_limite' && m.length === 0, 'com o dia cheio, o acesso nasce igual e o e-mail não sai')
await q('update multiplica.email_parametro set total_dia = 80'); await zerar()

/* ---------- Esqueci a senha: 1 origem não gasta os códigos de outra pessoa ---------- */
const ALVO = 'alvo@example.com', MAU = '198.19.44.1', BOM = '198.19.44.2'
await conta(ALVO)
const textos = []
for (let k = 0; k < 5; k++) textos.push(JSON.stringify(await pedir(ALVO, MAU)))
await levar()
p.ok('origem', new Set(textos).size === 1 && textos[0] === RESPOSTA && await situacoes(ALVO) === 'pedido,pedido,enviado,enviado', '5 pedidos da mesma origem: 2 saem, com a mesma resposta')
;[r, m] = await desde(() => pedir(ALVO, BOM))
p.ok('origem', m.length === 1 && (await usar(ALVO, codigoDe(), NOVA, BOM)).ok === true, 'a dona da conta, de outra origem, ainda recebe o código e entra')
const nada = []
for (let k = 0; k < 5; k++) nada.push(JSON.stringify(await pedir('nao.existe@example.com', MAU)))
const contado = async (e) => um(`select coalesce(sum(quantas), 0)::int from multiplica.tentativa where funcao = 'senha_codigo|' || multiplica.email_hash($1) and origem_hash <> ''`, [e])
p.ok('origem', new Set([...nada, ...textos]).size === 1 && await contado('nao.existe@example.com') === 2 && await contado(ALVO) === 3, 'sem conta: a mesma resposta e a mesma contagem')
p.ok('origem', (await q(`select detalhe ->> 'situacao' s from multiplica.auditoria where acao = 'senha_codigo_pedir'`)).filter((x) => x.s === 'recusado_origem').length === 3, 'a recusa entra na auditoria')
await q('delete from multiplica.tentativa where funcao = $1', ['senha_codigo_pedir'])
await envelhecer('email_envio', 'quando', '61 minutes'); await envelhecer('tentativa', 'janela', '61 minutes', `funcao like 'senha_codigo|%'`)
;[r, m] = await desde(async () => { await pedir(ALVO, MAU); return pedir(ALVO, MAU) })
p.ok('origem', m.length === 1, '3 por dia da mesma origem: na hora seguinte, só mais 1')
await envelhecer('email_envio', 'quando', '61 minutes')
;[r, m] = await desde(() => pedir(ALVO, BOM))
p.ok('origem', m.length === 1, 'a dona da conta segue com vaga no mesmo dia')
p.ok('origem', !(await q('select funcao f, origem_hash o from multiplica.tentativa')).some((x) => (x.f + x.o).includes('@') || (x.f + x.o).includes('198.19')), 'a contagem não guarda e-mail nem endereço de rede')

/* ---------- a espera não conta quem tem conta: com, sem, e com a origem cheia ---------- */
const medir = async (e, de) => { const v = []; for (let k = 0; k < 5; k++) { await zerar(); await q('delete from multiplica.tentativa where funcao = $1', ['senha_codigo_pedir']); const t = performance.now(); await pedir(e, de); v.push(performance.now() - t) } return v.sort((a, b) => a - b)[2] }
const com = await medir(ALVO), sem = await medir('nao.existe@example.com'), cheia = await medir(ALVO, MAU)
p.ok('tempo igual', Math.min(com, sem, cheia) >= 595 && Math.max(com, sem, cheia) - Math.min(com, sem, cheia) < 40, `com conta ${com.toFixed(0)} ms, sem conta ${sem.toFixed(0)} ms, origem cheia ${cheia.toFixed(0)} ms`)

/* ---------- quem pode ---------- */
for (const papel of ['anon', 'authenticated']) {
  for (const f of [`email_enviar('acesso_novo', 'x@example.com', null, 'x')`, `email_modelo('acesso_novo', null, 'https://x.example', 'x')`, `codigo_cabe_na_origem('x')`, `nome_no_email('x')`, 'acesso_ganho()'])
    p.ok('permissão', /permission denied/.test(await erroDe(como(db, papel, null, (tx) => tx.query(`select multiplica.${f}`)))), `${papel}: ${f}`)
}
correio.fechar()
process.exit(p.imprimir('Prova 63: e-mail do acesso novo e limite por origem') ? 1 : 0)
