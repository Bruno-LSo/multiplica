// Prova 17 (onda A5, decisão D22): nome que aparece.
// Formato aceito e recusado; nome_mostrar em cada saída que traz nome de pessoa ou de conta; busca pelos 2 nomes;
// nome_completo só nas saídas da lista e só para quem vê o dado; conta_nome_mudar; anonimização.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const anon = (sql, args, ip) => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r, ip)
const porConta = (conta, sql, args = []) => como(db, 'anon', conta, async (tx) => (await tx.query(sql, args)).rows[0].r)
const err = (a, sql, args) => erroDe(chamar(db, a, sql, args))
// Acha a chave em qualquer nível do JSON.
const temChave = (o, k) => o != null && typeof o === 'object' && (Array.isArray(o) ? o.some((x) => temChave(x, k)) : Object.entries(o).some(([c, v]) => c === k || temChave(v, k)))
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// ---------- 1. Formato (norm_nome_exibicao) ----------
const norm = async (v) => { try { return { v: (await q('select multiplica.norm_nome_exibicao($1) r', [v]))[0].r } } catch (e) { return { erro: e.message, msg: e.detail } } }
const aceitos = [
  ['Paulinha', 'Paulinha'], ['  Zé   do  Bairro ', 'Zé do Bairro'], ["D'Ávila", "D'Ávila"], ['Ana-Lu', 'Ana-Lu'],
  ['ana', 'ana'], ['MALU', 'MALU'], ['Lu', 'Lu'], ['Joana D’Arc', "Joana D'Arc"], ['Dona\tCida', 'Dona Cida'],
  ['Professora Lu da Escola Estadual Nova', 'Professora Lu da Escola Estadual Nova'], ['Çãí Ñandú', 'Çãí Ñandú'],
]
for (const [ent, esp] of aceitos) {
  const r = await norm(ent)
  p.ok('formato aceito', r.v === esp, `"${ent}" vira "${esp}" (veio ${JSON.stringify(r)})`)
}
for (const ent of ['', '   ', null]) {
  const r = await norm(ent)
  p.ok('formato vazio', r.v === null && !r.erro, `${JSON.stringify(ent)} vira nulo (veio ${JSON.stringify(r)})`)
}
const quarenta = 'A'.repeat(40)
p.ok('formato aceito', (await norm(quarenta)).v === quarenta, '40 caracteres aceitos')
for (const ent of ['A', 'A'.repeat(41), 'Ana2', 'ana@example.com', 'www.exemplo.com', 'https://exemplo.com', 'Ana!', 'Ana_Lu',
  '--', "' '", 'Ana 😀', 'Lu.', 'Rua 7', 'exemplo.com.br']) {
  const r = await norm(ent)
  p.ok('formato recusado', r.erro === 'nome_exibicao_invalido' && /deixe em branco/.test(r.msg || ''),
    `"${ent}" recusado com nome_exibicao_invalido e mensagem do que fazer (veio ${JSON.stringify(r)})`)
}
// nome_mostrar: a função única.
for (const [n, e, esp] of [['Ana Souza', null, 'Ana Souza'], ['Ana Souza', '', 'Ana Souza'], ['Ana Souza', '   ', 'Ana Souza'], ['Ana Souza', 'Aninha', 'Aninha']]) {
  const r = (await q('select multiplica.nome_mostrar($1, $2) r', [n, e]))[0].r
  p.ok('nome_mostrar', r === esp, `nome_mostrar(${n}, ${JSON.stringify(e)}) = ${esp} (veio ${r})`)
}
// O nome completo continua obrigatório, com nome e sobrenome.
const restricao = await erroDe(q(`update multiplica.pessoa set nome = 'Ana' where campanha_id = $1 and papel = 'apoiador' and id = (select id from multiplica.pessoa where campanha_id = $1 and papel = 'apoiador' limit 1)`, [camp.ana]))
p.ok('nome completo', restricao === 'nome_incompleto', `nome completo sem sobrenome segue recusado (${restricao})`)
const tamanhoTabela = await erroDe(q(`update multiplica.conta set nome_exibicao = 'X' where email = 'tesouraria.c1@example.com'`))
p.ok('formato recusado', tamanhoTabela === 'nome_exibicao_invalido', `a conta também passa pela regra (${tamanhoTabela})`)

