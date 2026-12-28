// Prova 54 (onda B9): campo sem uso não é aceito nem guardado; a área de atuação é filtro e coluna; o convite diz o ano e o
// nome completo; e as entradas por link e por QR somam o total de entradas.
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe } from './base.mjs'

const p = placar(), db = await bancoCompleto({ exemplo: true })
const q = async (sql, args) => (await db.query(sql, args)).rows
const um = async (sql, args) => Object.values((await q(sql, args))[0] || {})[0]
const fn = (a, sql, args = []) => chamar(db, a, `select multiplica.${sql} r`, args)
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com'), partido = await acessoDe(db, 'partido-admin@example.com')
const c1 = await um('select campanha_id from multiplica.membro where id = $1', [coord.id])
let ip = 0
const anon = (sql, args) => como(db, 'anon', null, async (tx) => (await tx.query(`select multiplica.${sql} r`, args)).rows[0].r, `198.18.54.${++ip}`)
const slug = await um(`select slug from multiplica.link where campanha_id = $1 and tipo = 'nomeado' and ativo and (validade is null or validade > now()) limit 1`, [c1])

// ---------- convite ----------
await q(`update multiplica.campanha set campos_cadastro = array['cpf', 'email', 'endereco', 'nascimento', 'redes', 'segmento'] where id = $1`, [c1])
const cheio = { nome: 'Campo Antigo Silva', pais: 'BR', celular: '11900005401', municipio: '3550308', segmento: 'saude', cep: '01001000', logradouro: 'Rua da Prova', numero: '10', complemento: 'Casa 2', bairro: 'Centro', sem_numero: false,
  nascimento: '1990-03-25', titulo_eleitor: '123456780191', zona: '1', secao: '2', canal: 'qr', consentimentos: { cadastro: true, mensagens: true } }
p.ok('convite', (await anon('convite_cadastrar($1, $2)', [slug, cheio])).erro === 'idade_nao_declarada', 'sem a declaração de 16 anos ou mais: recusado')
p.ok('convite', (await anon('convite_cadastrar($1, $2)', [slug, { ...cheio, tem_16_anos: false }])).erro === 'idade_nao_declarada', 'com a declaração em branco: recusado')
const r = await anon('convite_cadastrar($1, $2)', [slug, { ...cheio, tem_16_anos: true }])
const g = (await q('select * from multiplica.pessoa where celular_e164 = $1', ['+5511900005401']))[0]
p.ok('convite', r.ok && g.cep === '01001000' && g.segmento === 'saude' && g.canal === 'qr', 'com a declaração: entra, com CEP, área de atuação e origem')
p.ok('convite', ['nascimento', 'logradouro', 'numero', 'complemento', 'bairro', 'titulo_eleitor', 'zona', 'secao'].every((k) => g[k] === null) && g.sem_numero === false, 'os 8 campos sem uso chegam de uma página antiga e não são guardados')
await q(`update multiplica.campanha set campos_cadastro = '{}' where id = $1`, [c1])
const semCampo = await anon('convite_cadastrar($1, $2)', [slug, { ...cheio, celular: '11900005402' }])
p.ok('convite', semCampo.ok && (await um(`select cep is null and segmento is null from multiplica.pessoa where celular_e164 = '+5511900005402'`)), 'candidatura que não pede a declaração nem o CEP: nada disso vale')
const ab = await anon('convite_abrir($1)', [slug]), c = (await q('select nome, nome_urna, eleicao_ano from multiplica.campanha where id = $1', [c1]))[0]
p.ok('convite', ab.quem_ve.includes(`a candidatura de ${c.nome} (${c.nome_urna})`), ab.quem_ve)
p.ok('convite', ab.apresentacao.candidatura.eleicao_ano === c.eleicao_ano, `ano da eleição: ${ab.apresentacao.candidatura.eleicao_ano}`)
const termo = ab.termos.find((x) => x.tipo === 'cadastro')
p.ok('convite', termo.versao === 2 && /CEP.*e-mail.*CPF.*área de atuação.*redes sociais/.test(termo.texto) && !/nascimento|título|endereço/i.test(termo.texto), 'termo do cadastro, versão 2: diz o que pode ser pedido')
p.ok('convite', (await um(`select k.termo_versao from multiplica.consentimento k where k.pessoa_id = $1 and k.tipo = 'cadastro'`, [g.id])) === 2 && (await um(`select count(*)::int from multiplica.consentimento where tipo = 'cadastro' and termo_versao = 1`)) > 0, 'quem entra agora aceita a versão 2, e quem já estava continua com a 1')
await q(`update multiplica.campanha set nome = nome_urna where id = $1`, [c1])
p.ok('convite', !(await anon('convite_abrir($1)', [slug])).quem_ve.includes('('), 'nome igual ao de urna: aparece 1 vez')
await q(`update multiplica.campanha set nome = $2 where id = $1`, [c1, c.nome])

