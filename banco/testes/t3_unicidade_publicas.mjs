// Prova 4: unicidade por campanha (celular, e-mail, CPF e rede) e as 4 funções públicas chamadas como anon.
import { bancoCompleto, placar, como } from './base.mjs'

const db = await bancoCompleto()
const p = placar()
await db.exec(`
  insert into multiplica.partido values ('PTST', 'Partido Teste', '96');
  insert into multiplica.campanha (nome, nome_urna, cargo, partido_sigla, eleicao_ano, ufs, slug, campos_cadastro)
  values ('Campanha Teste Um', 'Teste Um', 'depfed', 'PTST', 2026, array['SP'], 'teste-um', array['email','cpf','redes','segmento','endereco','nascimento']),
         ('Campanha Teste Dois', 'Teste Dois', 'depfed', 'PTST', 2026, array['SP'], 'teste-dois', array['email','cpf','redes']),
         ('Campanha Teste Tres', 'Teste Tres', 'depfed', 'PTST', 2026, array['SP'], 'teste-tres', array[]::text[]);
`)
const anon = (fn, ip) => como(db, 'anon', null, fn, ip)
const abrir = (slug, ip) => anon(async (tx) => (await tx.query(`select multiplica.convite_abrir($1) r`, [slug])).rows[0].r, ip)
const cadastrar = (slug, dados, ip) => anon(async (tx) => (await tx.query(`select multiplica.convite_cadastrar($1, $2) r`, [slug, dados])).rows[0].r, ip)

const cpfDe = (base9) => {
  const d = base9.split('').map(Number)
  for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i); const r = (s * 10) % 11; d.push(r === 10 ? 0 : r) }
  return d.join('')
}
const base = {
  nome: 'Marta Sampaio Rocha', pais: 'BR', celular: '(11) 90000-0101', municipio: '3550308',
  email: 'marta@example.com', cpf: cpfDe('000000201'), redes: [{ rede: 'instagram', conta: '@marta.exemplo' }],
  consentimentos: { cadastro: true, mensagens: true },
}
const com = (extra) => ({ ...base, ...extra })

// ---------- funções públicas básicas ----------
const a1 = await abrir('teste-um')
p.ok('convite_abrir', a1.ok === true && a1.tipo === 'nomeado' && a1.apresentacao?.candidatura?.nome_urna === 'Teste Um', `abre o link da campanha (${JSON.stringify(a1).slice(0, 160)})`)
p.ok('convite_abrir', (await abrir('nao-existe-mesmo')).erro === 'slug_nao_existe', 'slug inexistente devolve slug_nao_existe')
p.ok('convite_abrir', (await abrir('Teste-Um')).ok === true, 'slug com maiúscula abre o mesmo link')
const vis = (await db.query(`select sum(visitas)::int v from multiplica.link_dia where slug = 'teste-um'`)).rows[0].v
p.ok('convite_abrir', vis === 2, `soma 1 visita por abertura válida (veio ${vis})`)
const listas = await anon(async (tx) => (await tx.query(`select multiplica.listas_cadastro() r`)).rows[0].r)
p.ok('listas_cadastro', listas.ok && listas.paises.length >= 30 && listas.paises[0].iso2 === 'BR' && listas.ddds.length === 67
  && listas.redes.length === 9 && listas.segmentos.length >= 15, 'países (Brasil primeiro), 67 DDDs, 9 redes, segmentos')
const busca = await anon(async (tx) => (await tx.query(`select multiplica.municipios_buscar('sao jose', 'SP') r`)).rows[0].r)
p.ok('municipios_buscar', busca.ok && busca.municipios.length > 0 && busca.municipios.length <= 20
  && busca.municipios.every((m) => m.uf === 'SP') && busca.municipios[0].nome.startsWith('São José'), `busca sem acento, na UF (${busca.municipios[0]?.nome})`)
const busca2 = await anon(async (tx) => (await tx.query(`select multiplica.municipios_buscar('a', null) r`)).rows[0].r)
p.ok('municipios_buscar', busca2.ok && busca2.municipios.length === 0, 'menos de 2 letras devolve lista vazia')
const busca3 = await anon(async (tx) => (await tx.query(`select multiplica.municipios_buscar('%', null) r`)).rows[0].r)
p.ok('municipios_buscar', busca3.ok && busca3.municipios.length === 0, 'curinga do LIKE não lista tudo')

