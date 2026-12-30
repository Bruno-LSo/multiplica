// Prova 18 (onda A5, decisões D21 e D23): a organização escolhe aparecer ou não; a organização e a plataforma mudam
// partido, cargo, UF, município e número da candidatura; permissão das funções novas.
// Exemplo: Partido Exemplo A (marca) sobre c1 e c2; Frente Exemplo (responsável) sobre c2 e c3;
// Partido Exemplo B e Frente Discreta Exemplo (as 2 com nada) sobre c3; c4 sem organização.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))
const org = Object.fromEntries((await q(`select slug, id from multiplica.organizacao`)).map((r) => [r.slug, r.id]))
const anon = (sql, args, ip = '198.18.8.1') => como(db, 'anon', null, async (tx) => (await tx.query(sql, args)).rows[0].r, ip)
const porConta = (conta, sql, args = []) => como(db, 'anon', conta, async (tx) => (await tx.query(sql, args)).rows[0].r)
const err = (a, sql, args) => erroDe(chamar(db, a, sql, args))
const saidaOuErro = async (prom) => { try { return await prom } catch (e) { return { erro: e.message } } }
const exib = async (slug) => (await q(`select exibicao from multiplica.organizacao where slug = $1`, [slug]))[0].exibicao
const pi = (await q(`select multiplica.plataforma_iniciar('Plataforma Exibicao Exemplo', 'plataforma.exib@example.com') r`))[0].r
await q(`update multiplica.conta set trocar_senha = false where id = $1`, [pi.conta])

// ---------- 1. Criação pela plataforma ----------
const criar = (d, email) => erroDe(porConta(pi.conta, `select multiplica.plataforma_organizacao_criar($1, 'Admin Org Exemplo', $2) r`, [d, email]))
await criar({ tipo: 'frente', nome: 'Frente Nova Exemplo', slug: 'frente-nova-exemplo' }, 'adm.fn@example.com')
await criar({ tipo: 'partido', nome: 'Partido Novo Exemplo', partido_sigla: 'PEXC', slug: 'partido-novo-exemplo' }, 'adm.pn@example.com')
await criar({ tipo: 'partido', nome: 'Partido Discreto Exemplo', partido_sigla: 'PEXC', exibicao: 'nada', slug: 'partido-discreto-exemplo' }, 'adm.pd@example.com')
await criar({ tipo: 'frente', nome: 'Frente Marca Exemplo', exibicao: 'marca', slug: 'frente-marca-exemplo' }, 'adm.fm@example.com')
const pResp = await criar({ tipo: 'partido', nome: 'Partido Resp Exemplo', partido_sigla: 'PEXC', exibicao: 'responsavel', responsavel_nome: 'Fulano de Tal', slug: 'partido-resp-exemplo' }, 'adm.pr@example.com')
p.ok('criação', (await exib('frente-nova-exemplo')) === 'nada', 'Frente sem exibição informada nasce com nada')
p.ok('criação', (await exib('partido-novo-exemplo')) === 'marca', 'Partido sem exibição informada nasce com a marca')
p.ok('criação', (await exib('partido-discreto-exemplo')) === 'nada', 'Partido criado com nada fica com nada')
p.ok('criação', (await exib('frente-marca-exemplo')) === 'marca', 'Frente criada com a marca fica com a marca')
p.ok('criação', pResp === 'dados_invalidos' && !(await q(`select 1 from multiplica.organizacao where slug = 'partido-resp-exemplo'`)).length, `Partido com o responsável é recusado (${pResp})`)