// ---------- as outras gravações ----------
const aj = await fn(coord, 'campanha_abrir($1)')
p.ok('Ajustes', aj.campos_opcionais.map((x) => x.chave).join() === 'email,cpf,nascimento,segmento,endereco,redes' && aj.eleicao_ano === c.eleicao_ano, `campos: ${aj.campos_opcionais.map((x) => x.nome).join(', ')}`)
p.ok('Ajustes', await erroDe(fn(coord, 'campanha_ajustar($1, $2)', [{ campos_cadastro: ['titulo'] }])) === 'campos_invalidos' && /campanha_campos_em_uso/.test(await erroDe(q(`update multiplica.campanha set campos_cadastro = '{titulo}' where id = $1`, [c1]))), 'título de eleitor: a função e a tabela recusam')
const ficha = await fn(coord, 'pessoa_abrir($1, $2)', [g.id])
p.ok('Ficha', JSON.stringify(ficha.endereco) === '{"cep":"01001000"}' && !('nascimento' in ficha) && !('titulo' in ficha) && ficha.segmento === 'Saúde' && ficha.canal === 'QR do convite', 'CEP, área de atuação e origem; sem nascimento nem título')
const detalhe = async (acao) => (await q('select detalhe d from multiplica.auditoria where acao = $1 order by id desc limit 1', [acao]))[0].d
const gasto = await fn(coord, 'gasto_incluir($1, $2)', [{ tipo_gasto: 'material', valor_combinado: 100, contrato_arquivo: 'contrato.pdf' }])
await fn(coord, 'pagamento_incluir($1, $2, $3)', [gasto, { valor: 10, forma: 'pix', comprovante_arquivo: 'recibo.pdf' }])
const arq = (await q('select g.contrato_arquivo a, k.comprovante_arquivo b from multiplica.gasto g join multiplica.pagamento k on k.gasto_id = g.id where g.id = $1', [gasto]))[0]
p.ok('não é aceito', arq.a === null && arq.b === null && !('contrato_arquivo' in await detalhe('gasto_incluir')) && !('comprovante_arquivo' in await detalhe('pagamento_incluir')), 'arquivo do contrato e do comprovante: nem na tabela, nem na auditoria')
await fn(partido, 'organizacao_ajustar($1, $2)', [{ marca_logo: 'logo.png', marca_nome: 'Partido Fictício Prova' }])
p.ok('não é aceito', (await um(`select marca_logo is null and marca_nome = 'Partido Fictício Prova' from multiplica.organizacao where id = (select organizacao_id from multiplica.membro where id = $1)`, [partido.id])) && !('marca_logo' in await detalhe('organizacao_ajustar')), 'logotipo: o nome da marca muda, o arquivo não entra')
const reg = await fn(coord, `regiao_criar($1, 'Região da Prova', 0, null, '#ff0000')`)
await fn(coord, 'regiao_mudar($1, $2, $3)', [reg, { nome: 'Região Nova', cor: '#00ff00' }])
p.ok('não é aceito', (await um('select cor is null and nome = \'Região Nova\' from multiplica.regiao where id = $1', [reg])) && !('cor' in await detalhe('regiao_mudar')), 'cor da região: o nome muda, a cor não entra')
p.ok('não é aceito', (await um(`select count(*)::int from information_schema.columns where table_schema = 'multiplica' and (table_name, column_name) in (('pessoa','nascimento'),('pessoa','logradouro'),('pessoa','numero'),('pessoa','sem_numero'),('pessoa','complemento'),('pessoa','bairro'),('pessoa','titulo_eleitor'),('pessoa','zona'),('pessoa','secao'),('gasto','contrato_arquivo'),('pagamento','comprovante_arquivo'),('organizacao','marca_logo'),('regiao','cor'))`)) === 13, 'as 13 colunas continuam na tabela')