// ---------- cadastro e unicidade na mesma campanha ----------
const r1 = await cadastrar('teste-um', base)
p.ok('convite_cadastrar', r1.ok === true && r1.slug === 'marta-sampaio-rocha' && r1.nivel === 0, `cadastro válido devolve o link pessoal (${JSON.stringify(r1)})`)
const gravada = (await db.query(`select celular_e164, email, cpf_hash is not null tem_cpf, link_slug from multiplica.pessoa where nome = 'Marta Sampaio Rocha'`)).rows[0]
p.ok('convite_cadastrar', gravada.celular_e164 === '+5511900000101' && gravada.email === 'marta@example.com' && gravada.tem_cpf
  && gravada.link_slug === 'teste-um', 'grava celular E.164, e-mail, CPF protegido e o link de origem')
const cons = (await db.query(`select string_agg(tipo, ',' order by tipo) t, count(distinct origem_hash) h from multiplica.consentimento k join multiplica.pessoa p on p.id = k.pessoa_id where p.nome = 'Marta Sampaio Rocha'`)).rows[0]
p.ok('convite_cadastrar', cons.t === 'cadastro,mensagens' && cons.h === 1, `consentimentos por finalidade com o hash da origem (${cons.t})`)

const d1 = await cadastrar('teste-um', com({ nome: 'Outra Pessoa Silva', email: 'outra@example.com', cpf: '', redes: [] }))
p.ok('unicidade mesma campanha', d1.erro === 'celular_ja_na_rede' && d1.link === undefined, `celular repetido com outro nome: celular_ja_na_rede sem o link (${JSON.stringify(d1)})`)
const d1b = await cadastrar('teste-um', com({ nome: 'Outra Pessoa Silva', celular: '+55 11 90000-0101', email: '', cpf: '', redes: [] }))
p.ok('unicidade mesma campanha', d1b.erro === 'celular_ja_na_rede', 'o mesmo celular em outro formato também é recusado')
// E-mail, CPF e rede social repetidos: desde a migração 46, a resposta é a do cadastro novo (o caso inteiro está na prova 28).
const nomeada = (nome) => q1(`select count(*)::int n from multiplica.pessoa where nome = $1`, [nome])
const q1 = async (sql, args) => (await db.query(sql, args)).rows[0].n
const d2 = await cadastrar('teste-um', com({ nome: 'Outra Pessoa Silva', celular: '11900000902', email: 'MARTA@EXAMPLE.COM', cpf: '', redes: [] }))
const semEmail = (await db.query(`select email from multiplica.pessoa where nome = 'Outra Pessoa Silva'`)).rows
p.ok('unicidade mesma campanha', d2.ok === true && semEmail.length === 1 && semEmail[0].email === null, 'e-mail repetido com outro primeiro nome: entra sem o e-mail')
const d3 = await cadastrar('teste-um', com({ nome: 'Terceira Pessoa Silva', celular: '11900000903', email: 'terceira@example.com', redes: [] }))
p.ok('unicidade mesma campanha', d3.ok === true && (await nomeada('Terceira Pessoa Silva')) === 0, 'CPF repetido: a mesma resposta, sem duplicar a pessoa')
const d4 = await cadastrar('teste-um', com({ nome: 'Quarta Pessoa Silva', celular: '11900000904', email: 'quarta@example.com', cpf: '', redes: [{ rede: 'instagram', conta: 'https://instagram.com/Marta.Exemplo' }] }))
const redes4 = await q1(`select count(*)::int n from multiplica.pessoa_rede r join multiplica.pessoa p on p.id = r.pessoa_id where p.nome = 'Quarta Pessoa Silva'`)
p.ok('unicidade mesma campanha', d4.ok === true && redes4 === 0 && (await nomeada('Quarta Pessoa Silva')) === 1, 'rede repetida (link e maiúscula): entra sem a rede')
const d5 = await cadastrar('teste-um', com({ nome: 'Marta de Novo', celular: '11900000905', cpf: '', redes: [] }))
p.ok('unicidade mesma campanha', d5.ok === true && (await nomeada('Marta de Novo')) === 0, 'e-mail repetido com o mesmo primeiro nome: é a mesma pessoa, sem duplicar')

// Os mesmos dados em outra campanha entram.
const o1 = await cadastrar('teste-dois', base)
p.ok('unicidade outra campanha', o1.ok === true && o1.slug === 'marta-sampaio-rocha-2', `mesmo celular, e-mail, CPF e rede em outra campanha entram (${JSON.stringify(o1)})`)
const n2 = (await db.query(`select count(*)::int n, count(distinct campanha_id)::int c, count(distinct cpf_hash)::int h from multiplica.pessoa where nome = 'Marta Sampaio Rocha'`)).rows[0]
p.ok('unicidade outra campanha', n2.n === 2 && n2.c === 2 && n2.h === 1, '2 linhas, 2 campanhas, mesmo hash de CPF')
const nr = (await db.query(`select count(*)::int n from multiplica.pessoa_rede where identificador = 'marta.exemplo'`)).rows[0].n
p.ok('unicidade outra campanha', nr === 2, 'a mesma conta de rede nas 2 campanhas')