// ---------- 2. Entradas ----------
const coord = await acessoDe(db, 'coordenacao.c1@example.com')
const lid = await acessoDe(db, 'lideranca1.c1@example.com')
const slugC1 = 'ana-ribeiro-exemplo'
const cad = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [slugC1, { nome: 'Gertrudes Valadares Nunes', nome_exibicao: '  Tia   Gê ',
  celular: '11900088801', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }])
const novaP = (await q(`select id, nome, nome_exibicao, nome_busca from multiplica.pessoa where campanha_id = $1 and celular_e164 = '+5511900088801'`, [camp.ana]))[0]
p.ok('entrada', cad.ok && cad.nome === 'Tia Gê' && novaP.nome === 'Gertrudes Valadares Nunes' && novaP.nome_exibicao === 'Tia Gê',
  `convite_cadastrar grava o nome de exibição normalizado e devolve nome = nome que aparece (${JSON.stringify(cad)})`)
p.ok('busca', novaP.nome_busca === 'gertrudes valadares nunes | tia ge', `nome_busca guarda os 2 nomes (${novaP.nome_busca})`)
const cadRuim = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [slugC1, { nome: 'Gertrudes Outra Pessoa', nome_exibicao: 'Tia@Gê',
  celular: '11900088802', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }])
p.ok('entrada', cadRuim.ok === false && cadRuim.erro === 'nome_exibicao_invalido', `convite_cadastrar recusa nome de exibição fora da regra (${cadRuim.erro})`)
const cadSemNome = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [slugC1, { nome: 'Gertrudes', nome_exibicao: 'Tia Gê',
  celular: '11900088803', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }])
p.ok('entrada', cadSemNome.erro === 'nome_incompleto', `o nome de exibição não substitui o nome completo (${cadSemNome.erro})`)
// D13: o link de quem já está só volta com o primeiro nome do nome completo.
const d13a = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [slugC1, { nome: 'Tia Gê', celular: '11900088801', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }])
const d13b = await anon(`select multiplica.convite_cadastrar($1, $2) r`, [slugC1, { nome: 'Gertrudes Qualquer', celular: '11900088801', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }])
p.ok('D13', d13a.erro === 'celular_ja_na_rede' && d13a.link === undefined && d13b.link === cad.slug,
  'celular repetido: o nome de exibição não devolve o link; o primeiro nome do nome completo devolve')

// pessoa_acao nome_exibicao: a função que já edita a pessoa.
const alvo = (await q(`select id, nome from multiplica.pessoa where campanha_id = $1 and papel = 'apoiador' and nome_exibicao is null and removido_em is null order by seq limit 2`, [camp.ana]))
const muda = await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[alvo[0].id], 'nome_exibicao', { nome_exibicao: ' Biju ' }])
const gravado = (await q(`select nome_exibicao from multiplica.pessoa where id = $1`, [alvo[0].id]))[0].nome_exibicao
p.ok('pessoa_acao', muda.afetadas === 1 && gravado === 'Biju', `pessoa_acao nome_exibicao grava (${gravado})`)
p.ok('pessoa_acao', (await err(coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [alvo.map((x) => x.id), 'nome_exibicao', { nome_exibicao: 'Biju' }])) === 'escolha_uma', '2 pessoas de uma vez: escolha_uma')
p.ok('pessoa_acao', (await err(coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[alvo[0].id], 'nome_exibicao', { nome_exibicao: 'B1ju' }])) === 'nome_exibicao_invalido', 'fora da regra: nome_exibicao_invalido')
p.ok('pessoa_acao', (await err(coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[alvo[0].id], 'nome_exibicao', {}])) === 'nome_exibicao_invalido', 'sem a chave: nome_exibicao_invalido')
p.ok('pessoa_acao', (await err(lid, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[alvo[0].id], 'nome_exibicao', { nome_exibicao: 'Biju' }])) !== null, 'a liderança não muda nome de quem está fora da rede dela')
const limpa = await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[alvo[0].id], 'nome_exibicao', { nome_exibicao: '' }])
const ficha0 = await chamar(db, coord, 'select multiplica.pessoa_abrir($1, $2) r', [alvo[0].id])
p.ok('pessoa_acao', limpa.afetadas === 1 && ficha0.nome === alvo[0].nome && ficha0.nome_exibicao === undefined, 'vazio volta ao nome completo')