// ---------- 2. Quem escolhe: só o Acesso total da organização ----------
const partA = await acessoDe(db, 'partido-admin@example.com')
const frenteAdm = await acessoDe(db, 'frente-admin@example.com')
const frenteNum = await acessoDe(db, 'frente-numeros@example.com')
const partB = await acessoDe(db, 'partido-b-admin@example.com')
const discreta = await acessoDe(db, 'frente-discreta-admin@example.com')
const coord1 = await acessoDe(db, 'coordenacao.c1@example.com')
const lid1 = await acessoDe(db, 'lideranca1.c1@example.com')
const coord3 = await acessoDe(db, 'coordenacao.c3@example.com')
const lid3 = await acessoDe(db, 'lideranca1.c3@example.com')
const coord4 = await acessoDe(db, 'coordenacao.c4@example.com')
const aj = (a, d) => chamar(db, a, 'select multiplica.organizacao_ajustar($1, $2) r', [d])
const ajNada = await aj(partA, { exibicao: 'nada' })
p.ok('escolha', ajNada.organizacao === null && (await exib('partido-exemplo-a')) === 'nada', 'o Partido escolhe nada: a prévia não traz a organização')
const ajMarca = await aj(partA, { exibicao: 'marca' })
p.ok('escolha', ajMarca.organizacao?.nome === 'Partido Exemplo A' && (await exib('partido-exemplo-a')) === 'marca', 'o Partido volta para a marca')
p.ok('escolha', (await err(partA, 'select multiplica.organizacao_ajustar($1, $2) r', [{ exibicao: 'responsavel' }])) === 'partido_exibe_marca', 'o Partido não usa o responsável')
p.ok('escolha', (await err(frenteAdm, 'select multiplica.organizacao_ajustar($1, $2) r', [{ exibicao: 'tudo' }])) === 'exibicao_invalida', 'exibição fora da lista: exibicao_invalida')
for (const [quem, a] of [['Liderança de c1', lid1], ['Acesso total da campanha c1', coord1], ['Organização (só números) da Frente', frenteNum]]) {
  const e = await err(a, 'select multiplica.organizacao_ajustar($1, $2) r', [{ exibicao: 'marca' }])
  p.ok('escolha', e === 'sem_permissao', `${quem} não muda a exibição (${e})`)
}
// A Frente pela candidatura (acesso = id da campanha) também não muda a exibição.
p.ok('escolha', (await err({ id: camp.carla, usuario: discreta.usuario }, 'select multiplica.organizacao_ajustar($1, $2) r', [{ exibicao: 'marca' }])) === 'sem_permissao', 'pela candidatura, nem o Acesso total da organização muda a exibição')
p.ok('escolha', (await exib('frente-discreta-exemplo')) === 'nada' && (await exib('frente-exemplo')) === 'responsavel', 'nenhuma recusa mudou a exibição')

// ---------- 3. Com nada, nenhuma saída de candidatura ou pública traz a organização ----------
const nadas = await q(`select o.nome, o.marca_nome, o.marca_logo, o.slug, pt.nome as partido_nome from multiplica.organizacao o
  left join multiplica.partido pt on pt.sigla = o.partido_sigla where o.slug in ('partido-exemplo-b', 'frente-discreta-exemplo')`)
// Detector: marca, logo e nome da organização. O nome do Partido B é igual ao nome do partido PEXB, que continua na
// candidatura (item 12); por isso, para o Partido, o detector procura a marca e o logo, não o nome.
const alvos = nadas.flatMap((o) => [o.marca_nome, o.marca_logo, ...(o.nome !== o.partido_nome ? [o.nome] : [])])
const orgNoJson = (s) => { const t = JSON.stringify(s ?? null).toLowerCase(); return alvos.filter((a) => t.includes(a.toLowerCase())) }
const saidas = []
const guardar = (nome, s) => saidas.push([nome, s])
const pessoa3 = (await q(`select p.id, p.celular_e164, l.slug from multiplica.pessoa p join multiplica.link l on l.dono_pessoa = p.id and l.tipo = 'pessoal'
  where p.campanha_id = $1 and p.papel = 'apoiador' and p.removido_em is null order by p.seq limit 1`, [camp.carla]))[0]
