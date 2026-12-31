// Prova 73 (onda B23): o bilhete do código que só alguns acessos têm (migração 89) e as tentativas do código de senha por origem (migração 90).
// 1. Só quem tem a permissão no acesso em uso recebe bilhete; toda recusa é a de função que não existe. 2. O bilhete vale 60 segundos, com a
// prova da mesma sessão, enquanto ela está aberta. 3. Estranho não gasta as 5 tentativas de quem pediu; 10 no total é o teto.
import { createHash } from 'node:crypto'
import { placar, como, novoAcesso, acessoDe, sessaoDe, novaSessao } from './base.mjs'
import { bancada } from './correio.mjs'

const p = placar()
const { db, q, um, pedir, usar, conta, envelhecer, zerar, coord, ligar, levar } = await bancada()
const resumo = (t) => createHash('sha256').update(t).digest('hex'), prova = (token) => resumo(`bilhete|${resumo(token)}`)
const abrir = (a, token) => como(db, 'anon', a.usuario, async (tx) => (await tx.query('select multiplica.acesso_abrir($1) r', [a.id])).rows[0].r, undefined, token)
const recusa = async (a, token) => { try { await abrir(a, token); return 'devolveu' } catch (e) { return `${e.code} ${e.message} ${e.detail}` } }
const vale = (b, s) => como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.acesso_conferir($1, $2) r', [b, s])).rows[0].r)

/* ---------- quem recebe ---------- */
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id]), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const com = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'gastos'], editar: true, financeiro: true }), sem = await novoAcesso(db, { campanha: c1 }, { destinos: ['inicio', 'pessoas', 'equipe', 'historico'], ver: true, editar: true })
const b = await abrir(coord)
p.ok('quem recebe', /^[0-9a-f]{64}$/.test(b.bilhete) && b.modulo === '/js/parte/partes.js' && b.junto.length === 2 && Object.keys(b).length === 3, 'Acesso total recebe o bilhete e os endereços')
p.ok('quem recebe', (await abrir(com)).bilhete !== b.bilhete, 'perfil com a permissão recebe, e cada bilhete é novo')
const negadas = [await recusa(lider), await recusa(sem), await recusa({ ...coord, usuario: lider.usuario }), await recusa({ id: coord.id, usuario: null }), await recusa(coord, 'f'.repeat(64)), await recusa({ id: '00000000-0000-4000-8000-000000000000', usuario: coord.usuario })]
p.ok('quem recebe', new Set(negadas).size === 1 && /^PGRST /.test(negadas[0]) && /"code": "PGRST202"/.test(negadas[0]) && /"status": 404/.test(negadas[0]), `Liderança, perfil sem a permissão, acesso alheio, sem sessão, sessão falsa e acesso que não existe: a mesma recusa, de função que não existe (${new Set(negadas).size})`)
const meus = (a) => como(db, 'anon', a.usuario, async (tx) => (await tx.query('select multiplica.meus_acessos() r')).rows[0].r)
p.ok('quem recebe', (await meus(coord)).some((x) => x.mais === true) && (await meus(com)).every((x) => x.mais === true) && ![...await meus(sem), ...await meus(lider)].some((x) => 'mais' in x), 'meus_acessos diz "mais" só a quem recebe')

/* ---------- quando vale ---------- */
const token = await sessaoDe(db, coord.usuario), minha = prova(token)
p.ok('quando vale', await vale(b.bilhete, minha) === true && await vale(b.bilhete, minha) === true, 'com a prova da sessão, vale para todos os arquivos')
p.ok('quando vale', !(await q('select to_jsonb(x)::text t from multiplica.acesso_bilhete x')).some((x) => x.t.includes(b.bilhete) || x.t.includes(token)), 'o banco guarda só o resumo')
const outra = await sessaoDe(db, lider.usuario)
for (const [quem, bi, s] of [['de outra pessoa', b.bilhete, prova(outra)], ['de outra sessão da mesma conta', b.bilhete, prova(await novaSessao(db, coord.usuario))], ['com o token no lugar da prova', b.bilhete, token],
  ['com o resumo do token', b.bilhete, resumo(token)], ['sem a prova', b.bilhete, null], ['inventado', 'a'.repeat(64), minha], ['nulo', null, null], ['vazio', '', '']]) p.ok('quando vale', await vale(bi, s) === false, `bilhete ${quem}: não vale`)