// ---------- 3. nome_mostrar em cada saída ----------
// P: pessoa de c1 com nome de exibição (exemplo) e com indicações diretas.
const P = (await q(`select p.id, p.nome, p.nome_exibicao, p.celular_e164, p.indicado_por, (select slug from multiplica.link where dono_pessoa = p.id and tipo = 'pessoal') slug,
  (select f.id from multiplica.pessoa f where f.indicado_por = p.id and f.removido_em is null order by f.seq limit 1) filha
  from multiplica.pessoa p where p.campanha_id = $1 and p.nome_exibicao is not null and p.removido_em is null
   and exists (select 1 from multiplica.pessoa f where f.indicado_por = p.id and f.removido_em is null) order by p.seq limit 1`, [camp.ana]))[0]
const varridas = []
const confere = (funcao, cond, desc) => { varridas.push(funcao); p.ok('nome_mostrar nas saídas', cond, `${funcao}: ${desc}`) }
const lista = await chamar(db, coord, 'select multiplica.pessoas_listar($1, $2, 1) r', [{ sub_rede_de: P.indicado_por, texto: P.nome }])
const linhaP = lista.linhas.find((l) => l.id === P.id)
confere('pessoas_listar', linhaP?.nome === P.nome_exibicao && !temChave(lista, 'nome_completo'), `linha de P traz o nome de exibição e nenhuma linha traz nome_completo`)
const fichaP = await chamar(db, coord, 'select multiplica.pessoa_abrir($1, $2) r', [P.id])
confere('pessoa_abrir', fichaP.nome === P.nome_exibicao && fichaP.nome_completo === P.nome && fichaP.nome_exibicao === P.nome_exibicao, 'nome, nome_completo e nome_exibicao na ficha')
const fichaFilha = await chamar(db, coord, 'select multiplica.pessoa_abrir($1, $2) r', [P.filha])
confere('pessoa_abrir (indicado_por_nome e trilha)', fichaFilha.indicado_por_nome === P.nome_exibicao && fichaFilha.trilha.some((t) => t.id === P.id && t.nome === P.nome_exibicao),
  'quem indicou e a trilha da filha mostram o nome de exibição de P')
const redeP = await chamar(db, coord, 'select multiplica.rede_abrir($1, $2) r', [P.id])
const redeFilha = await chamar(db, coord, 'select multiplica.rede_abrir($1, $2) r', [P.filha])
const redePai = await chamar(db, coord, 'select multiplica.rede_abrir($1, $2) r', [P.indicado_por])
confere('rede_abrir', redeP.pessoa.nome === P.nome_exibicao && redeFilha.trilha.some((t) => t.id === P.id && t.nome === P.nome_exibicao)
  && redePai.diretas.some((d) => d.id === P.id && d.nome === P.nome_exibicao) && !temChave([redeP, redeFilha, redePai], 'nome_completo'), 'pessoa, trilha e diretas; sem nome_completo')
const conv = await anon(`select multiplica.convite_abrir($1) r`, [P.slug])
const semExib = (await q(`select p.nome, l.slug from multiplica.pessoa p join multiplica.link l on l.dono_pessoa = p.id and l.tipo = 'pessoal'
  where p.campanha_id = $1 and p.nome_exibicao is null and p.papel = 'apoiador' and p.removido_em is null order by p.seq limit 1`, [camp.ana]))[0]