// Público.
for (const s of ['carla-mendes-exemplo', pessoa3.slug]) guardar(`convite_abrir ${s}`, await anon('select multiplica.convite_abrir($1) r', [s]))
const cad = await anon('select multiplica.convite_cadastrar($1, $2) r', [pessoa3.slug, { nome: 'Pessoa Discreta Teste', celular: '11900066601', municipio: '3550308', tem_16_anos: true, consentimentos: { cadastro: true } }])
if (!cad.ok) throw new Error(`cadastro recusado: ${cad.erro}`) // sem ele, as saídas seguintes não provariam nada
guardar('convite_cadastrar', cad)
guardar('convite_abrir link novo', await anon('select multiplica.convite_abrir($1) r', [cad.slug]))
for (const t of ['parar_mensagens', 'excluir', 'revogar_organizacao']) guardar(`titular_pedir ${t}`, await anon(`select multiplica.titular_pedir($1, 'BR', '11900066601', $2) r`, [cad.slug, t]))
guardar('listas_cadastro', await anon('select multiplica.listas_cadastro() r', []))
// Convite de candidatura da Frente Discreta: público e a campanha c4 que entra por ele.
await q(`insert into multiplica.link (slug, organizacao_id, tipo, rotulo) values ('convite-discreta', $1, 'candidatura', 'Convite')`, [org['frente-discreta-exemplo']])
guardar('convite_abrir convite-discreta', await anon('select multiplica.convite_abrir($1) r', ['convite-discreta']))
guardar('organizacao_campanha_incluir c4', await chamar(db, coord4, 'select multiplica.organizacao_campanha_incluir($1, $2) r', ['convite-discreta']))
// Contas da candidatura c3 (Acesso total e Liderança) e c4.
for (const [quem, a] of [['coord3', coord3], ['lid3', lid3], ['coord4', coord4]]) {
  guardar(`${quem} meus_acessos`, await porConta(a.usuario, 'select multiplica.meus_acessos() r'))
  guardar(`${quem} conta_minha`, await porConta(a.usuario, 'select multiplica.conta_minha() r'))
  for (const [nome, sql, args] of [
    ['inicio', 'select multiplica.inicio($1) r', []], ['pessoas_listar', `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`, []],
    ['pessoa_abrir', 'select multiplica.pessoa_abrir($1, $2) r', [null]], ['rede_abrir', 'select multiplica.rede_abrir($1) r', []],
    ['mapa_dados', 'select multiplica.mapa_dados($1) r', []], ['link_listar', 'select multiplica.link_listar($1) r', []],
    ['regiao_listar', 'select multiplica.regiao_listar($1) r', []], ['meta_listar', 'select multiplica.meta_listar($1) r', []],
    ['campanha_abrir', 'select multiplica.campanha_abrir($1) r', []], ['equipe_listar', 'select multiplica.equipe_listar($1) r', []],
    ['perfil_listar', 'select multiplica.perfil_listar($1) r', []], ['historico_listar', 'select multiplica.historico_listar($1) r', []],
    ['titular_listar', 'select multiplica.titular_listar($1) r', []], ['aliado_listar', 'select multiplica.aliado_listar($1) r', []],
    ['cenario_listar', 'select multiplica.cenario_listar($1) r', []], ['metricas', 'select multiplica.metricas() r', null],
    ['planilha pessoas', `select multiplica.planilha($1, 'pessoas') r`, []], ['planilha numeros', `select multiplica.planilha($1, 'numeros') r`, []],
    ['planilha links', `select multiplica.planilha($1, 'links') r`, []], ['planilha equipe', `select multiplica.planilha($1, 'equipe') r`, []],
    ['planilha historico', `select multiplica.planilha($1, 'historico') r`, []], ['planilha liderancas', `select multiplica.planilha($1, 'liderancas') r`, []],
  ]) {
    const ps = args?.[0] === null ? [(await q(`select pessoa_id from multiplica.membro where id = $1`, [a.id]))[0].pessoa_id
      || (await q(`select id from multiplica.pessoa where campanha_id = (select campanha_id from multiplica.membro where id = $1) and papel = 'candidato'`, [a.id]))[0].id] : args
    const s = ps === null ? await saidaOuErro(porConta(a.usuario, sql)) : await saidaOuErro(chamar(db, a, sql, ps))
    guardar(`${quem} ${nome}`, s)
  }
}
guardar('coord3 campanha_ajustar', await chamar(db, coord3, 'select multiplica.campanha_ajustar($1, $2) r', [{ convite_texto: 'Venha.' }]))
let limpas = 0
for (const [nome, s] of saidas) {
  const a = orgNoJson(s)
  if (!a.length) limpas++
  p.ok('nada: sem a organização', a.length === 0, `${nome}: ${a.join(', ')}`)
}
console.log(`saídas de candidatura e públicas varridas com organização em nada: ${saidas.length}; sem a organização: ${limpas}`)
const quemVe = saidas.find(([n]) => n === 'convite_abrir carla-mendes-exemplo')[1].quem_ve
p.ok('nada: o aviso continua', /a coordenação da candidatura/.test(quemVe) && /Helena Prado Siqueira/.test(quemVe), `quem_ve diz, sem o nome, que a coordenação vê (${quemVe})`)
const convDiscreta = saidas.find(([n]) => n === 'convite_abrir convite-discreta')[1]
p.ok('nada: sem a organização', convDiscreta.ok && convDiscreta.apresentacao.contexto === 'frente' && convDiscreta.apresentacao.organizacao === null, 'convite de candidatura da Frente com nada: organizacao nula')
p.ok('nada: sem a organização', saidas.find(([n]) => n === 'organizacao_campanha_incluir c4')[1].organizacao === null, 'a campanha que entra na Frente com nada não recebe o nome dela')
// Partido A com nada: c1 continua com o partido do candidato, sem a organização.
await aj(partA, { exibicao: 'nada' })
const c1conv = await anon('select multiplica.convite_abrir($1) r', ['ana-ribeiro-exemplo'])
p.ok('Partido com nada', c1conv.apresentacao.candidatura.partido?.sigla === 'PEXA' && c1conv.apresentacao.candidatura.numero === '9701', 'o partido e o número do candidato continuam na candidatura')
p.ok('Partido com nada', !c1conv.quem_ve.includes('Partido Exemplo A') && c1conv.quem_ve.includes('a coordenação da candidatura'), `quem_ve sem a marca do Partido (${c1conv.quem_ve})`)
const c1ini = await chamar(db, coord1, 'select multiplica.inicio($1) r')
p.ok('Partido com nada', c1ini.candidatura.partido?.sigla === 'PEXA' && !JSON.stringify(c1ini).includes('logo'), 'inicio de c1: partido do candidato, sem marca nem logo')
const c1partido = await chamar(db, { id: camp.ana, usuario: partA.usuario }, 'select multiplica.campanha_abrir($1) r')
p.ok('Partido com nada', c1partido.candidatura.partido?.sigla === 'PEXA', 'o Partido abre c1 e vê o partido')
await aj(partA, { exibicao: 'marca' })
const c1marca = await anon('select multiplica.convite_abrir($1) r', ['ana-ribeiro-exemplo'])
p.ok('Partido com nada', c1marca.quem_ve.includes('Partido Exemplo A'), 'contraprova: com a marca, quem_ve mostra o Partido')
// Membro da organização e plataforma veem o nome.
const resB = await chamar(db, partB, 'select multiplica.organizacao_resumo($1) r')
const resD = await chamar(db, discreta, 'select multiplica.organizacao_resumo($1) r')
p.ok('membro vê', resB.organizacao_nome === 'Partido Exemplo B' && resB.exibicao === 'nada' && resB.organizacao.organizacao === null, 'Partido B: organizacao_resumo traz o nome e a escolha')
p.ok('membro vê', resD.organizacao_nome === 'Frente Discreta Exemplo' && resD.exibicao === 'nada', 'Frente Discreta: organizacao_resumo traz o nome e a escolha')
const maD = await porConta(discreta.usuario, 'select multiplica.meus_acessos() r')
p.ok('membro vê', maD.some((x) => x.organizacao_id === org['frente-discreta-exemplo'] && x.nome === 'Frente Discreta Exemplo')
  && maD.some((x) => x.via_organizacao === org['frente-discreta-exemplo'] && x.organizacao === 'Frente Discreta Exemplo'), 'meus_acessos do membro traz o nome da organização')