// Indicação pelo link pessoal: nível 1, indicado pela Marta.
const r2 = await cadastrar('marta-sampaio-rocha', com({ nome: 'Renato Alves Brito', celular: '21 90000-0103', email: '', cpf: '', redes: [] }))
const ind = (await db.query(`select p.nivel, i.nome from multiplica.pessoa p join multiplica.pessoa i on i.id = p.indicado_por where p.nome = 'Renato Alves Brito'`)).rows[0]
p.ok('convite_cadastrar', r2.ok && ind?.nivel === 1 && ind?.nome === 'Marta Sampaio Rocha', 'cadastro pelo link pessoal fica abaixo de quem chamou')
const a2 = await abrir('marta-sampaio-rocha')
p.ok('convite_abrir', a2.quem_chamou === 'Marta' && a2.trazidas === 1, `link pessoal mostra o primeiro nome e quantas pessoas trouxe (${a2.quem_chamou}, ${a2.trazidas})`)

// Regras do cadastro público.
const e1 = await cadastrar('teste-um', com({ nome: 'Sem Aceite Teste', celular: '11900000104', email: '', cpf: '', redes: [], consentimentos: { cadastro: false } }))
p.ok('convite_cadastrar', e1.erro === 'consentimento_obrigatorio', 'sem a autorização do cadastro, recusa')
const e2 = await cadastrar('teste-um', com({ nome: 'Sem Cidade Teste', celular: '11900000104', email: '', cpf: '', redes: [], municipio: '' }))
p.ok('convite_cadastrar', e2.erro === 'municipio_vazio', 'sem cidade, recusa')
const e3 = await cadastrar('teste-um', com({ nome: 'Cidade Errada Teste', celular: '11900000104', email: '', cpf: '', redes: [], municipio: '9999999' }))
p.ok('convite_cadastrar', e3.erro === 'municipio_invalido', `cidade fora da lista, recusa (${e3.erro})`)
const e4 = await cadastrar('teste-um', com({ nome: 'Menor Idade Teste', celular: '11900000104', email: '', cpf: '', redes: [], nascimento: new Date(Date.now() - 15 * 365.25 * 864e5).toISOString().slice(0, 10) }))
p.ok('convite_cadastrar', e4.erro === 'menor_de_16', `menor de 16 anos, recusa (${e4.erro})`)
const e5 = await cadastrar('teste-um', com({ nome: 'Ddd Errado Teste', celular: '(10) 90000-0104', email: '', cpf: '', redes: [] }))
p.ok('convite_cadastrar', e5.erro === 'ddd_invalido' && /DDD 10/.test(e5.mensagem), 'DDD inexistente com mensagem clara')
const e6 = await cadastrar('teste-tres', com({ nome: 'Campos Fechados Teste', celular: '11900000105' }))
const g6 = (await db.query(`select email, cpf_hash from multiplica.pessoa where nome = 'Campos Fechados Teste'`)).rows[0]
p.ok('convite_cadastrar', e6.ok && g6.email === null && g6.cpf_hash === null, 'campo que a campanha não pediu não é gravado')
await db.exec(`update multiplica.link set ativo = false where slug = 'teste-tres'`)
p.ok('convite_cadastrar', (await cadastrar('teste-tres', com({ nome: 'Link Inativo Teste', celular: '11900000106' }))).erro === 'link_inativo', 'link desativado, recusa')

// Limite por origem: 20 cadastros por 10 minutos. A 21ª chamada da mesma origem é recusada; outra origem passa.
let ultima
for (let i = 0; i < 21; i++) ultima = await cadastrar('teste-um', com({ nome: 'Limite Teste Pessoa', celular: '119000002' + String(i).padStart(2, '0'), email: '', cpf: '', redes: [] }), '198.51.100.7')
p.ok('limite por origem', ultima.erro === 'muitas_tentativas', `21ª tentativa da mesma origem recusada (${ultima.erro})`)
const outra = await cadastrar('teste-um', com({ nome: 'Outra Origem Teste', celular: '11900000301', email: '', cpf: '', redes: [] }), '198.51.100.8')
p.ok('limite por origem', outra.ok === true, 'outra origem continua cadastrando')
const tent = (await db.query(`select count(*)::int n, bool_and(origem_hash ~ '^[0-9a-f]{64}$') so_hash from multiplica.tentativa`)).rows[0]
const ipGravado = (await db.query(`select count(*)::int n from multiplica.tentativa where origem_hash like '%198%'`)).rows[0].n
p.ok('limite por origem', tent.n > 0 && tent.so_hash && ipGravado === 0, 'tentativa guarda só o hash da origem')

process.exit(p.imprimir('Prova 4: unicidade e funções públicas') ? 1 : 0)