const conv2 = await anon(`select multiplica.convite_abrir($1) r`, [semExib.slug])
confere('convite_abrir', conv.quem_chamou === P.nome_exibicao && conv2.quem_chamou === semExib.nome.split(' ')[0], `quem_chamou = nome de exibição (${conv.quem_chamou}); sem ele, o primeiro nome (${conv2.quem_chamou})`)
confere('convite_cadastrar', cad.nome === 'Tia Gê', 'a resposta traz o nome que aparece')
const ini = await chamar(db, coord, 'select multiplica.inicio($1) r')
confere('inicio (ultimas)', ini.ultimas.some((u) => u.nome === 'Tia Gê') && !temChave(ini, 'nome_completo'), 'quem entrou agora aparece pelo nome de exibição; sem nome_completo')
const fonte = ini.fontes[0]
await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[fonte.pessoa_id], 'nome_exibicao', { nome_exibicao: 'Fonte Forte' }])
const ini2 = await chamar(db, coord, 'select multiplica.inicio($1) r')
confere('inicio (fontes)', ini2.fontes.find((f) => f.pessoa_id === fonte.pessoa_id)?.nome === 'Fonte Forte', 'a fonte aparece pelo nome de exibição')
const plan = await chamar(db, coord, `select multiplica.planilha($1, 'pessoas', $2) r`, [{ sub_rede_de: P.indicado_por }])
const planP = plan.linhas.find((l) => l.id === P.id)
confere('planilha pessoas', planP?.nome === P.nome_exibicao && planP?.nome_completo === P.nome && plan.linhas.every((l) => 'nome_completo' in l), 'coluna nome_completo ao lado de nome')
const baixar = await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3) r', [[P.id], 'baixar_planilha'])
confere('pessoa_acao baixar_planilha', baixar.linhas[0].nome === P.nome_exibicao, 'linha pelo nome de exibição')
// Equipe, conta e histórico: a conta coordenacao.c1 tem o nome de exibição "Coordenação Ana" no exemplo.
const contaCoord = (await q(`select nome, nome_exibicao from multiplica.conta where id = $1`, [coord.usuario]))[0]
const lidPessoa = (await q(`select pessoa_id from multiplica.membro where id = $1`, [lid.id]))[0].pessoa_id
await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[lidPessoa], 'nome_exibicao', { nome_exibicao: 'Líder da Leste' }])
const eq = await chamar(db, coord, 'select multiplica.equipe_listar($1) r')
const eqCoord = eq.find((m) => m.conta === coord.usuario)
confere('equipe_listar', eqCoord.nome === 'Coordenação Ana' && eqCoord.nome_completo === contaCoord.nome && eq.find((m) => m.id === lid.id).pessoa === 'Líder da Leste',
  'nome da conta, nome_completo e o nó ligado pelo nome de exibição')