await envelhecer('acesso_bilhete', 'criado_em', '59 seconds')
p.ok('quando vale', await vale(b.bilhete, minha) === true, 'aos 59 segundos ainda vale')
await envelhecer('acesso_bilhete', 'criado_em', '2 seconds')
p.ok('quando vale', await vale(b.bilhete, minha) === false, 'depois de 60 segundos, não')
const doCom = await sessaoDe(db, com.usuario), b2 = await abrir(com)
p.ok('quando vale', await um('select count(*)::int from multiplica.acesso_bilhete') === 1, 'o pedido novo apaga os vencidos')
await q('update multiplica.sessao set encerrada_em = now() where conta_id = $1', [com.usuario])
p.ok('quando vale', await vale(b2.bilhete, prova(doCom)) === false, 'sessão encerrada: o bilhete cai junto')
await q('update multiplica.sessao set encerrada_em = null where conta_id = $1', [com.usuario])
await q('update multiplica.conta set ativo = false where id = $1', [com.usuario])
p.ok('quando vale', await vale(b2.bilhete, prova(doCom)) === false, 'conta desligada: não vale')
for (const papel of ['anon', 'authenticated']) p.ok('quando vale', await como(db, papel, null, (tx) => tx.query('select * from multiplica.acesso_bilhete')).then(() => false, (e) => /permission denied/.test(e.message)), `${papel} não lê a tabela`)

/* ---------- tentativas do código de senha ---------- */
const correio = await ligar(), DONO = 'dono@example.com', CASA = '198.19.73.1', fora = (n) => `198.19.74.${n}`, NOVA = 'senha-nova-73'
await conta(DONO)
const codigo = async () => { await zerar(); await q('delete from multiplica.tentativa'); await pedir(DONO, CASA); await levar(); const c = correio.caixa.at(-1).text.match(/^\d{6}$/m)[0]; return [c, c === '000000' ? '111111' : '000000'] }
const linha = async () => (await q('select s.tentativas t, s.tentativas_de_fora f from multiplica.senha_codigo s join multiplica.conta c on c.id = s.conta_id where c.email = $1', [DONO]))[0]
const vezes = async (n, cod, de) => { const r = []; for (let i = 0; i < n; i++) r.push(JSON.stringify(await usar(DONO, cod, NOVA, de(i)))); return r }
let [certo, ruim] = await codigo()
const respostas = [...await vezes(4, ruim, () => fora(1)), ...await vezes(4, ruim, (i) => fora(2 + i))]
let l = await linha()
p.ok('tentativas', l.t === 0 && Object.values(l.f).reduce((s, x) => s + x, 0) === 5 && Math.max(...Object.values(l.f)) === 3 && !JSON.stringify(l.f).includes('198.19'), `8 erros de fora: contam 5, no máximo 3 por origem, e 0 do dono: ${JSON.stringify(Object.values(l.f))}`)
respostas.push(...await vezes(1, certo, () => fora(9)), ...await vezes(1, certo, () => fora(1)))
p.ok('tentativas', new Set([...respostas, JSON.stringify(await usar('ninguem@example.com', ruim, NOVA, fora(1)))]).size === 1, 'esgotado o de fora, nem o código certo passa por ali; a resposta é sempre a mesma')
await vezes(4, ruim, () => CASA)
p.ok('tentativas', (await linha()).t === 4 && (await usar(DONO, certo, NOVA, CASA)).ok === true, 'o dono segue com as 5 dele: a 5ª, certa, troca a senha')
;[certo, ruim] = await codigo()
l = await linha()
p.ok('tentativas', l.t === 0 && Object.keys(l.f).length === 0, 'código novo zera as 2 contagens')
await vezes(7, ruim, () => CASA); await vezes(9, ruim, (i) => fora(20 + i))
l = await linha()
p.ok('tentativas', l.t + Object.values(l.f).reduce((s, x) => s + x, 0) === 10 && (await usar(DONO, certo, NOVA, CASA)).ok === false && (await usar(DONO, certo, NOVA, fora(40))).ok === false, 'teto de 10 tentativas contra 1 código, o dobro das 5 de antes')
;[certo, ruim] = await codigo()
p.ok('tentativas', (await vezes(2, ruim, () => fora(50))).length === 2 && (await usar(DONO, certo, NOVA, fora(50))).ok === true, 'quem pede num aparelho e digita em outra rede ainda entra')
;[certo, ruim] = await codigo()
await q('update multiplica.senha_codigo set origem_hash = null')
await vezes(5, ruim, (i) => fora(60 + i))
p.ok('tentativas', (await usar(DONO, certo, NOVA, CASA)).ok === false && (await linha()).t === 5, 'código aberto antes da migração: a regra antiga, 5 no total')
correio.fechar()
process.exit(p.imprimir('Prova 73: código com bilhete e tentativas por origem') ? 1 : 0)