const pr = await porConta(pi.conta, 'select multiplica.plataforma_resumo() r')
p.ok('plataforma vê', ['Partido Exemplo B', 'Frente Discreta Exemplo'].every((n) => pr.organizacoes.some((o) => o.nome === n)), 'plataforma_resumo traz o nome das 2 organizações com nada')
// Frente com nada, pela candidatura: sem partido nem número.
const numerosUrna = (await q(`select numero from multiplica.campanha where numero is not null`)).map((r) => r.numero)
const partidos = await q(`select sigla, nome from multiplica.partido`)
const partidoNoJson = (obj) => {
  const txt = JSON.stringify(obj); const ach = []
  for (const pt of partidos) { if (new RegExp(`(^|[^A-Za-z0-9])${pt.sigla}([^A-Za-z0-9]|$)`).test(txt)) ach.push(pt.sigla); if (txt.toLowerCase().includes(pt.nome.toLowerCase())) ach.push(pt.nome) }
  const ver = (v) => { if (v == null) return; if (typeof v === 'string' && numerosUrna.includes(v)) ach.push('número ' + v); else if (Array.isArray(v)) v.forEach(ver); else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (/partido|sigla|^numero$/i.test(k) && x != null) ach.push('chave ' + k); ver(x) } }
  ver(obj); return ach
}
const viaD = { id: camp.carla, usuario: discreta.usuario }
for (const [nome, sql] of [['inicio', 'select multiplica.inicio($1) r'], ['campanha_abrir', 'select multiplica.campanha_abrir($1) r'],
  ['pessoas_listar', `select multiplica.pessoas_listar($1, '{}'::jsonb, 1) r`], ['planilha pessoas', `select multiplica.planilha($1, 'pessoas') r`],
  ['historico_listar', 'select multiplica.historico_listar($1) r']]) {
  const a = partidoNoJson(await chamar(db, viaD, sql))
  p.ok('Frente com nada: sem partido', a.length === 0, `${nome} de c3 pela Frente Discreta: ${a.join(', ')}`)
}