const planEq = await chamar(db, coord, `select multiplica.planilha($1, 'equipe') r`)
confere('planilha equipe', planEq.linhas.find((m) => m.conta === coord.usuario)?.nome_completo === contaCoord.nome && planEq.linhas.every((l) => 'nome_completo' in l), 'coluna nome_completo')
const minha = await porConta(coord.usuario, 'select multiplica.conta_minha() r')
confere('conta_minha', minha.nome === 'Coordenação Ana' && minha.nome_completo === contaCoord.nome && minha.nome_exibicao === 'Coordenação Ana', 'nome, nome_completo e nome_exibicao')
const hist = await chamar(db, coord, 'select multiplica.historico_listar($1) r')
confere('historico_listar', hist.linhas.length > 0 && hist.linhas.filter((l) => l.quem === 'coordenacao.c1@example.com').every((l) => l.nome === 'Coordenação Ana'), 'as linhas mostram quem fez pelo nome de exibição')
const metaG = await chamar(db, coord, 'select multiplica.meta_listar($1) r')
confere('meta_listar', metaG.some((m) => m.alvo_tipo === 'pessoa' && m.alvo_nome === 'Líder da Leste'), 'meta de pessoa pelo nome de exibição')
const donoFesta = (await q(`select dono_pessoa from multiplica.link where slug = 'festa-do-peao-c1'`))[0].dono_pessoa
await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[donoFesta], 'nome_exibicao', { nome_exibicao: 'Dono da Festa' }])
const links = await chamar(db, coord, 'select multiplica.link_listar($1) r')
confere('link_listar', links.find((l) => l.slug === 'festa-do-peao-c1')?.dono_nome === 'Dono da Festa' && !temChave(links, 'nome_completo'), 'dono do link pelo nome de exibição')
const gPessoa = (await q(`select pessoa_id from multiplica.gasto where campanha_id = $1 order by id limit 1`, [camp.ana]))[0].pessoa_id
await chamar(db, coord, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[gPessoa], 'nome_exibicao', { nome_exibicao: 'Fornecedora Lu' }])
const gastos = await chamar(db, coord, 'select multiplica.gasto_listar($1) r')
confere('gasto_listar', gastos.gastos.filter((g) => g.pessoa_id === gPessoa).every((g) => g.pessoa === 'Fornecedora Lu'), 'pessoa do gasto pelo nome de exibição')
// entrar: senha conhecida, gravada direto, só neste banco de teste.
await q(`update multiplica.conta set senha_hash = extensions.crypt('senha de teste 2026', extensions.gen_salt('bf', 4)), trocar_senha = false where id = $1`, [lid.usuario])
const ent = await anon(`select multiplica.entrar('lideranca1.c1@example.com', 'senha de teste 2026') r`, [], '198.18.7.1')
confere('entrar', ent.ok && ent.nome === 'Paulinha da Leste', `nome da conta pelo nome de exibição (${ent.nome})`)
// Plataforma: acessos e histórico.
const pi = (await q(`select multiplica.plataforma_iniciar('Plataforma Nome Exemplo', 'plataforma.nome@example.com') r`))[0].r
await q(`update multiplica.conta set trocar_senha = false, nome_exibicao = 'Bruno da Plataforma' where id = $1`, [pi.conta])
const acs = await porConta(pi.conta, 'select multiplica.plataforma_acessos($1) r', [camp.ana])
const admins = await porConta(pi.conta, 'select multiplica.plataforma_acessos() r')
confere('plataforma_acessos', acs.find((a) => a.conta === coord.usuario)?.nome === 'Coordenação Ana' && acs.find((a) => a.conta === coord.usuario)?.nome_completo === contaCoord.nome
  && admins[0].nome === 'Bruno da Plataforma' && admins[0].nome_completo === 'Plataforma Nome Exemplo', 'acessos e administradores com nome e nome_completo')
await porConta(pi.conta, 'select multiplica.plataforma_candidatura_mudar($1, $2) r', [camp.diego, { nome_urna: 'Diego F.' }])
const ph = await porConta(pi.conta, 'select multiplica.plataforma_historico($1) r', [{ acao: 'plataforma_candidatura_mudar' }])
confere('plataforma_historico', ph.linhas.length === 1 && ph.linhas[0].nome === 'Bruno da Plataforma', 'quem fez pelo nome de exibição')
// Titular: pedido de exclusão de Tia Gê.
await anon(`select multiplica.titular_pedir($1, 'BR', '11900088801', 'excluir') r`, [cad.slug], '198.18.7.2')
const tit = await chamar(db, coord, 'select multiplica.titular_listar($1) r')
const titG = tit.linhas.find((l) => l.pessoa_id === novaP.id)
confere('titular_listar', titG?.nome === 'Tia Gê' && titG?.nome_completo === 'Gertrudes Valadares Nunes', 'nome e nome_completo do titular')
console.log(`funções varridas com nome_mostrar: ${[...new Set(varridas.map((v) => v.split(' ')[0]))].length} (${[...new Set(varridas.map((v) => v.split(' ')[0]))].join(', ')})`)

