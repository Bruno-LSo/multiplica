// Prova 12: permissão com o login próprio (PROJETO.md, seções 8.3, 8.6 e D16).
// Sem cabeçalho e com cabeçalho forjado em toda função com login; campanha contra campanha; a organização vê
// e edita as candidaturas dela e só as dela; "Organização (só números)"; plataforma; tabelas fechadas.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe, novaSessao } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const HASH = /\$2[abxy]\$\d\d\$/
const saidas = []
const ch = async (acesso, sql, args = []) => { const r = await chamar(db, acesso, sql, args); saidas.push(r); return r }
const err = (acesso, sql, args = []) => erroDe(ch(acesso, sql, args))
// Chamada sem argumento de acesso, com a sessão de uma conta.
const porConta = async (conta, sql, args = []) => {
  const r = await como(db, 'anon', conta, async (tx) => (await tx.query(sql, args)).rows[0].r)
  saidas.push(r)
  return r
}
const errConta = (conta, sql, args = []) => erroDe(porConta(conta, sql, args))
const idDe = async (ch) => (await q(`select id from multiplica.campanha where id in (select campanha_id from multiplica.membro m
  join multiplica.conta u on u.id = m.usuario where u.email = $1)`, [`coordenacao.${ch}@example.com`]))[0].id
const C = { c1: await idDe('c1'), c2: await idDe('c2'), c3: await idDe('c3'), c4: await idDe('c4') }
const pessoaDe = async (campanha) => (await q(`select id from multiplica.pessoa where campanha_id = $1 and removido_em is null
  and papel = 'apoiador' order by seq limit 1`, [campanha]))[0].id

