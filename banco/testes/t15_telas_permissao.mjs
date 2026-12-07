// Prova 15: permissão das funções novas da onda D (metas, ajustes da candidatura, Simular votos, gastos,
// link_reativar e plataforma_historico). Cobre: sessão inválida em cada função nova; Liderança não grava;
// campanha A não chega em B; a organização grava pela seção 8.6 e "Organização (só números)" não;
// plataforma_historico com e sem detalhe; os códigos de erro de link_reativar e campanha_ajustar;
// nenhuma planilha traz hash de senha.
import { bancoCompleto, placar, como, acessoDe, chamar, erroDe, novaSessao } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const HASH = /\$2[abxy]\$\d\d\$/
const err = (acesso, sql, args = []) => erroDe(chamar(db, acesso, sql, args))
const idDe = async (ch) => (await q(`select campanha_id id from multiplica.membro m join multiplica.conta u on u.id = m.usuario
  where u.email = $1`, [`coordenacao.${ch}@example.com`]))[0].id
const C = { c1: await idDe('c1'), c2: await idDe('c2'), c3: await idDe('c3'), c4: await idDe('c4') }
const coord1 = await acessoDe(db, 'coordenacao.c1@example.com')
const coord2 = await acessoDe(db, 'coordenacao.c2@example.com')
const coord4 = await acessoDe(db, 'coordenacao.c4@example.com')
const tes1 = await acessoDe(db, 'tesouraria.c1@example.com')
const lid1 = await acessoDe(db, 'lideranca1.c1@example.com')
const partido = await acessoDe(db, 'partido-admin@example.com')
const numeros = await acessoDe(db, 'frente-numeros@example.com')
const asPartido = (campanha) => ({ id: campanha, usuario: partido.usuario })

// ---------- 1. Sem sessão válida: cada função nova dá sessao_invalida ----------
const NOVAS = [
  ['link_reativar', 'uuid, text'], ['meta_listar', 'uuid'], ['meta_gravar', 'uuid, jsonb'], ['meta_tirar', 'uuid, uuid'],
  ['campanha_abrir', 'uuid'], ['campanha_ajustar', 'uuid, jsonb'], ['aliado_listar', 'uuid'], ['aliado_gravar', 'uuid, jsonb'],
  ['aliado_tirar', 'uuid, uuid'], ['cenario_listar', 'uuid'], ['cenario_gravar', 'uuid, jsonb'], ['cenario_tirar', 'uuid, uuid'],
  ['cenario_calcular', 'uuid, jsonb'], ['gasto_mudar', 'uuid, uuid, jsonb']]