// ---------- 4. Dados da candidatura mudados pela organização ----------
const ocAj = (a, c, d) => chamar(db, a, 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [c, d])
const ocErr = (a, c, d) => err(a, 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [c, d])
const campanha = async (id) => (await q(`select partido_sigla, cargo, ufs, municipio_cod, numero from multiplica.campanha where id = $1`, [id]))[0]
const c1antes = await campanha(camp.ana)
const r1 = await ocAj(partA, camp.ana, { numero: ' 9702 ' })
p.ok('ajuste pela organização', r1.dados.numero === '9702' && (await campanha(camp.ana)).numero === '9702' && r1.candidatura.numero === '9702', 'o Partido muda o número de c1')
const aud1 = await q(`select detalhe, organizacao_id from multiplica.auditoria where acao = 'organizacao_candidatura_ajustar' and campanha_id = $1`, [camp.ana])
p.ok('ajuste pela organização', aud1.length === 1 && aud1[0].detalhe.antes.numero === '9701' && aud1[0].detalhe.depois.numero === '9702' && aud1[0].organizacao_id === org['partido-exemplo-a'],
  'o histórico da candidatura guarda o antes e o depois, em nome da organização')
const r2 = await ocAj(partA, camp.ana, { cargo: 'vereador', municipio: '3550308' })
p.ok('ajuste pela organização', r2.dados.cargo === 'vereador' && r2.dados.municipio === '3550308', 'cargo de município com o município')
await ocAj(partA, camp.ana, { cargo: c1antes.cargo, municipio: null })
for (const [d, cod, desc] of [
  [{ partido_sigla: 'PEXB' }, 'partido_diferente', 'outro partido no Partido'], [{ partido_sigla: 'XXXX' }, 'partido_invalido', 'partido fora da lista'],
  [{ numero: 'abc' }, 'dados_invalidos', 'número com letra'], [{ numero: '123456' }, 'dados_invalidos', 'número com 6 dígitos'],
  [{ cargo: 'imperador' }, 'dados_invalidos', 'cargo fora da lista'], [{ ufs: ['ZZ'] }, 'campanha_uf_invalida', 'UF inválida'],
  [{ cargo: 'vereador' }, 'campanha_sem_municipio', 'cargo de município sem município'], [{ ufs: 'SP' }, 'dados_invalidos', 'UFs fora de lista'],
  [{ nome_urna: 'Outro' }, 'campo_nao_editavel', 'chave fora da lista'], [{ municipio: '9999999' }, 'dados_invalidos', 'município inexistente'],
]) {
  const e = await ocErr(partA, camp.ana, d)
  p.ok('ajuste: recusas', e === cod, `${desc}: ${cod} (veio ${e})`)
}
const c1depois = await campanha(camp.ana)
p.ok('ajuste: recusas', JSON.stringify(c1depois) === JSON.stringify({ ...c1antes, numero: '9702' }), 'nenhuma recusa mudou a candidatura')
// Frente: muda cargo, UF e município; não muda nem vê partido e número.
const rF = await ocAj(frenteAdm, camp.bruno, { ufs: ['SP'], cargo: 'depest' })
p.ok('ajuste pela Frente', rF.editaveis.join() === 'cargo,ufs,municipio,eleicao_ano' && partidoNoJson(rF).length === 0, `a saída para a Frente não traz partido nem número (${partidoNoJson(rF).join(', ')})`)
p.ok('ajuste pela Frente', (await ocErr(frenteAdm, camp.bruno, { numero: '97124' })) === 'campo_nao_editavel' && (await ocErr(frenteAdm, camp.bruno, { partido_sigla: 'PEXA' })) === 'campo_nao_editavel', 'a Frente não muda partido nem número')
await ocAj(partA, camp.bruno, { numero: '97124' })
const histF = await chamar(db, { id: camp.bruno, usuario: frenteAdm.usuario }, 'select multiplica.historico_listar($1) r')
const linhaF = histF.linhas.find((l) => l.acao === 'organizacao_candidatura_ajustar')
p.ok('ajuste pela Frente', linhaF && partidoNoJson(histF).length === 0, `o histórico de c2 visto pela Frente não traz o número mudado pelo Partido (${partidoNoJson(histF).join(', ')})`)
const histP = await chamar(db, { id: camp.bruno, usuario: partA.usuario }, 'select multiplica.historico_listar($1) r')
p.ok('ajuste pela Frente', histP.linhas.some((l) => l.detalhe?.depois?.numero === '97124'), 'contraprova: o Partido vê o número no histórico de c2')
const planHistF = await chamar(db, frenteAdm, `select multiplica.planilha($1, 'historico') r`)
p.ok('ajuste pela Frente', partidoNoJson(planHistF).length === 0, 'a planilha de histórico da Frente também sai sem partido e número')
// Organização A não ajusta candidatura da B; campanha e "só números" não usam a função.
p.ok('permissão', (await ocErr(partA, camp.carla, { numero: '98101' })) === 'fora_do_escopo', 'o Partido A não ajusta c3 (de outras organizações)')
p.ok('permissão', (await ocErr(frenteAdm, camp.ana, { cargo: 'depest' })) === 'fora_do_escopo', 'a Frente não ajusta c1 (do Partido A)')
p.ok('permissão', (await ocErr(partB, camp.ana, { cargo: 'depest' })) === 'fora_do_escopo', 'o Partido B não ajusta c1')
p.ok('permissão', (await ocErr(coord1, camp.ana, { numero: '9703' })) === 'sem_permissao', 'o Acesso total da campanha não usa a função da organização')
p.ok('permissão', (await ocErr(frenteNum, camp.bruno, { cargo: 'depest' })) === 'sem_permissao', '"Organização (só números)" não ajusta')
p.ok('permissão', (await ocErr({ id: camp.ana, usuario: partA.usuario }, camp.ana, { numero: '9703' })) === 'sem_permissao', 'pela candidatura (acesso = campanha), a função recusa')
p.ok('permissão', (await campanha(camp.carla)).numero === '98100' && (await campanha(camp.ana)).numero === '9702', 'nenhuma tentativa recusada mudou dado')