// ---------- 4. nome_completo só para quem pode ----------
const pfSem = await chamar(db, coord, 'select multiplica.perfil_criar($1, $2) r', [{ nome: 'Contato sem dados', ver_dados_pessoais: false, editar: false, financeiro: false, destinos: ['inicio', 'pessoas'] }])
const inc = await chamar(db, coord, `select multiplica.equipe_incluir($1, 'Contato Sem Dados Exemplo', 'contato.semdados@example.com', $2, null, null) r`, [pfSem])
await q(`update multiplica.conta set trocar_senha = false where id = $1`, [inc.conta])
const semDados = { id: inc.acesso, usuario: inc.conta }
const fichaSem = await chamar(db, semDados, 'select multiplica.pessoa_abrir($1, $2) r', [P.id])
p.ok('nome_completo só para quem pode', fichaSem.nome === undefined && fichaSem.nome_completo === undefined && fichaSem.nome_exibicao === undefined, 'perfil sem dado pessoal: a ficha não traz nenhum nome')
const planSem = await chamar(db, semDados, `select multiplica.planilha($1, 'pessoas', $2) r`, [{ sub_rede_de: P.indicado_por }])
p.ok('nome_completo só para quem pode', planSem.linhas.length > 0 && !temChave(planSem, 'nome_completo') && !temChave(planSem, 'nome'), 'perfil sem dado pessoal: a planilha não traz nome nem nome_completo')
const lidFora = await err(lid, 'select multiplica.pessoa_abrir($1, $2) r', [P.id])
const lidRaiz = (await q(`select caminho::text c from multiplica.pessoa where id = $1`, [lidPessoa]))[0].c
const pFora = !(await q(`select (caminho operator(extensions.<@) $2::extensions.ltree) d from multiplica.pessoa where id = $1`, [P.id, lidRaiz]))[0].d
const planLid = await chamar(db, lid, `select multiplica.planilha($1, 'pessoas') r`)
p.ok('nome_completo só para quem pode', pFora && lidFora === 'fora_do_escopo' && !planLid.linhas.some((l) => l.id === P.id),
  `a liderança não abre a ficha de P, fora da rede dela (${lidFora}), e a planilha dela não traz P`)
p.ok('nome_completo só para quem pode', planLid.linhas.every((l) => l.nome_completo !== undefined), 'na própria rede, a liderança recebe nome_completo (ela vê a ficha dessa rede)')
const lidTit = await err(lid, 'select multiplica.titular_listar($1) r')
const lidEq = await err(lid, 'select multiplica.equipe_listar($1) r')
p.ok('nome_completo só para quem pode', lidTit === 'sem_permissao' && lidEq === 'sem_permissao', 'a liderança não lista titulares nem equipe')
const plataformaFicha = await erroDe(porConta(pi.conta, 'select multiplica.pessoa_abrir($1, $2) r', [camp.ana, P.id]))
p.ok('nome_completo só para quem pode', plataformaFicha === 'sem_permissao', `a plataforma sem ser membro não abre a ficha (${plataformaFicha})`)

// ---------- 5. Busca pelos 2 nomes ----------
const busca = async (texto) => (await chamar(db, coord, 'select multiplica.pessoas_listar($1, $2, 1) r', [{ texto }]))
const segundaConta = async (texto) => {
  const t = semAcento(texto)
  const r = await q(`select nome, nome_exibicao from multiplica.pessoa where campanha_id = $1 and removido_em is null`, [camp.ana])
  return r.filter((x) => semAcento(x.nome).includes(t) || (x.nome_exibicao && semAcento(x.nome_exibicao).includes(t))).length
}
for (const texto of ['Paulinha', 'ze do bairro', 'Tia Gê', 'gertrudes', 'Dona Cida', 'Seu Jorge']) {
  const b = await busca(texto)
  const js = await segundaConta(texto)
  p.ok('busca', b.total === js && b.total > 0, `"${texto}": lista ${b.total} = conta em JavaScript ${js}`)
}
const bTia = await busca('tia ge')
const bGer = await busca('Valadares')
p.ok('busca', bTia.linhas.some((l) => l.id === novaP.id) && bGer.linhas.some((l) => l.id === novaP.id), 'a mesma pessoa sai pelo nome de exibição e pelo nome completo')

