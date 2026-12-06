// Prova 11: login próprio (PROJETO.md, seção 8.2). entrar, sair, sessão, regra da senha, bloqueio, troca
// obrigatória da senha inicial, token nunca gravado em claro, hash e senha nunca em saída nem no histórico.
// Senha inicial: 1.000 sorteios sem repetição, formato, tamanho e regra da lista.
// Senhas de teste existem só aqui, em memória.
import { readFileSync } from 'node:fs'
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe, pasta } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const HASH = /\$2[abxy]\$\d\d\$/
const tokens = []
const senhas = []
const saidas = []
const guardar = (s) => { saidas.push(s); return s }

let ipN = 0
const ipNovo = () => `198.18.${Math.floor(++ipN / 250)}.${ipN % 250 + 1}`
const entrar = async (email, senha, ip = ipNovo()) => {
  const r = guardar(await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.entrar($1, $2) r', [email, senha])).rows[0].r, ip))
  if (r.token) tokens.push(r.token)
  return r
}
const comToken = (token, sql, args = []) => como(db, 'anon', null, async (tx) => guardar((await tx.query(sql, args)).rows[0].r), '203.0.113.10', token)
const erroToken = (token, sql, args = []) => erroDe(comToken(token, sql, args))

// ---------- conta nova pela equipe: senha inicial ----------
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const lidPerfil = (await q(`select id from multiplica.perfil where campanha_id = (select campanha_id from multiplica.membro where id = $1) and tipo = 'acesso_total'`, [coord.id]))[0].id
const inc = guardar(await chamar(db, coord, `select multiplica.equipe_incluir($1, 'Marina Teste Exemplo', 'Marina.Teste@Example.com', $2) r`, [lidPerfil]))
const EMAIL = 'marina.teste@example.com'
const inicial = inc.senha_inicial
senhas.push(inicial)
p.ok('senha inicial', inc.conta_nova === true && /^[a-z]{4,7}(-[a-z]{4,7}){3}-\d{2}$/.test(inicial), `equipe_incluir cria a conta e devolve a senha inicial no formato (${inicial.replace(/[a-z]/g, 'x')})`)
const conta = (await q(`select id, email, trocar_senha, senha_hash from multiplica.conta where email = $1`, [EMAIL]))[0]
p.ok('senha inicial', conta && conta.trocar_senha === true && /^\$2a\$10\$/.test(conta.senha_hash), 'conta gravada em minúsculas, com troca obrigatória e bcrypt de custo 10')
const reinc = await erroDe(chamar(db, coord, `select multiplica.equipe_incluir($1, 'Marina Teste Exemplo', $2, $3) r`, [EMAIL, lidPerfil]))
p.ok('senha inicial', reinc === 'ja_na_equipe', `mesmo e-mail na mesma equipe é recusado (${reinc})`)

// ---------- entrar ----------
const e1 = await entrar(EMAIL, inicial)
p.ok('entrar', e1.ok === true && /^[0-9a-f]{64}$/.test(e1.token) && e1.trocar_senha === true && e1.plataforma === false,
  'senha certa: ok, token de 32 bytes em hexadecimal e aviso de troca obrigatória')
const e1b = await entrar('  MARINA.TESTE@example.com ', inicial)
p.ok('entrar', e1b.ok === true, 'e-mail com maiúsculas e espaço sobrando entra')
const errada = await entrar(EMAIL, 'senha-errada-123')
const inexistente = await entrar('ninguem.aqui@example.com', 'senha-errada-123')
p.ok('entrar', errada.ok === false && errada.erro === 'entrada_recusada', `senha errada recusada (${errada.erro})`)
p.ok('entrar', JSON.stringify(inexistente) === JSON.stringify(errada), 'e-mail inexistente: resposta igual à da senha errada, byte a byte')
const vazio = await entrar('', '')
p.ok('entrar', JSON.stringify(vazio) === JSON.stringify(errada), 'e-mail e senha vazios: mesma resposta')

// Tempo parecido: o hash é calculado também quando o e-mail não existe.
const medir = async (email) => {
  const ms = []
  for (let i = 0; i < 7; i++) { const t0 = performance.now(); await entrar(email, 'senha-errada-123'); ms.push(performance.now() - t0) }
  ms.sort((a, b) => a - b)
  return ms[3]
}
await q(`update multiplica.conta set falhas = 0 where email = $1`, [EMAIL])
const tErrada = await medir(EMAIL)
await q(`update multiplica.conta set falhas = 0, bloqueada_ate = null where email = $1`, [EMAIL])
const tInexist = await medir('ninguem.aqui@example.com')
const razao = tInexist / tErrada
p.ok('entrar', razao > 0.6 && razao < 1.6, `tempo parecido: senha errada ${tErrada.toFixed(0)} ms, e-mail inexistente ${tInexist.toFixed(0)} ms (razão ${razao.toFixed(2).replace('.', ',')})`)
console.log(`entrar, mediana de 7: senha errada ${tErrada.toFixed(1)} ms; e-mail inexistente ${tInexist.toFixed(1)} ms`)

// ---------- troca obrigatória da senha inicial ----------
const tokA = e1.token
const bloqueada = await erroToken(tokA, 'select multiplica.meus_acessos() r')
p.ok('troca obrigatória', bloqueada === 'trocar_senha', `com a senha inicial, meus_acessos pede a troca (${bloqueada})`)
const bloq2 = await erroToken(tokA, 'select multiplica.inicio($1) r', [(await q(`select id from multiplica.membro where usuario = $1`, [conta.id]))[0].id])
p.ok('troca obrigatória', bloq2 === 'trocar_senha', `com a senha inicial, inicio pede a troca (${bloq2})`)
const minha = await comToken(tokA, 'select multiplica.conta_minha() r')
p.ok('troca obrigatória', minha.trocar_senha === true && minha.email === EMAIL && !('senha_hash' in minha), 'conta_minha responde com a troca pendente, sem o hash')

// ---------- regra da senha: cada recusa ----------
const NOVA = 'Horizonte claro 2026'
senhas.push(NOVA)
for (const [nova, cod, desc] of [
  ['curta1abc', 'senha_curta', '9 caracteres'],
  [null, 'senha_curta', 'senha vazia'],
  ['a1'.repeat(36) + 'x', 'senha_longa', '73 caracteres'],
  ['ç'.repeat(40) + '1', 'senha_longa', '41 caracteres e 81 bytes (o bcrypt usa só 72 bytes)'],
  ['1234567890', 'senha_sem_letra', 'só números'],
  ['somente letras', 'senha_sem_numero', 'só letras'],
  [inicial, 'senha_repetida', 'igual à atual'],
]) {
  const e = await erroToken(tokA, 'select multiplica.senha_trocar($1, $2) r', [inicial, nova])
  p.ok('regra da senha', e === cod, `${desc}: ${e} (esperado ${cod})`)
}
const igualEmail = await erroDe(db.query(`select multiplica.senha_validar($1, 'Ana.Souza2026@example.com')`, ['ana.souza2026@EXAMPLE.com']))
p.ok('regra da senha', igualEmail === 'senha_igual_email', `igual ao e-mail, em outra caixa: ${igualEmail} (esperado senha_igual_email)`)
const atualErrada = await erroToken(tokA, 'select multiplica.senha_trocar($1, $2) r', ['nao-e-a-atual-1', NOVA])
p.ok('regra da senha', atualErrada === 'senha_atual_errada', `senha atual errada recusada (${atualErrada})`)
const anonValida = await erroDe(como(db, 'anon', null, (tx) => tx.query(`select multiplica.senha_validar('abcdefghi1', 'x@example.com')`)))
p.ok('regra da senha', /permission denied/.test(anonValida || ''), 'senha_validar é interna: anon não executa')
const valida72 = await erroDe(db.query(`select multiplica.senha_validar($1, 'x@example.com')`, ['a'.repeat(71) + '1']))
const valida10 = await erroDe(db.query(`select multiplica.senha_validar($1, 'x@example.com')`, ['abcdefghi1']))
p.ok('regra da senha', valida72 === null && valida10 === null, 'limites aceitos: 10 e 72 caracteres')

// ---------- troca encerra as outras sessões ----------
const tokB = e1b.token
const troca = await comToken(tokA, 'select multiplica.senha_trocar($1, $2) r', [inicial, NOVA])
p.ok('troca de senha', troca.ok === true && troca.sessoes_encerradas >= 1, `troca aceita; ${troca.sessoes_encerradas} outra(s) sessão(ões) encerrada(s)`)
p.ok('troca de senha', (await erroToken(tokB, 'select multiplica.conta_minha() r')) === 'sessao_invalida', 'a outra sessão deixa de valer')
const depois = await comToken(tokA, 'select multiplica.meus_acessos() r')
p.ok('troca de senha', Array.isArray(depois) && depois.length === 1, 'a sessão de quem trocou segue valendo e já abre os acessos')
p.ok('troca de senha', (await entrar(EMAIL, inicial)).erro === 'entrada_recusada', 'a senha inicial deixa de entrar')
const e2 = await entrar(EMAIL, NOVA)
p.ok('troca de senha', e2.ok === true && e2.trocar_senha === false, 'a senha nova entra, sem troca pendente')

// ---------- bloqueio: 5 falhas seguidas, 15 minutos ----------
await q(`update multiplica.conta set falhas = 0, bloqueada_ate = null where email = $1`, [EMAIL])
const bloqAntes = (await q(`select count(*)::int n from multiplica.auditoria where acao = 'conta_bloqueio' and conta_id = $1`, [conta.id]))[0].n
for (let i = 0; i < 4; i++) await entrar(EMAIL, 'errada-' + i + 'abc')
const c4 = (await q(`select falhas, bloqueada_ate from multiplica.conta where email = $1`, [EMAIL]))[0]
p.ok('bloqueio', c4.falhas === 4 && c4.bloqueada_ate === null, `4 falhas: conta ainda livre (falhas = ${c4.falhas})`)
const quinta = await entrar(EMAIL, 'errada-5abc')
const c5 = (await q(`select falhas, extract(epoch from bloqueada_ate - now())::int s from multiplica.conta where email = $1`, [EMAIL]))[0]
p.ok('bloqueio', c5.s >= 899 && c5.s <= 900 && JSON.stringify(quinta) === JSON.stringify(errada), `5ª falha bloqueia por 15 minutos (${c5.s} s) com a mesma resposta`)
const durante = await entrar(EMAIL, NOVA)
p.ok('bloqueio', JSON.stringify(durante) === JSON.stringify(errada), 'durante o bloqueio, a senha certa recebe a mesma resposta')
p.ok('bloqueio', (await q(`select count(*)::int n from multiplica.auditoria where acao = 'conta_bloqueio' and conta_id = $1`, [conta.id]))[0].n === bloqAntes + 1, 'o bloqueio fica no histórico')
await q(`update multiplica.conta set bloqueada_ate = now() - interval '1 second' where email = $1`, [EMAIL])
const liberada = await entrar(EMAIL, NOVA)
const cl = (await q(`select falhas, bloqueada_ate from multiplica.conta where email = $1`, [EMAIL]))[0]
p.ok('bloqueio', liberada.ok === true && cl.falhas === 0 && cl.bloqueada_ate === null, '15 minutos depois, a senha certa entra e zera as falhas')
for (let i = 0; i < 3; i++) await entrar(EMAIL, 'errada-x' + i + 'abc')
await entrar(EMAIL, NOVA)
p.ok('bloqueio', (await q(`select falhas from multiplica.conta where email = $1`, [EMAIL]))[0].falhas === 0, 'entrada certa zera a contagem: só falhas seguidas bloqueiam')

// ---------- sessão: 12 horas sem uso, 7 dias no total, conta inativa ----------
const s12 = (await entrar(EMAIL, NOVA)).token
const hashDe = async (t) => (await q(`select encode(extensions.digest($1, 'sha256'), 'hex') h`, [t]))[0].h
await q(`update multiplica.sessao set usada_em = now() - interval '11 hours 59 minutes' where token_hash = $1`, [await hashDe(s12)])
const ainda = await comToken(s12, 'select multiplica.conta_minha() r')
const usada = (await q(`select extract(epoch from now() - usada_em)::int s from multiplica.sessao where token_hash = $1`, [await hashDe(s12)]))[0].s
p.ok('sessão', ainda.email === EMAIL && usada < 5, `11h59 sem uso: vale e renova usada_em (${usada} s atrás)`)
await q(`update multiplica.sessao set usada_em = now() - interval '12 hours 1 minute' where token_hash = $1`, [await hashDe(s12)])
p.ok('sessão', (await erroToken(s12, 'select multiplica.conta_minha() r')) === 'sessao_invalida', '12 horas sem uso: sessao_invalida')
const s7 = (await entrar(EMAIL, NOVA)).token
await q(`update multiplica.sessao set criada_em = now() - interval '7 days', expira_em = now() - interval '1 second' where token_hash = $1`, [await hashDe(s7)])
p.ok('sessão', (await erroToken(s7, 'select multiplica.conta_minha() r')) === 'sessao_invalida', '7 dias depois de criada, mesmo em uso: sessao_invalida')
const longa = await erroDe(q(`insert into multiplica.sessao (token_hash, conta_id, expira_em) values (repeat('a', 64), $1, now() + interval '8 days')`, [conta.id]))
p.ok('sessão', /sessao_7_dias/.test(longa || ''), 'o banco recusa sessão com mais de 7 dias')
const sIn = (await entrar(EMAIL, NOVA)).token
await q(`update multiplica.conta set ativo = false where email = $1`, [EMAIL])
p.ok('sessão', (await erroToken(sIn, 'select multiplica.conta_minha() r')) === 'sessao_invalida', 'conta inativa: a sessão aberta deixa de valer')
p.ok('sessão', JSON.stringify(await entrar(EMAIL, NOVA)) === JSON.stringify(errada), 'conta inativa: entrar recebe a mesma resposta da senha errada')
await q(`update multiplica.conta set ativo = true where email = $1`, [EMAIL])
p.ok('sessão', (await comToken(sIn, 'select multiplica.conta_minha() r')).email === EMAIL, 'conta reativada: a sessão ainda no prazo volta a valer')

// ---------- sair ----------
const sS = (await entrar(EMAIL, NOVA)).token
const saiu = await comToken(sS, 'select multiplica.sair() r')
const enc = (await q(`select encerrada_em from multiplica.sessao where token_hash = $1`, [await hashDe(sS)]))[0].encerrada_em
p.ok('sair', saiu.ok === true && enc !== null, 'sair encerra a sessão do cabeçalho')
p.ok('sair', (await erroToken(sS, 'select multiplica.conta_minha() r')) === 'sessao_invalida', 'depois de sair, o token não vale')
p.ok('sair', (await comToken(sS, 'select multiplica.sair() r')).ok === true && (await comToken(null, 'select multiplica.sair() r')).ok === true,
  'sair de novo ou sem sessão responde ok')

// ---------- cabeçalho forjado ----------
const forjado = 'f'.repeat(64)
for (const [tok, desc] of [[forjado, 'token aleatório no formato'], ['abc', 'fora do formato'], [await hashDe(e2.token), 'o hash guardado no lugar do token'],
  [e2.token.toUpperCase(), 'token em maiúsculas'], [e2.token + ' ', 'token com espaço (aceito, é o mesmo)']]) {
  const e = await erroToken(tok, 'select multiplica.conta_minha() r')
  const esperado = desc.startsWith('token com espaço') ? null : 'sessao_invalida'
  p.ok('cabeçalho forjado', e === esperado, `${desc}: ${e || 'aceito'}`)
}

// ---------- limite por origem ----------
let ultimo
for (let i = 0; i < 31; i++) ultimo = await entrar('limite@example.com', 'x', '198.51.100.250')
p.ok('limite', ultimo.erro === 'muitas_tentativas', `31ª entrada da mesma origem em 10 minutos recusada (${ultimo.erro})`)

// ---------- plataforma no entrar ----------
const ini = (await q(`select multiplica.plataforma_iniciar('Plataforma Teste Exemplo', 'plataforma@example.com') r`))[0].r
senhas.push(ini.senha_inicial)
const ep = await entrar('plataforma@example.com', ini.senha_inicial)
p.ok('entrar', ep.ok === true && ep.plataforma === true && ep.trocar_senha === true, 'administrador da plataforma: entrar avisa plataforma e troca pendente')

// ---------- token nunca gravado em claro ----------
const tabelas = (await q(`select tablename from pg_tables where schemaname = 'multiplica' order by 1`)).map((r) => r.tablename)
let achouToken = 0, achouSenha = 0, linhas = 0
for (const t of tabelas) {
  const rows = await q(`select x::text l from multiplica.${t} x`)
  linhas += rows.length
  for (const { l } of rows) {
    if (tokens.some((k) => l.includes(k))) achouToken++
    if (senhas.some((s) => l.includes(s))) achouSenha++
  }
}
p.ok('token e senha nunca em claro', tokens.length >= 10 && achouToken === 0, `${tokens.length} tokens procurados em ${tabelas.length} tabelas (${linhas} linhas): ${achouToken} achados`)
p.ok('token e senha nunca em claro', achouSenha === 0, `${senhas.length} senhas em claro procuradas nas mesmas linhas: ${achouSenha} achadas`)
const hashes = (await q(`select count(*)::int n from multiplica.sessao`))[0].n
p.ok('token e senha nunca em claro', hashes >= tokens.length, `sessao guarda só o hash: ${hashes} linhas`)
const acoes = (await q(`select array_agg(distinct acao order by acao) a from multiplica.auditoria where acao in ('entrar', 'entrar_falha', 'conta_bloqueio', 'senha_troca', 'senha_nova', 'sair')`))[0].a
p.ok('token e senha nunca em claro', acoes.length === 6, `histórico registra entrada, falha, bloqueio, troca, senha nova e saída (${acoes.join(', ')})`)
const motivos = (await q(`select array_agg(distinct detalhe ->> 'motivo' order by detalhe ->> 'motivo') a from multiplica.auditoria where acao = 'entrar_falha'`))[0].a
p.ok('token e senha nunca em claro', ['bloqueada', 'conta_inativa', 'sem_conta', 'senha'].every((m) => motivos.includes(m)), `motivos de falha no histórico: ${motivos.join(', ')}`)

// ---------- hash nunca em saída: todas as respostas desta prova e a varredura das funções ----------
const comHash = saidas.filter((s) => HASH.test(JSON.stringify(s)) || /senha_hash/.test(JSON.stringify(s))).length
p.ok('hash nunca em saída', comHash === 0, `${saidas.length} respostas desta prova sem hash (${comHash} com hash)`)
const funcs = (await q(`select p.proname, pg_get_function_identity_arguments(p.oid) a from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'multiplica' and has_function_privilege('anon', p.oid, 'EXECUTE') order by 1`))
console.log(`funções liberadas a anon: ${funcs.length}`)
// Corpo das funções: só senha_trocar, entrar e as internas de senha leem senha_hash; nenhuma devolve.
const leHash = (await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'multiplica' and p.prosrc like '%senha_hash%' order by 1`)).map((r) => r.proname)
p.ok('hash nunca em saída', leHash.join() === ['conta_garantir', 'entrar', 'senha_nova_gravar', 'senha_trocar'].join(),
  `funções que citam senha_hash: ${leHash.join(', ')} (só para gravar ou comparar)`)
const toJsonConta = (await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'multiplica' and (p.prosrc ~ 'to_jsonb\\((co|c|conta)\\)' or p.prosrc ~ 'row_to_json\\((co|c|conta)\\)')`)).map((r) => r.proname)
p.ok('hash nunca em saída', toJsonConta.length === 0, `nenhuma função converte a linha inteira de conta em JSON (${toJsonConta.join(', ') || 'nenhuma'})`)