const vencida = await novaSessao(db, coord1.usuario)
await novaSessao(db, coord1.usuario)
await q(`update multiplica.sessao set usada_em = now() - interval '13 hours' where token_hash = encode(extensions.digest($1, 'sha256'), 'hex')`, [vencida])
for (const [nome, tipos] of NOVAS) {
  const t = tipos.split(', ')
  const liberada = (await q(`select has_function_privilege('anon', $1, 'EXECUTE') a, has_function_privilege('authenticated', $1, 'EXECUTE') b,
    has_function_privilege('public', $1, 'EXECUTE') c`, [`multiplica.${nome}(${tipos})`]))[0]
  const sql = `select multiplica.${nome}(${t.map((x, i) => (i === 0 ? `'${coord1.id}'::uuid` : `null::${x}`)).join(', ')}) r`
  const fora = []
  for (const [rotulo, papel, token] of [['sem cabeçalho', 'anon', null], ['sem cabeçalho', 'authenticated', null],
    ['cabeçalho forjado', 'anon', 'e'.repeat(64)], ['sessão vencida', 'anon', vencida]]) {
    const e = await erroDe(como(db, papel, null, (tx) => tx.query(sql), '203.0.113.20', token))
    if (e !== 'sessao_invalida') fora.push(`${rotulo} ${papel}: ${e}`)
  }
  p.ok('sem sessão válida', fora.length === 0 && liberada.a && liberada.b && !liberada.c,
    `${nome}: sessao_invalida sem cabeçalho (anon e authenticated), com cabeçalho forjado e com sessão vencida; liberada a anon e authenticated, não a public ${fora.join('; ')}`)
}
const internas = (await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'multiplica' and p.proname in ('rede_numeros', 'meta_filtro', 'exigir_simular', 'arredonda_js', 'quociente_distribuir',
    'cenario_inteiro', 'cenario_numero', 'cenario_conta') and (has_function_privilege('anon', p.oid, 'EXECUTE')
    or has_function_privilege('authenticated', p.oid, 'EXECUTE'))`)).map((r) => r.proname)
p.ok('sem sessão válida', internas.length === 0, `funções internas novas fechadas a anon e authenticated (${internas.join(', ') || 'nenhuma aberta'})`)

// ---------- 2. Liderança não grava nem abre o que o perfil não tem ----------
const g2 = (await q(`select id from multiplica.gasto where campanha_id = $1 and aprovado_por is null order by id limit 1`, [C.c1]))[0].id
const capital = (await q(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Capital'`, [C.c1]))[0].id
const metaC1 = (await q(`select id from multiplica.meta where campanha_id = $1 and removido_em is null order by alvo_tipo limit 1`, [C.c1]))[0].id
const aliadoC1 = (await q(`select id from multiplica.aliado where campanha_id = $1 limit 1`, [C.c1]))[0].id
const cenarioC1 = (await q(`select id from multiplica.cenario where campanha_id = $1 limit 1`, [C.c1]))[0].id
for (const [sql, args, desc] of [
  ['select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'regiao', alvo_id: capital, pessoas: 10 }], 'meta_gravar'],
  ['select multiplica.meta_tirar($1, $2) r', [metaC1], 'meta_tirar'],
  ['select multiplica.campanha_abrir($1) r', [], 'campanha_abrir'],
  ['select multiplica.campanha_ajustar($1, $2) r', [{ convite_texto: 'Venha' }], 'campanha_ajustar'],
  ['select multiplica.gasto_mudar($1, $2, $3) r', [g2, { valor_combinado: 1 }], 'gasto_mudar'],
  ['select multiplica.aliado_listar($1) r', [], 'aliado_listar'],
  ['select multiplica.aliado_gravar($1, $2) r', [{ nome: 'Aliado Teste', municipio: '3550308', forca: 'forte', relacao: 'outro_partido', base: 10 }], 'aliado_gravar'],
  ['select multiplica.aliado_tirar($1, $2) r', [aliadoC1], 'aliado_tirar'],
  ['select multiplica.cenario_listar($1) r', [], 'cenario_listar'],
  ['select multiplica.cenario_gravar($1, $2) r', [{ nome: 'X', tipo: 'meta', parametros: { votos: 100 } }], 'cenario_gravar'],
  ['select multiplica.cenario_tirar($1, $2) r', [cenarioC1], 'cenario_tirar'],
  ['select multiplica.cenario_calcular($1, $2) r', [{ tipo: 'meta', parametros: { votos: 100 } }], 'cenario_calcular']]) {
  const e = await err(lid1, sql, args)
  p.ok('Liderança não grava', e === 'sem_permissao', `${desc} pela Liderança: ${e}`)
}
{
  const ml = await chamar(db, lid1, 'select multiplica.meta_listar($1) r')
  const lidNo = (await q(`select pessoa_id from multiplica.membro where id = $1`, [lid1.id]))[0].pessoa_id
  p.ok('Liderança não grava', ml.length >= 1 && ml.every((m) => m.alvo_tipo === 'pessoa') && ml.some((m) => m.alvo_id === lidNo),
    `meta_listar da Liderança mostra só metas de pessoa da rede dela (${ml.length}: ${ml.map((m) => m.alvo_tipo).join(', ')})`)
  const nada = (await q(`select (select count(*) from multiplica.meta where removido_em is not null)::int + (select count(*) from multiplica.auditoria
    where membro = $1 and acao in ('meta_gravar', 'meta_tirar', 'gasto_mudar', 'aliado_gravar', 'aliado_tirar', 'cenario_gravar', 'cenario_tirar', 'campanha_ajustar'))::int n`, [lid1.id]))[0].n
  p.ok('Liderança não grava', nada === 0, `nenhuma linha mudou nem entrou no histórico pela Liderança (${nada})`)
}

// ---------- 3. Campanha A não chega em B ----------
const aliadoC2 = (await q(`select id from multiplica.aliado where campanha_id = $1 limit 1`, [C.c2]))[0].id
const cenarioC2 = (await q(`select id from multiplica.cenario where campanha_id = $1 limit 1`, [C.c2]))[0].id
const gastoC2 = (await q(`select id from multiplica.gasto where campanha_id = $1 and aprovado_por is null limit 1`, [C.c2]))[0].id
const linkC2 = (await q(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' limit 1`, [C.c2]))[0].slug
const pessoaC4 = (await q(`select id from multiplica.pessoa where campanha_id = $1 and papel = 'apoiador' limit 1`, [C.c4]))[0].id
const regC1 = capital
const g4 = await chamar(db, coord4, 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'pessoa', alvo_id: pessoaC4, pessoas: 30 }])
for (const [sql, args, esperado, desc] of [
  ['select multiplica.meta_tirar($1, $2) r', [g4.meta], 'meta_nao_existe', 'c1 tira meta de c4'],
  ['select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'pessoa', alvo_id: pessoaC4, pessoas: 5 }], 'fora_do_escopo', 'c1 grava meta para pessoa de c4'],
  ['select multiplica.aliado_tirar($1, $2) r', [aliadoC2], 'aliado_nao_existe', 'c1 tira aliado de c2'],
  ['select multiplica.aliado_gravar($1, $2) r', [{ id: aliadoC2, nome: 'Troca', municipio: '3550308', forca: 'fraca', relacao: 'sem_partido', base: 1 }], 'aliado_nao_existe', 'c1 muda aliado de c2'],
  ['select multiplica.cenario_tirar($1, $2) r', [cenarioC2], 'cenario_nao_existe', 'c1 tira cenário de c2'],
  ['select multiplica.cenario_calcular($1, $2) r', [{ cenario: cenarioC2 }], 'cenario_nao_existe', 'c1 calcula cenário de c2'],
  ['select multiplica.cenario_gravar($1, $2) r', [{ id: cenarioC2, nome: 'Troca', tipo: 'meta', parametros: { votos: 10 } }], 'cenario_nao_existe', 'c1 muda cenário de c2'],
  ['select multiplica.gasto_mudar($1, $2, $3) r', [gastoC2, { valor_combinado: 1 }], 'fora_do_escopo', 'c1 muda gasto de c2'],
  ['select multiplica.link_reativar($1, $2) r', [linkC2], 'fora_do_escopo', 'c1 reativa link de c2']]) {
  const e = await err(coord1, sql, args)
  p.ok('campanha contra campanha', e === esperado, `${desc}: ${e}`)
}
{
  const meta2 = await erroDe(como(db, 'anon', coord1.usuario, (tx) => tx.query('select multiplica.meta_listar($1) r', [coord2.id])))
  p.ok('campanha contra campanha', meta2 === 'sem_permissao', `a conta de c1 não usa o acesso de c2 em meta_listar (${meta2})`)
  const c2ali = await chamar(db, coord2, 'select multiplica.aliado_listar($1) r')
  const c2cen = await chamar(db, coord2, 'select multiplica.cenario_listar($1) r')
  const c1ali = await chamar(db, coord1, 'select multiplica.aliado_listar($1) r')
  p.ok('campanha contra campanha', c2ali.length === 2 && c2cen.length === 1 && c1ali.length === 4 && !c1ali.some((a) => a.id === aliadoC2),
    `cada campanha lista só os aliados e cenários dela (c1 ${c1ali.length} aliados; c2 ${c2ali.length} aliados e ${c2cen.length} cenário)`)
  const intactos = (await q(`select (select count(*) from multiplica.aliado where campanha_id = $1 and removido_em is null)::int a,
    (select count(*) from multiplica.cenario where campanha_id = $1 and removido_em is null)::int c,
    (select count(*) from multiplica.meta where campanha_id = $2 and removido_em is null)::int m`, [C.c2, C.c4]))[0]
  p.ok('campanha contra campanha', intactos.a === 2 && intactos.c === 1 && intactos.m === 1, `dados de c2 e c4 intactos (${JSON.stringify(intactos)})`)
  const regFora = await err(coord4, 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'regiao', alvo_id: regC1, pessoas: 5 }])
  p.ok('campanha contra campanha', regFora === 'alvo_invalido', `c4 grava meta para região de c1: ${regFora}`)
}