// ---------- 5. Plataforma: a função que já existia ----------
const plat = (c, d) => porConta(pi.conta, 'select multiplica.plataforma_candidatura_mudar($1, $2) r', [c, d])
const rp = await plat(camp.diego, { partido_sigla: 'pexa', numero: '97', nome_urna: 'Diego Farias' })
p.ok('plataforma', rp.partido_sigla === 'PEXA' && rp.numero === '97' && rp.nome_urna === 'Diego Farias' && rp.situacao === 'ativa', 'a plataforma muda partido, número e nome de urna de c4')
const audP = await q(`select detalhe from multiplica.auditoria where acao = 'plataforma_candidatura_mudar' and campanha_id = $1`, [camp.diego])
p.ok('plataforma', audP.length === 1 && audP[0].detalhe.antes.partido_sigla === 'PEXC' && audP[0].detalhe.depois.numero === '97', 'o histórico guarda o antes e o depois')
p.ok('plataforma', (await erroDe(plat(camp.ana, { partido_sigla: 'PEXC' }))) === 'partido_diferente', 'c1 está no Partido A: outro partido é recusado')
p.ok('plataforma', (await erroDe(plat(camp.ana, { cargo: 'vereador' }))) === 'campanha_sem_municipio', 'mesmas validações da criação')
p.ok('plataforma', (await erroDe(plat('00000000-0000-0000-0000-000000000000', { numero: '12' }))) === 'campanha_nao_existe', 'candidatura que não existe')
p.ok('plataforma', (await erroDe(porConta(coord1.usuario, 'select multiplica.plataforma_candidatura_mudar($1, $2) r', [camp.ana, { numero: '12' }]))) === 'sem_permissao', 'conta comum não usa a função da plataforma')