// ---------- senha inicial: 1.000 sorteios ----------
const lista = (await q(`select ordem, palavra from multiplica.palavra_senha order by ordem`))
const n = lista.length
const palavras = new Set(lista.map((r) => r.palavra))
const bloqueio = new Set(readFileSync(pasta('cargas/bloqueio_palavras.txt'), 'utf8').split(/\s+/).filter(Boolean))
p.ok('senha inicial: lista', n >= 1024 && lista[n - 1].ordem === n && palavras.size === n, `${n} palavras, ordem de 1 a ${lista[n - 1].ordem}, nenhuma repetida`)
const fora = lista.filter((r) => !/^[a-z]{4,7}$/.test(r.palavra) || bloqueio.has(r.palavra))
p.ok('senha inicial: lista', fora.length === 0, `nenhuma palavra fora da regra (a-z, 4 a 7 letras, fora do bloqueio de ${bloqueio.size}): ${fora.length}`)
const sorteios = (await q(`select multiplica.senha_inicial() s from generate_series(1, 1000)`)).map((r) => r.s)
const unicos = new Set(sorteios)
p.ok('senha inicial: 1.000 sorteios', unicos.size === 1000, `${unicos.size} senhas distintas em 1.000`)
const formato = sorteios.filter((s) => /^[a-z]{4,7}-[a-z]{4,7}-[a-z]{4,7}-[a-z]{4,7}-\d{2}$/.test(s))
p.ok('senha inicial: 1.000 sorteios', formato.length === 1000, `${formato.length} no formato palavra-palavra-palavra-palavra-NN`)
const usadas = sorteios.flatMap((s) => s.split('-').slice(0, 4))
p.ok('senha inicial: 1.000 sorteios', usadas.every((w) => palavras.has(w)), 'toda palavra sorteada está na lista')
const distintas = new Set(usadas).size
const esperado = n * (1 - Math.exp(-4000 / n))
p.ok('senha inicial: 1.000 sorteios', distintas > esperado * 0.95, `${distintas} palavras distintas em 4.000 sorteadas (esperado perto de ${esperado.toFixed(0)})`)
const digitos = new Set(sorteios.map((s) => s.slice(-2)))
p.ok('senha inicial: 1.000 sorteios', digitos.size >= 95, `${digitos.size} pares de dígitos distintos de 00 a 99`)
let regraFalha = 0
for (const s of sorteios.slice(0, 200)) if (await erroDe(db.query(`select multiplica.senha_validar($1, 'x@example.com')`, [s]))) regraFalha++
p.ok('senha inicial: 1.000 sorteios', regraFalha === 0, `200 senhas iniciais passam na regra da senha (${regraFalha} recusadas)`)
const curta = await erroDe(db.transaction(async (tx) => { await tx.query(`delete from multiplica.palavra_senha where ordem > 1000`); await tx.query(`select multiplica.senha_inicial()`) }))
p.ok('senha inicial: lista', curta === 'palavras_ausentes', `lista com menos de 1.024 palavras: senha_inicial recusa (${curta})`)
const bits = 4 * Math.log2(n) + Math.log2(100)
console.log(`lista: ${n} palavras; entropia da senha inicial: 4 x log2(${n}) + log2(100) = ${bits.toFixed(2).replace('.', ',')} bits`)

process.exit(p.imprimir('Prova 11: login próprio e senha inicial') ? 1 : 0)