// ---------- 4. Organização pela seção 8.6 ----------
{
  const o = asPartido(C.c1)
  const m = await chamar(db, o, 'select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'municipio', alvo_id: '3548500', pessoas: 77 }])
  const aj = await chamar(db, o, 'select multiplica.campanha_ajustar($1, $2) r', [{ convite_texto: 'Junte-se a nós pelo partido.' }])
  const al = await chamar(db, o, 'select multiplica.aliado_gravar($1, $2) r', [{ nome: 'Aliado pelo Partido', municipio: '3548500', forca: 'media', relacao: 'federacao', base: 300 }])
  const ce = await chamar(db, o, 'select multiplica.cenario_gravar($1, $2) r', [{ nome: 'Cenário do Partido', tipo: 'meta', parametros: { votos: 1000 } }])
  const gm = await chamar(db, o, 'select multiplica.gasto_mudar($1, $2, $3) r', [g2, { tipo_gasto: 'evento' }])
  const lk = (await q(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and slug <> (select slug from multiplica.campanha
    where id = $1) order by slug limit 1`, [C.c1]))[0].slug
  await q(`update multiplica.link set ativo = false where slug = $1`, [lk])
  await chamar(db, o, 'select multiplica.link_reativar($1, $2) r', [lk])
  const hist = (await q(`select acao from multiplica.auditoria where membro = $1 and campanha_id = $2
    and acao in ('meta_gravar', 'campanha_ajustar', 'aliado_gravar', 'cenario_gravar', 'gasto_mudar', 'link_reativar')`, [partido.id, C.c1])).map((r) => r.acao)
  p.ok('organização pela 8.6', !!m.meta && aj.convite_texto === 'Junte-se a nós pelo partido.' && !!al.id && !!ce.id && gm.tipo_gasto === 'evento',
    'o Partido grava meta, ajuste, aliado, cenário e gasto em c1')
  p.ok('organização pela 8.6', new Set(hist).size === 6, `histórico com o acesso do Partido nas 6 ações (${[...new Set(hist)].join(', ')})`)
  const ativo = (await q(`select ativo from multiplica.link where slug = $1`, [lk]))[0].ativo
  p.ok('organização pela 8.6', ativo, 'o Partido reativa link de c1')
  for (const [sql, args, desc] of [['select multiplica.meta_listar($1) r', [], 'meta_listar'], ['select multiplica.aliado_listar($1) r', [], 'aliado_listar'],
    ['select multiplica.campanha_abrir($1) r', [], 'campanha_abrir']]) {
    const e = await err(asPartido(C.c3), sql, args)
    p.ok('organização pela 8.6', e === 'sem_permissao', `o Partido não abre ${desc} de c3 (só da Frente): ${e}`)
  }
  const nAbre = { id: C.c2, usuario: numeros.usuario }
  for (const [sql, args, desc] of [['select multiplica.meta_gravar($1, $2) r', [{ alvo_tipo: 'campanha', pessoas: 5 }], 'meta_gravar'],
    ['select multiplica.campanha_abrir($1) r', [], 'campanha_abrir'], ['select multiplica.cenario_listar($1) r', [], 'cenario_listar'],
    ['select multiplica.gasto_mudar($1, $2, $3) r', [gastoC2, { valor_combinado: 1 }], 'gasto_mudar']]) {
    const e = await err(nAbre, sql, args)
    p.ok('organização pela 8.6', e === 'sem_permissao', `"Organização (só números)" da Frente não usa ${desc} em c2: ${e}`)
  }
  const nDireto = await err(numeros, 'select multiplica.meta_listar($1) r')
  p.ok('organização pela 8.6', nDireto === 'sem_permissao', `o acesso de organização, sem campanha, não abre meta_listar: ${nDireto}`)
}

// ---------- 5. link_reativar ----------
{
  const lidNo = (await q(`select pessoa_id from multiplica.membro where id = $1`, [lid1.id]))[0].pessoa_id
  const meu = (await q(`select slug from multiplica.link where dono_pessoa = $1 and tipo = 'pessoal'`, [lidNo]))[0].slug
  await chamar(db, lid1, 'select multiplica.link_desativar($1, $2) r', [meu])
  await chamar(db, lid1, 'select multiplica.link_reativar($1, $2) r', [meu])
  const v = (await q(`select ativo from multiplica.link where slug = $1`, [meu]))[0].ativo
  p.ok('link_reativar', v, 'a Liderança desativa e reativa o próprio link')
  const outro = (await q(`select l.slug from multiplica.link l join multiplica.pessoa p on p.id = l.dono_pessoa
    where p.campanha_id = $1 and l.dono_pessoa <> $2 and l.tipo = 'pessoal' and p.removido_em is null limit 1`, [C.c1, lidNo]))[0].slug
  await chamar(db, coord1, 'select multiplica.link_desativar($1, $2) r', [outro])
  p.ok('link_reativar', (await err(lid1, 'select multiplica.link_reativar($1, $2) r', [outro])) === 'fora_do_escopo', 'a Liderança não reativa link de outra pessoa')
  await chamar(db, coord1, 'select multiplica.link_reativar($1, $2) r', [' ' + outro.toUpperCase() + ' '])
  p.ok('link_reativar', (await q(`select ativo from multiplica.link where slug = $1`, [outro]))[0].ativo, 'o Acesso total reativa, com o slug em maiúsculas e espaços')
  const n1 = (await q(`select count(*)::int n from multiplica.auditoria where acao = 'link_reativar' and alvo_id = $1`, [outro]))[0].n
  await chamar(db, coord1, 'select multiplica.link_reativar($1, $2) r', [outro])
  const n2 = (await q(`select count(*)::int n from multiplica.auditoria where acao = 'link_reativar' and alvo_id = $1`, [outro]))[0].n
  p.ok('link_reativar', n1 === 1 && n2 === 1, `reativar link já ativo não muda nada nem grava histórico (${n1}, ${n2})`)
  const venc = (await q(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and slug <> $2 and slug <> (select slug
    from multiplica.campanha where id = $1) order by slug desc limit 1`, [C.c1, outro]))[0].slug
  await q(`update multiplica.link set ativo = false, validade = now() - interval '1 day' where slug = $1`, [venc])
  const ev = await err(coord1, 'select multiplica.link_reativar($1, $2) r', [venc])
  p.ok('link_reativar', ev === 'link_vencido' && !(await q(`select ativo from multiplica.link where slug = $1`, [venc]))[0].ativo, `link vencido: ${ev}, segue desativado`)
  const sai = (await q(`select l.slug, l.dono_pessoa from multiplica.link l join multiplica.pessoa p on p.id = l.dono_pessoa
    where p.campanha_id = $1 and p.papel = 'apoiador' and l.tipo = 'pessoal' and p.removido_em is null and l.dono_pessoa <> $2
    and not exists (select 1 from multiplica.pessoa f where f.indicado_por = p.id) limit 1`, [C.c1, lidNo]))[0]
  await chamar(db, coord1, `select multiplica.pessoa_acao($1, $2::uuid[], 'remover') r`, [[sai.dono_pessoa]])
  const ativoDepois = (await q(`select ativo from multiplica.link where slug = $1`, [sai.slug]))[0].ativo
  await q(`update multiplica.link set ativo = false where slug = $1`, [sai.slug])
  const er = await err(coord1, 'select multiplica.link_reativar($1, $2) r', [sai.slug])
  p.ok('link_reativar', er === 'link_de_pessoa_removida', `link de pessoa que saiu da rede: ${er} (ativo depois da saída: ${ativoDepois})`)
  const ex = await err(coord1, 'select multiplica.link_reativar($1, $2) r', ['nao-existe-esse-link'])
  p.ok('link_reativar', ex === 'fora_do_escopo', `link que não existe: ${ex}`)
}

// ---------- 6. campanha_ajustar: o que muda e o que não muda ----------
{
  const antes = await chamar(db, coord1, 'select multiplica.campanha_abrir($1) r')
  for (const [dados, esperado] of [[{ partido_sigla: 'XYZ' }, 'campo_nao_editavel'], [{ numero: '9999' }, 'campo_nao_editavel'],
    [{ cargo: 'senador' }, 'campo_nao_editavel'], [{ ufs: ['RJ'] }, 'campo_nao_editavel'], [{ convite_texto: 'a'.repeat(141) }, 'texto_longo'],
    [{ convite_texto: 'Venha <b>já</b>' }, 'texto_invalido'], [{ situacao: 'encerrada' }, 'situacao_invalida'],
    [{ campos_cadastro: ['senha'] }, 'campos_invalidos'], [{ cor: 'azul' }, 'campo_nao_editavel']]) {
    const e = await err(coord1, 'select multiplica.campanha_ajustar($1, $2) r', [dados])
    p.ok('campanha_ajustar', e === esperado, `${JSON.stringify(dados).slice(0, 50)}: ${e}`)
  }
  const depois = await chamar(db, coord1, 'select multiplica.campanha_abrir($1) r')
  p.ok('campanha_ajustar', JSON.stringify(depois.candidatura) === JSON.stringify(antes.candidatura) && depois.convite_texto === antes.convite_texto,
    'as recusas não mudam nada da candidatura')
  const ok = await chamar(db, coord1, 'select multiplica.campanha_ajustar($1, $2) r', [{ nome_urna: 'Ana do Bairro', convite_texto: 'a'.repeat(140) }])
  const conv = await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.convite_abrir($1) r', [ok.slug])).rows[0].r)
  p.ok('campanha_ajustar', ok.nome_urna === 'Ana do Bairro' && conv.texto === 'a'.repeat(140), 'texto de 140 caracteres grava e aparece no convite')
  const tesAj = await chamar(db, tes1, 'select multiplica.campanha_abrir($1) r')
  p.ok('campanha_ajustar', tesAj.nome_urna === 'Ana do Bairro', 'a tesouraria (Acesso total) abre os ajustes')
}

// ---------- 7. plataforma_historico com e sem detalhe ----------
{
  const ini = (await q(`select multiplica.plataforma_iniciar('Plataforma Teste Exemplo', 'plataforma@example.com') r`))[0].r
  await q(`update multiplica.conta set trocar_senha = false where id = $1`, [ini.conta])
  const adm = ini.conta
  const hist = async (filtro) => como(db, 'anon', adm, async (tx) => (await tx.query('select multiplica.plataforma_historico($1) r', [filtro])).rows[0].r)
  const h1 = await hist({ campanha: C.c4 })
  p.ok('plataforma_historico', h1.linhas.length > 0 && h1.linhas.every((l) => !l.completo && !('detalhe' in l) && !('alvo_id' in l)),
    `sem ser membro de c4: ${h1.linhas.length} linhas sem detalhe e sem alvo_id`)
  const pf = (await q(`select id from multiplica.perfil where campanha_id = $1 and tipo = 'acesso_total' and fixo`, [C.c4]))[0].id
  await como(db, 'anon', adm, (tx) => tx.query(`select multiplica.plataforma_acesso_incluir($1, 'Plataforma Teste Exemplo', 'plataforma@example.com', $2) r`, [C.c4, pf]))
  const h2 = await hist({ campanha: C.c4 })
  const meta4 = h2.linhas.find((l) => l.acao === 'meta_gravar')
  p.ok('plataforma_historico', h2.linhas.every((l) => l.completo && 'detalhe' in l) && meta4 && meta4.alvo_id === g4.meta,
    `como membro de c4: ${h2.linhas.length} linhas com detalhe; a meta gravada por c4 traz o alvo_id`)
  const h3 = await hist({ campanha: C.c1 })
  p.ok('plataforma_historico', h3.linhas.length > 0 && h3.linhas.every((l) => !l.completo && !('detalhe' in l)), `c1 segue sem detalhe (${h3.linhas.length} linhas)`)
  const h4 = await hist({ acao: 'plataforma_iniciar' })
  const semDono = h4.linhas.filter((l) => !l.campanha_id && !l.organizacao_id)
  p.ok('plataforma_historico', semDono.length > 0 && semDono.every((l) => l.completo), `linha da própria plataforma (sem campanha e sem organização) sai completa (${semDono.length})`)
  const orgP = (await q(`select organizacao_id from multiplica.membro where id = $1`, [partido.id]))[0].organizacao_id
  const h5 = await hist({ organizacao: orgP })
  p.ok('plataforma_historico', h5.linhas.every((l) => !l.completo), `linhas da organização Partido sem detalhe (${h5.linhas.length})`)
  const naoPlat = await erroDe(como(db, 'anon', coord1.usuario, (tx) => tx.query('select multiplica.plataforma_historico($1) r', [{}])))
  p.ok('plataforma_historico', naoPlat === 'sem_permissao', `conta que não é da plataforma: ${naoPlat}`)
}

// ---------- 8. Planilhas: nenhuma traz hash de senha ----------
{
  const saidas = []
  for (const qual of ['pessoas', 'liderancas', 'numeros', 'links', 'gastos', 'equipe', 'historico']) {
    saidas.push(JSON.stringify(await chamar(db, coord1, `select multiplica.planilha($1, $2) r`, [qual])))
  }
  for (const qual of ['numeros', 'links', 'equipe', 'historico']) saidas.push(JSON.stringify(await chamar(db, partido, `select multiplica.planilha($1, $2) r`, [qual])))
  for (const qual of ['pessoas', 'liderancas']) saidas.push(JSON.stringify(await chamar(db, partido, `select multiplica.planilha($1, $2, $3) r`, [qual, { campanha: C.c1 }])))
  const ruim = saidas.filter((s) => HASH.test(s) || /senha_hash|token_hash|"senha"/.test(s)).length
  p.ok('planilhas sem senha', ruim === 0 && saidas.length === 13, `${saidas.length} planilhas (7 da campanha, 6 da organização) sem hash nem senha (${ruim})`)
  for (const [qual, esperado] of [['gastos', 'sem_permissao'], ['equipe', 'sem_permissao'], ['historico', 'sem_permissao']]) {
    const e = await err(lid1, `select multiplica.planilha($1, $2) r`, [qual])
    p.ok('planilhas sem senha', e === esperado, `planilha ${qual} pela Liderança: ${e}`)
  }
}

process.exit(p.imprimir('Prova 15: permissão das telas da onda D') ? 1 : 0)