// ---------- 6. Permissão das funções novas ----------
for (const [nome, sql, args] of [['conta_nome_mudar', `select multiplica.conta_nome_mudar('Zé') r`, []],
  ['organizacao_candidatura_ajustar', 'select multiplica.organizacao_candidatura_ajustar($1, $2, $3) r', [partA.id, camp.ana, { numero: '12' }]],
  ['plataforma_candidatura_mudar', 'select multiplica.plataforma_candidatura_mudar($1, $2) r', [camp.ana, { numero: '12' }]]]) {
  for (const papel of ['anon', 'authenticated']) {
    const e = await erroDe(como(db, papel, null, (tx) => tx.query(sql, args)))
    p.ok('sem sessão', e === 'sessao_invalida', `${nome}, papel ${papel}, sem cabeçalho: ${e}`)
  }
  const forjado = await erroDe(como(db, 'anon', null, (tx) => tx.query(sql, args), '198.18.8.9', 'f'.repeat(64)))
  p.ok('sem sessão', forjado === 'sessao_invalida', `${nome}, cabeçalho forjado: ${forjado}`)
}
const priv = await q(`select p.proname, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u,
  exists (select 1 from aclexplode(p.proacl) x where x.grantee = 0) pub
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica'
   and p.proname in ('conta_nome_mudar', 'organizacao_candidatura_ajustar', 'norm_nome_exibicao', 'nome_mostrar', 'pessoa_nome_exibicao',
                     'conta_nome_exibicao', 'candidatura_gravar', 'detalhe_sem_partido')`)
for (const x of priv) {
  const tela = ['conta_nome_mudar', 'organizacao_candidatura_ajustar'].includes(x.proname)
  p.ok('grant', !x.pub && x.a === tela && x.u === tela, `${x.proname}: ${tela ? 'anon e authenticated, sem public' : 'interna, sem grant'}`)
}
// Campanha A não muda nada da B.
const pessoaC2 = (await q(`select id from multiplica.pessoa where campanha_id = $1 and papel = 'apoiador' and removido_em is null limit 1`, [camp.bruno]))[0].id
p.ok('campanha contra campanha', (await err(coord1, 'select multiplica.pessoa_acao($1, $2, $3, $4) r', [[pessoaC2], 'nome_exibicao', { nome_exibicao: 'Intruso' }])) === 'fora_do_escopo'
  && (await q(`select nome_exibicao from multiplica.pessoa where id = $1`, [pessoaC2]))[0].nome_exibicao === null, 'c1 não muda o nome de exibição de pessoa de c2')
const coord2 = await acessoDe(db, 'coordenacao.c2@example.com')
const nomeC2antes = (await q(`select nome_exibicao from multiplica.conta where id = $1`, [coord2.usuario]))[0].nome_exibicao
await porConta(coord1.usuario, `select multiplica.conta_nome_mudar('Ana da Coordenação') r`)
p.ok('campanha contra campanha', (await q(`select nome_exibicao from multiplica.conta where id = $1`, [coord2.usuario]))[0].nome_exibicao === nomeC2antes, 'conta_nome_mudar só muda a conta da sessão')

process.exit(p.imprimir('Prova 18: aparecer ou não e dados da candidatura') ? 1 : 0)