// ---------- área de atuação ----------
const listas = await como(db, 'anon', null, async (tx) => (await tx.query('select multiplica.listas_cadastro() r')).rows[0].r)
p.ok('área de atuação', listas.filtra_segmento === true && listas.segmentos.some((x) => x.chave === 'saude'), 'as listas dizem que o banco filtra por área')
await q(`update multiplica.pessoa p set segmento = (array['saude', 'educacao', null])[1 + p.seq % 3] where campanha_id = $1 and papel <> 'candidato'`, [c1])
for (const [quem, a] of [['Acesso total', coord], ['Liderança', lider]]) {
  const todos = (await fn(a, `planilha($1, 'pessoas')`)).linhas, saude = todos.filter((x) => x.segmento === 'Saúde')
  const l = await fn(a, 'pessoas_listar($1, $2)', [{ segmento: 'saude' }])
  p.ok('área de atuação', saude.length > 0 && l.total === saude.length, `${quem}: ${l.total} pessoas pelo filtro e pela coluna da planilha, de ${todos.length}`)
  const mapa = await fn(a, `mapa_dados($1, 'rede_total', null, $2)`, [{ segmento: 'saude' }]), arv = await fn(a, 'rede_abrir($1, null, $2, true)', [{ segmento: 'saude' }])
  p.ok('área de atuação', mapa.total === l.total && (quem === 'Liderança' || arv.total === l.total), `${quem}: Lista, Árvore e Mapa com o mesmo total`)
}
const conta = await um(`select count(*)::int from multiplica.pessoa where campanha_id = $1 and segmento = 'saude' and removido_em is null and papel <> 'candidato'`, [c1])
p.ok('área de atuação', (await fn(coord, 'pessoas_listar($1, $2)', [{ segmento: 'saude' }])).total === conta, `segundo caminho, direto na tabela: ${conta}`)
p.ok('área de atuação', await erroDe(fn(coord, 'pessoas_listar($1, $2)', [{ segmento: 'nao_existe' }])) === 'filtro_invalido', 'área fora da lista: recusada')
const escolhida = await um(`select id from multiplica.pessoa where campanha_id = $1 and segmento = 'saude' and removido_em is null and papel <> 'candidato' limit 1`, [c1])
p.ok('área de atuação', (await fn(coord, `pessoa_acao($1, $2, 'baixar_planilha')`, [[escolhida]])).linhas[0].segmento === 'Saúde' && (await fn(coord, `planilha($1, 'liderancas')`)).linhas.some((x) => x.segmento), 'a coluna sai também na planilha das escolhidas e na de lideranças')

// ---------- entradas por link e por QR ----------
await q(`update multiplica.pessoa p set canal = (array['link', 'qr', 'evento'])[1 + p.seq % 3] where campanha_id = $1 and link_slug is not null`, [c1])
const links = await fn(coord, 'link_listar($1)')
p.ok('link e QR', links.length > 0 && links.every((l) => Number(l.por_link) + Number(l.por_qr) === Number(l.cadastros)), `${links.length} convites: as 2 partes somam as entradas de cada um`)
const cru = Object.fromEntries((await q(`select link_slug s, count(*)::int n, count(*) filter (where canal = 'qr')::int qr from multiplica.pessoa where campanha_id = $1 and removido_em is null and papel <> 'candidato' group by 1`, [c1])).map((x) => [x.s, x]))
p.ok('link e QR', links.every((l) => Number(l.cadastros) === (cru[l.slug]?.n || 0) && Number(l.por_qr) === (cru[l.slug]?.qr || 0)) && links.some((l) => l.por_qr > 0), `segundo caminho, direto na tabela: ${links.reduce((s, l) => s + Number(l.cadastros), 0)} entradas, ${links.reduce((s, l) => s + Number(l.por_qr), 0)} por QR`)
const maior = links.reduce((a, b) => (Number(b.cadastros) > Number(a.cadastros) ? b : a)), primeiro = await um(`select min(multiplica.dia_br(entrada_em))::text from multiplica.pessoa where link_slug = $1`, [maior.slug])
const dias = await fn(coord, 'link_dias($1, $2, greatest($3::date, current_date - 365), current_date)', [maior.slug, primeiro])
p.ok('link e QR', Number(dias.por_link) + Number(dias.por_qr) === Number(dias.cadastros) && Number(dias.cadastros) > 0, `Ver por dia: ${dias.cadastros} entradas, ${dias.por_link} por link e ${dias.por_qr} por QR`)
process.exit(p.imprimir('Prova 54: campos em uso, área de atuação, link e QR') ? 1 : 0)