// ---------- 6. conta_nome_mudar ----------
const mudou = await porConta(lid.usuario, 'select multiplica.conta_nome_mudar($1) r', ['  Paulinha   Leste '])
p.ok('conta_nome_mudar', mudou.nome === 'Paulinha Leste' && mudou.nome_exibicao === 'Paulinha Leste', 'grava normalizado e devolve conta_minha')
const voltou = await porConta(lid.usuario, 'select multiplica.conta_nome_mudar($1) r', [''])
const contaLid = (await q(`select nome from multiplica.conta where id = $1`, [lid.usuario]))[0].nome
p.ok('conta_nome_mudar', voltou.nome === contaLid && voltou.nome_exibicao === null, 'vazio volta ao nome completo')
p.ok('conta_nome_mudar', (await erroDe(porConta(lid.usuario, 'select multiplica.conta_nome_mudar($1) r', ['Paulinha 2']))) === 'nome_exibicao_invalido', 'fora da regra: nome_exibicao_invalido')
const audNome = await q(`select detalhe from multiplica.auditoria where acao = 'conta_nome_mudar' and conta_id = $1 order by id`, [lid.usuario])
p.ok('conta_nome_mudar', audNome.length === 2 && audNome[0].detalhe.depois === 'Paulinha Leste' && audNome[1].detalhe.antes === 'Paulinha Leste' && audNome[1].detalhe.depois === null,
  `2 linhas no histórico com o antes e o depois (${audNome.length})`)
p.ok('conta_nome_mudar', (await erroDe(como(db, 'anon', null, (tx) => tx.query(`select multiplica.conta_nome_mudar('Zé') r`)))) === 'sessao_invalida', 'sem sessão: sessao_invalida')
await q(`update multiplica.conta set trocar_senha = true where id = $1`, [inc.conta])
p.ok('conta_nome_mudar', (await erroDe(porConta(inc.conta, `select multiplica.conta_nome_mudar('Zé') r`))) === 'trocar_senha', 'com a senha inicial pendente: trocar_senha, como as outras')
// Contas novas nascem sem nome de exibição.
p.ok('conta nova', (await q(`select nome_exibicao from multiplica.conta where id = $1`, [inc.conta]))[0].nome_exibicao === null, 'equipe_incluir: a conta nasce sem nome de exibição')

// ---------- 7. Anonimização ----------
const pedido = tit.linhas.find((l) => l.pessoa_id === novaP.id).pedido
await chamar(db, coord, 'select multiplica.titular_atender($1, $2) r', [pedido])
const anonim = (await q(`select nome, nome_exibicao, nome_busca from multiplica.pessoa where id = $1`, [novaP.id]))[0]
p.ok('anonimização', anonim.nome === 'Pessoa removida' && anonim.nome_exibicao === null && anonim.nome_busca === 'pessoa removida', `nome de exibição apagado (${JSON.stringify(anonim)})`)
p.ok('anonimização', (await busca('Tia Gê')).total === 0 && (await busca('gertrudes')).total === 0, 'a busca não acha mais pelos 2 nomes')
p.ok('anonimização', (await erroDe(q(`update multiplica.pessoa set nome_exibicao = 'Tia Gê' where id = $1`, [novaP.id]))) === null
  && (await q(`select nome_exibicao from multiplica.pessoa where id = $1`, [novaP.id]))[0].nome_exibicao === null, 'pessoa anonimizada não recebe nome de exibição de novo')

process.exit(p.imprimir('Prova 17: nome que aparece') ? 1 : 0)