// ---------- 1. Sem cabeçalho e com cabeçalho forjado: toda função liberada que não é pública ----------
const PUBLICAS = ['acesso_conferir', 'convite_abrir', 'convite_cadastrar', 'entrar', 'listas_cadastro', 'municipios_buscar', 'sair', 'senha_codigo_pedir', 'senha_codigo_usar', 'titular_pedir']
const funcs = await q(`select p.proname, array(select format_type(t, null) from unnest(p.proargtypes) t) tipos
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'multiplica' and has_function_privilege('anon', p.oid, 'EXECUTE') order by 1`)
const comLogin = funcs.filter((f) => !PUBLICAS.includes(f.proname))
const chamadaNula = (f) => `select multiplica.${f.proname}(${f.tipos.map((t) => `null::${t}`).join(', ')}) r`
const contaC1 = (await acessoDe(db, 'coordenacao.c1@example.com')).usuario
const sessaoVencida = await novaSessao(db, contaC1)
await novaSessao(db, contaC1) // a sessão de uso da conta volta a ser uma válida
await q(`update multiplica.sessao set usada_em = now() - interval '13 hours' where token_hash = encode(extensions.digest($1, 'sha256'), 'hex')`, [sessaoVencida])
for (const [rotulo, token] of [['sem cabeçalho', null], ['cabeçalho forjado', 'f'.repeat(64)], ['sessão vencida', sessaoVencida]]) {
  for (const papel of ['anon', 'authenticated']) {
    const fora = []
    for (const f of comLogin) {
      const e = await erroDe(como(db, papel, null, (tx) => tx.query(chamadaNula(f)), '203.0.113.10', token))
      // acesso_abrir recusa como função que não existe; a prova 73 e a integração conferem o texto inteiro
      if (f.proname === 'acesso_abrir' ? !/^\{"code": "PGRST202"/.test(e) : e !== 'sessao_invalida') fora.push(`${f.proname}: ${e}`)
    }
    p.ok('sem sessão válida', fora.length === 0, `${rotulo}, papel ${papel}: ${comLogin.length - fora.length} de ${comLogin.length} funções com login dão a recusa certa ${fora.join('; ')}`)
  }
}
console.log(`funções liberadas a anon: ${funcs.length}; públicas: ${PUBLICAS.length}; com login: ${comLogin.length}`)
const publicasAnon = funcs.filter((f) => PUBLICAS.includes(f.proname)).length
p.ok('sem sessão válida', publicasAnon === PUBLICAS.length, `as ${PUBLICAS.length} públicas seguem liberadas a anon (${publicasAnon})`)
const semAuth = (await q(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'multiplica' and (p.prosrc ilike '%auth.uid()%' or p.prosrc ilike '%auth.users%')`))[0].n
p.ok('sem sessão válida', semAuth === 0, `nenhuma função do schema cita auth.uid() nem auth.users (${semAuth})`)

// ---------- 2. Campanha contra campanha ----------
const coord1 = await acessoDe(db, 'coordenacao.c1@example.com')
const coord4 = await acessoDe(db, 'coordenacao.c4@example.com')
const p4 = await pessoaDe(C.c4)
p.ok('campanha contra campanha', (await err(coord1, 'select multiplica.pessoa_abrir($1, $2) r', [p4])) === 'fora_do_escopo', 'a coordenação de c1 não abre pessoa de c4')
const tes1 = await acessoDe(db, 'tesouraria.c1@example.com')
const tesPessoa = (await q(`select pessoa_id from multiplica.membro where id = $1`, [tes1.id]))[0].pessoa_id
const tesFicha = await err(tes1, 'select multiplica.pessoa_abrir($1, $2) r', [p4])
p.ok('campanha contra campanha', tesPessoa === null && tesFicha === 'fora_do_escopo', `acesso sem pessoa ligada (tesouraria de c1) não abre pessoa de c4: ${tesFicha}`)
const acessoAlheio = await erroDe(como(db, 'anon', coord1.usuario, (tx) => tx.query('select multiplica.inicio($1) r', [coord4.id])))
p.ok('campanha contra campanha', acessoAlheio === 'sem_permissao', `a conta de c1 não usa o acesso de c4 (${acessoAlheio})`)
const campAlheia = await erroDe(como(db, 'anon', coord1.usuario, (tx) => tx.query('select multiplica.inicio($1) r', [C.c4])))
p.ok('campanha contra campanha', campAlheia === 'sem_permissao', `a conta de c1 não abre c4 pelo id da campanha (${campAlheia})`)

// ---------- 3. Organização (Acesso total): vê e edita tudo das candidaturas dela ----------
const partido = await acessoDe(db, 'partido-admin@example.com')
const frente = await acessoDe(db, 'frente-admin@example.com')
const numeros = await acessoDe(db, 'frente-numeros@example.com')
const ma = await porConta(partido.usuario, 'select multiplica.meus_acessos() r')
const viaOrg = ma.filter((a) => a.via_organizacao).map((a) => a.acesso).sort()
p.ok('organização vê tudo', viaOrg.join() === [C.c1, C.c2].sort().join(), `meus_acessos do Partido traz c1 e c2 como candidaturas abertas pela organização (${viaOrg.length})`)
const asPartido = (campanha) => ({ id: campanha, usuario: partido.usuario })
const ini = await ch(asPartido(C.c1), 'select multiplica.inicio($1) r')
p.ok('organização vê tudo', ini && Array.isArray(ini.numeros), 'o Partido abre o início de c1 como Acesso total')
const lista = await ch(asPartido(C.c1), `select multiplica.pessoas_listar($1, '{}') r`)
const comCel = (lista.linhas || []).filter((x) => x.celular).length
p.ok('organização vê tudo', (lista.linhas || []).length > 0 && comCel === lista.linhas.length, `pessoas_listar de c1 pelo Partido: ${lista.linhas.length} linhas, todas com celular`)
const semConsent = (await q(`select count(*)::int n from multiplica.pessoa p where campanha_id = $1 and removido_em is null
  and not exists (select 1 from multiplica.consentimento k where k.pessoa_id = p.id and k.tipo = 'organizacao' and k.revogado_em is null)`, [C.c1]))[0].n
p.ok('organização vê tudo', semConsent > 0, `c1 tem ${semConsent} pessoas sem consentimento "organizacao": o Partido vê mesmo assim`)
const p1 = await pessoaDe(C.c1)
const ficha = await ch(asPartido(C.c1), 'select multiplica.pessoa_abrir($1, $2) r', [p1])
p.ok('organização vê tudo', ficha.id === p1 && ficha.celular && ficha.nome, 'pessoa_abrir pelo Partido traz nome e celular')
const conf = await ch(asPartido(C.c1), `select multiplica.pessoa_acao($1, $2, 'marcar_confirmado') r`, [[p1]])
const sit = (await q(`select situacao from multiplica.pessoa where id = $1`, [p1]))[0].situacao
p.ok('organização vê tudo', conf && sit === 'confirmado', 'o Partido edita: marca a pessoa de c1 como confirmada')
const gastos = await ch(asPartido(C.c1), 'select multiplica.gasto_listar($1) r')
p.ok('organização vê tudo', gastos !== undefined, 'o Partido abre o financeiro de c1')
const plan = await ch(asPartido(C.c1), `select multiplica.planilha($1, 'pessoas', '{}') r`)
p.ok('organização vê tudo', JSON.stringify(plan).includes('celular'), 'planilha de pessoas de c1 pelo Partido sai com celular')
const planOrg = await ch(partido, `select multiplica.planilha($1, 'pessoas', $2) r`, [{ campanha: C.c2 }])
p.ok('organização vê tudo', JSON.stringify(planOrg).includes('celular'), 'planilha de pessoas de c2 pelo acesso da organização sai com celular')
const hist = await ch(asPartido(C.c1), 'select multiplica.historico_listar($1) r')
p.ok('organização vê tudo', hist && JSON.stringify(hist).includes('pessoa_marcar_confirmado'), 'o histórico de c1 registra a edição do Partido')
const audOrg = (await q(`select count(*)::int n from multiplica.auditoria where campanha_id = $1 and acao = 'pessoa_marcar_confirmado' and membro = $2`, [C.c1, partido.id]))[0].n
p.ok('organização vê tudo', audOrg === 1, 'a edição fica no histórico em nome do acesso da organização')

// Não lê outra organização nem candidatura fora dela.
for (const [alvo, desc] of [[C.c3, 'c3 (só da Frente)'], [C.c4, 'c4 (sem organização)']]) {
  const e = await err(asPartido(alvo), 'select multiplica.inicio($1) r')
  p.ok('organização: limites', e === 'sem_permissao', `o Partido não abre ${desc}: ${e}`)
}
const ficha3 = await err(asPartido(C.c1), 'select multiplica.pessoa_abrir($1, $2) r', [await pessoaDe(C.c3)])
p.ok('organização: limites', ficha3 === 'fora_do_escopo', `o Partido não abre pessoa de c3 por c1: ${ficha3}`)
const listaOutra = await err(partido, `select multiplica.pessoas_listar($1, $2) r`, [{ campanha: C.c3 }])
p.ok('organização: limites', listaOutra === 'fora_do_escopo' || listaOutra === 'sem_permissao', `o Partido não lista pessoas de c3: ${listaOutra}`)
// Desvinculada, organização inativa e candidatura encerrada.
const orgP = (await q(`select organizacao_id from multiplica.membro where id = $1`, [partido.id]))[0].organizacao_id
await q(`update multiplica.organizacao_campanha set situacao = 'encerrada' where campanha_id = $1 and organizacao_id = $2`, [C.c1, orgP])
p.ok('organização: limites', (await err(asPartido(C.c1), 'select multiplica.inicio($1) r')) === 'sem_permissao', 'candidatura desvinculada: o Partido deixa de abrir')
const ma2 = await porConta(partido.usuario, 'select multiplica.meus_acessos() r')
p.ok('organização: limites', !ma2.some((a) => a.acesso === C.c1), 'candidatura desvinculada some de meus_acessos')
await q(`update multiplica.organizacao_campanha set situacao = 'ativa' where campanha_id = $1`, [C.c1])
await q(`update multiplica.campanha set situacao = 'encerrada' where id = $1`, [C.c2])
p.ok('organização: limites', (await err(asPartido(C.c2), 'select multiplica.inicio($1) r')) === 'sem_permissao', 'candidatura encerrada: o Partido deixa de abrir')
await q(`update multiplica.campanha set situacao = 'ativa' where id = $1`, [C.c2])
await q(`update multiplica.organizacao set ativo = false where id = $1`, [orgP])
p.ok('organização: limites', (await err(asPartido(C.c1), 'select multiplica.inicio($1) r')) === 'sem_permissao', 'organização inativa: deixa de abrir a candidatura')
await q(`update multiplica.organizacao set ativo = true where id = $1`, [orgP])

// ---------- 4. Perfis: a organização cria; o personalizado segue ver_dados_pessoais, editar e financeiro ----------
const pfOrg = await ch(partido, `select multiplica.perfil_criar($1, $2) r`, [{ nome: 'Leitura regional', ver_dados_pessoais: false, editar: false, financeiro: false, destinos: ['inicio', 'pessoas'] }])
p.ok('perfis', !!pfOrg, 'o Partido cria perfil personalizado da organização')
const pfCamp = await ch(asPartido(C.c1), `select multiplica.perfil_criar($1, $2) r`, [{ nome: 'Apoio do partido', ver_dados_pessoais: true, editar: false, financeiro: false, destinos: ['inicio'] }])
const pfCampLinha = (await q(`select campanha_id, organizacao_id from multiplica.perfil where id = $1`, [pfCamp]))[0]
p.ok('perfis', pfCampLinha.campanha_id === C.c1 && pfCampLinha.organizacao_id === null, 'o Partido cria perfil da candidatura c1 ao abri-la')
const pfInvalido = await err(partido, `select multiplica.perfil_criar($1, $2) r`, [{ nome: 'Preso', so_propria_rede: true }])
p.ok('perfis', pfInvalido === null, 'perfil de organização ignora so_propria_rede (campo da candidatura)')
const inc = await ch(partido, `select multiplica.equipe_incluir($1, 'Rui Leitor Exemplo', 'rui.leitor@example.com', $2) r`, [pfOrg])
p.ok('perfis', inc.conta_nova === true && !!inc.senha_inicial, 'o Partido inclui pessoa na equipe com o perfil novo e recebe a senha inicial')
await q(`update multiplica.conta set trocar_senha = false where id = $1`, [inc.conta])
const leitor = { id: C.c1, usuario: inc.conta }
const fichaLeitor = await ch(leitor, 'select multiplica.pessoa_abrir($1, $2) r', [p1])
p.ok('perfis', fichaLeitor.id === p1 && !fichaLeitor.celular && !fichaLeitor.email, 'personalizado sem ver_dados_pessoais abre a ficha sem celular e sem e-mail')
const leitorEdita = await err(leitor, `select multiplica.pessoa_acao($1, $2, 'marcar_pendente') r`, [[p1]])
p.ok('perfis', leitorEdita === 'sem_permissao', `personalizado sem editar não edita: ${leitorEdita}`)
const leitorFin = await err(leitor, 'select multiplica.gasto_listar($1) r')
p.ok('perfis', leitorFin === 'sem_permissao', `personalizado sem financeiro não abre gastos: ${leitorFin}`)
const leitorC3 = await err({ id: C.c3, usuario: inc.conta }, 'select multiplica.inicio($1) r')
p.ok('perfis', leitorC3 === 'sem_permissao', `personalizado do Partido não abre c3: ${leitorC3}`)
const leitorEquipe = await err(leitor, `select multiplica.equipe_incluir($1, 'X Y Exemplo', 'xy@example.com', $2) r`, [pfOrg])
p.ok('perfis', leitorEquipe === 'sem_permissao', `personalizado não inclui equipe: ${leitorEquipe}`)

// ---------- 5. Organização (só números) ----------
const nIni = await ch(numeros, 'select multiplica.inicio($1) r')
p.ok('só números', nIni.contexto === 'organizacao' && Array.isArray(nIni.candidaturas), 'o perfil só números abre o resumo da organização')
const nNoDado = JSON.stringify(nIni)
p.ok('só números', !/celular|"email"|\+55/.test(nNoDado), 'o resumo não traz celular nem e-mail')
for (const [sql, args, desc] of [
  ['select multiplica.inicio($1) r', [], 'abrir c2 pelo id da campanha'],
  [`select multiplica.pessoas_listar($1, $2) r`, [{ campanha: C.c2 }], 'listar pessoas de c2'],
  [`select multiplica.planilha($1, 'pessoas', $2) r`, [{ campanha: C.c2 }], 'baixar planilha de pessoas'],
]) {
  const e = await err(desc.startsWith('abrir') ? { id: C.c2, usuario: numeros.usuario } : numeros, sql, args)
  p.ok('só números', e === 'sem_permissao', `só números não pode ${desc}: ${e}`)
}
const nPlan = await ch(numeros, `select multiplica.planilha($1, 'numeros', $2) r`, [{ campanha: C.c2 }])
p.ok('só números', !!nPlan && !/celular/.test(JSON.stringify(nPlan)), 'só números baixa a planilha de números, sem celular')

// ---------- 6. A organização cria candidatura com o primeiro acesso ----------
const nova = await ch(partido, `select multiplica.organizacao_candidatura_criar($1, $2, 'Lia Nova Exemplo', 'lia.nova@example.com') r`,
  [{ nome: 'Lia Nova Exemplo', nome_urna: 'Lia Nova', cargo: 'vereador', numero: '97123', ufs: ['SP'], municipio: '3550308', slug: 'lia-nova-exemplo' }])
p.ok('organização cria candidatura', nova.conta_nova === true && !!nova.senha_inicial && !!nova.acesso, 'cria a candidatura e o primeiro Acesso total, com senha inicial')
p.ok('organização cria candidatura', !('partido_sigla' in nova) && !('numero' in nova), 'a resposta não traz partido nem número')
const ligada = (await q(`select count(*)::int n from multiplica.organizacao_campanha where campanha_id = $1 and organizacao_id = $2 and situacao = 'ativa'`, [nova.campanha_id, orgP]))[0].n
const sigla = (await q(`select partido_sigla from multiplica.campanha where id = $1`, [nova.campanha_id]))[0].partido_sigla
p.ok('organização cria candidatura', ligada === 1 && sigla === 'PEXA', 'a candidatura nasce ligada ao Partido, com o partido dele')
p.ok('organização cria candidatura', (await porConta(partido.usuario, 'select multiplica.meus_acessos() r')).some((a) => a.acesso === nova.campanha_id), 'a candidatura nova aparece em meus_acessos do Partido')
await q(`update multiplica.conta set trocar_senha = false where id = $1`, [nova.conta])
const lia = { id: nova.acesso, usuario: nova.conta }
p.ok('organização cria candidatura', (await ch(lia, 'select multiplica.inicio($1) r')).numeros !== undefined, 'o primeiro acesso da candidatura nova abre o início')
const slugRep = await err(partido, `select multiplica.organizacao_candidatura_criar($1, $2, 'Lia Nova Exemplo', 'lia.nova@example.com') r`,
  [{ nome: 'Outra Exemplo', nome_urna: 'Outra', cargo: 'vereador', ufs: ['SP'], municipio: '3550308', slug: 'lia-nova-exemplo' }])
p.ok('organização cria candidatura', slugRep === 'slug_em_uso', `slug repetido: ${slugRep}`)
const coordCria = await err(coord1, `select multiplica.organizacao_candidatura_criar($1, '{}', 'A B Exemplo', 'ab@example.com') r`)
p.ok('organização cria candidatura', coordCria === 'sem_permissao', `a coordenação de uma candidatura não cria candidatura: ${coordCria}`)
const numCria = await err(numeros, `select multiplica.organizacao_candidatura_criar($1, '{}', 'A B Exemplo', 'ab@example.com') r`)
p.ok('organização cria candidatura', numCria === 'sem_permissao', `só números não cria candidatura: ${numCria}`)

// ---------- 7. Senha nova pela equipe ----------
const coordC1Membro = await q(`select id from multiplica.membro where campanha_id = $1 and usuario <> $2 order by criado_em limit 1`, [C.c1, coord1.usuario])
const sn = await ch(coord1, 'select multiplica.equipe_senha_nova($1, $2) r', [coordC1Membro[0].id])
p.ok('senha nova pela equipe', !!sn.senha_inicial, 'a coordenação gera senha nova para pessoa da equipe')
p.ok('senha nova pela equipe', (await err(coord1, 'select multiplica.equipe_senha_nova($1, $2) r', [coord1.id])) === 'nao_pode_a_si', 'não gera para si')
p.ok('senha nova pela equipe', (await err(coord1, 'select multiplica.equipe_senha_nova($1, $2) r', [coord4.id])) === 'fora_do_escopo', 'não gera para outra campanha')

// ---------- 8. Plataforma ----------
const ini1 = (await q(`select multiplica.plataforma_iniciar('Plataforma Teste Exemplo', 'plataforma@example.com') r`))[0].r
p.ok('plataforma', !!ini1.senha_inicial, 'plataforma_iniciar cria o primeiro administrador')
const ini2 = await erroDe(db.query(`select multiplica.plataforma_iniciar('Outra Pessoa Exemplo', 'outra@example.com')`))
p.ok('plataforma', ini2 === 'plataforma_ja_iniciada', `segunda chamada recusada: ${ini2}`)
for (const papel of ['anon', 'authenticated']) {
  const pode = (await q(`select has_function_privilege($1, 'multiplica.plataforma_iniciar(text, text)', 'EXECUTE') x`, [papel]))[0].x
  const e = await erroDe(como(db, papel, null, (tx) => tx.query(`select multiplica.plataforma_iniciar('A B Exemplo', 'ab@example.com')`)))
  p.ok('plataforma', !pode && /permission denied/.test(e || ''), `${papel} não executa plataforma_iniciar`)
}
await q(`update multiplica.conta set trocar_senha = false where id = $1`, [ini1.conta])
const adm = ini1.conta
const res = await porConta(adm, 'select multiplica.plataforma_resumo() r')
const todas = [...res.organizacoes.flatMap((o) => o.candidaturas), ...res.avulsas]
const nCamp = (await q(`select count(*)::int n from multiplica.campanha`))[0].n
p.ok('plataforma', new Set(todas.map((x) => x.campanha_id)).size === nCamp, `plataforma_resumo cobre as ${nCamp} candidaturas`)
p.ok('plataforma', !/celular|"email"|partido_sigla|"numero"/.test(JSON.stringify(res)), 'o resumo não traz dado pessoal, partido nem número')
// Mesmos números de organizacao_resumo e da consulta direta.
let difOrg = 0, difDir = 0, comparados = 0
for (const [ac, nomeOrg] of [[partido, 'Partido Exemplo A'], [frente, 'Frente Exemplo']]) {
  const r = await ch(ac, 'select multiplica.organizacao_resumo($1) r')
  const daPlat = res.organizacoes.find((o) => o.nome === nomeOrg).candidaturas
  for (const cand of r.candidaturas) {
    const pl = daPlat.find((x) => x.campanha_id === cand.campanha_id)
    if (JSON.stringify(pl.numeros) !== JSON.stringify(cand.numeros)) difOrg++
    const d = (await q(`select count(*)::int total, count(*) filter (where situacao = 'confirmado')::int conf,
      count(distinct municipio_cod)::int cid from multiplica.pessoa where campanha_id = $1 and removido_em is null and papel <> 'candidato'`, [cand.campanha_id]))[0]
    const v = (k) => Number((pl.numeros.find((x) => x.chave === k) || {}).valor)
    for (const [k, val] of [['rede_total', d.total], ['confirmados', d.conf], ['pendentes', d.total - d.conf], ['cidades', d.cid]]) {
      if (pl.numeros.some((x) => x.chave === k)) { comparados++; if (v(k) !== val) difDir++ }
    }
  }
}
p.ok('plataforma: números', difOrg === 0, `plataforma_resumo igual a organizacao_resumo em todas as candidaturas do Partido e da Frente (${difOrg} diferenças)`)
console.log(`números conferidos com a consulta direta: ${comparados}`)
p.ok('plataforma: números', comparados >= 8 && difDir === 0, `${comparados} números conferidos com a consulta direta à tabela pessoa (${difDir} diferenças)`)
// Ficha só onde é membro.
const fichaPlat = await erroDe(como(db, 'anon', adm, (tx) => tx.query('select multiplica.pessoa_abrir($1, $2) r', [coord4.id, p4])))
p.ok('plataforma', fichaPlat === 'sem_permissao', `sem ser membro, a plataforma não abre ficha de c4: ${fichaPlat}`)
const fichaPlat2 = await erroDe(como(db, 'anon', adm, (tx) => tx.query('select multiplica.pessoa_abrir($1, $2) r', [C.c4, p4])))
p.ok('plataforma', fichaPlat2 === 'sem_permissao', `nem pelo id da campanha: ${fichaPlat2}`)
const pfAT4 = (await q(`select id from multiplica.perfil where campanha_id = $1 and tipo = 'acesso_total' and fixo`, [C.c4]))[0].id
const entra4 = await porConta(adm, `select multiplica.plataforma_acesso_incluir($1, 'Plataforma Teste Exemplo', 'plataforma@example.com', $2) r`, [C.c4, pfAT4])
p.ok('plataforma', !!entra4.acesso && entra4.conta_nova === false, 'a plataforma se inclui em c4 como Acesso total, sem conta nova')
const fichaMembro = await ch({ id: entra4.acesso, usuario: adm }, 'select multiplica.pessoa_abrir($1, $2) r', [p4])
p.ok('plataforma', fichaMembro.id === p4 && !!fichaMembro.celular, 'como membro de c4, a plataforma abre a ficha')
const acs = await porConta(adm, 'select multiplica.plataforma_acessos($1) r', [C.c4])
p.ok('plataforma', Array.isArray(acs) && acs.length >= 5 && !HASH.test(JSON.stringify(acs)), `plataforma_acessos de c4 lista ${acs.length} acessos, sem hash`)
const histP = await porConta(adm, `select multiplica.plataforma_historico('{}', 1) r`)
p.ok('plataforma', JSON.stringify(histP).includes('plataforma_acesso_incluir'), 'plataforma_historico mostra a inclusão')
// Só a plataforma cria organização.
const dadosOrg = { tipo: 'frente', nome: 'Frente Nova Exemplo', exibicao: 'marca', slug: 'frente-nova-exemplo' }
for (const [ac, desc] of [[partido, 'o Partido'], [coord1, 'a coordenação de c1']]) {
  const e = await errConta(ac.usuario, `select multiplica.plataforma_organizacao_criar($1, 'B C Exemplo', 'bc@example.com') r`, [dadosOrg])
  p.ok('plataforma', e === 'sem_permissao', `${desc} não cria organização: ${e}`)
}
const orgNova = await porConta(adm, `select multiplica.plataforma_organizacao_criar($1, 'Bia Costa Exemplo', 'bia.costa@example.com') r`, [dadosOrg])
p.ok('plataforma', !!orgNova.organizacao_id && !!orgNova.senha_inicial, 'a plataforma cria organização e o primeiro Acesso total')
p.ok('plataforma', (await errConta(adm, `select multiplica.plataforma_organizacao_criar($1, 'Bia Costa Exemplo', 'bia.costa@example.com') r`, [dadosOrg])) === 'slug_em_uso', 'slug de organização repetido recusado')
// Último administrador.
p.ok('plataforma', (await errConta(adm, 'select multiplica.plataforma_admin_tirar($1) r', [adm])) === 'ultimo_administrador', 'o último administrador não sai')
const adm2 = await porConta(adm, `select multiplica.plataforma_admin_incluir('Segundo Admin Exemplo', 'segundo.admin@example.com') r`)
p.ok('plataforma', !!adm2.senha_inicial, 'inclui segundo administrador, com senha inicial')
const tirou = await porConta(adm, 'select multiplica.plataforma_admin_tirar($1) r', [adm2.conta])
p.ok('plataforma', tirou.administradores === 1, 'com 2, um sai')
await q(`update multiplica.conta set trocar_senha = false where id = $1`, [adm2.conta])
const saiuVe = await errConta(adm2.conta, 'select multiplica.plataforma_resumo() r')
p.ok('plataforma', saiuVe === 'sem_permissao', `quem saiu deixa de ver o resumo: ${saiuVe}`)
const snPlat = await porConta(adm, 'select multiplica.plataforma_senha_nova($1) r', [coord1.usuario])
p.ok('plataforma', !!snPlat.senha_inicial, 'a plataforma gera senha nova para qualquer conta')
const pend = await err(coord1, 'select multiplica.inicio($1) r')
p.ok('plataforma', pend === 'sessao_invalida', `senha nova encerra as sessões da conta: ${pend}`)

// ---------- 9. Tabelas fechadas ----------
for (const t of ['conta', 'sessao', 'plataforma_admin', 'palavra_senha']) {
  const fora = []
  for (const papel of ['anon', 'authenticated']) {
    const e = await erroDe(como(db, papel, coord1.usuario, (tx) => tx.query(`select * from multiplica.${t} limit 1`)))
    if (!/permission denied/.test(e || '')) fora.push(papel)
  }
  p.ok('tabelas fechadas', fora.length === 0, `select direto em ${t} recusado para anon e authenticated`)
}
const rls = (await q(`select count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'multiplica' and c.relname in ('conta', 'sessao', 'plataforma_admin', 'palavra_senha') and c.relrowsecurity
  and not exists (select 1 from pg_policy pl where pl.polrelid = c.oid)`))[0].n
p.ok('tabelas fechadas', rls === 4, 'as 4 tabelas novas têm RLS ligado e nenhuma política')

// ---------- 10. Hash nunca em saída ----------
const comHash = saidas.filter((s) => HASH.test(JSON.stringify(s)) || /senha_hash|token_hash/.test(JSON.stringify(s))).length
p.ok('hash nunca em saída', comHash === 0, `${saidas.length} respostas desta prova sem hash (${comHash})`)

process.exit(p.imprimir('Prova 12: permissão com o login próprio') ? 1 : 0)
