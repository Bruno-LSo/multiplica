// Prova 3: regras de formato. Mínimo de 60 casos, com contagem por função.
import { bancoCompleto, placar, erroDe } from './base.mjs'

const db = await bancoCompleto()
const p = placar()
const val = async (sql, args) => (await db.query(sql, args)).rows[0]?.v
const igual = async (grupo, sql, args, esperado) => {
  let v, e = null
  try { v = await val(sql, args) } catch (x) { e = x.message }
  p.ok(grupo, e === null && JSON.stringify(v) === JSON.stringify(esperado), `${args.join(' | ')} => esperado ${JSON.stringify(esperado)}, veio ${e ?? JSON.stringify(v)}`)
}
const recusa = async (grupo, sql, args, codigo) => {
  const e = await erroDe(db.query(sql, args))
  p.ok(grupo, e === codigo, `${args.join(' | ')} => esperado erro ${codigo}, veio ${e}`)
}

// CPF fictício: base começando por 000000, com os 2 dígitos verificadores calculados aqui.
const cpfDe = (base9) => {
  const d = base9.split('').map(Number)
  for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i); const r = (s * 10) % 11; d.push(r === 10 ? 0 : r) }
  return d.join('')
}
const cpf1 = cpfDe('000000001'), cpf2 = cpfDe('000000123')

// ---------- nome ----------
const NOME = 'select multiplica.norm_nome($1) v'
await igual('norm_nome', NOME, ['maria da silva'], 'Maria da Silva')
await igual('norm_nome', NOME, ['  JOSÉ   DOS   SANTOS  '], 'José dos Santos')
await igual('norm_nome', NOME, ['ana maria souza-lima'], 'Ana Maria Souza-Lima')
await igual('norm_nome', NOME, ['joana d’arc pereira'], "Joana D'arc Pereira")
await igual('norm_nome', NOME, ['De Souza Paula'], 'De Souza Paula')
await recusa('norm_nome', NOME, ['Maria'], 'nome_incompleto')
await recusa('norm_nome', NOME, ['Maria 2 Silva'], 'nome_caractere')
await recusa('norm_nome', NOME, ['Maria @ Silva'], 'nome_caractere')
await recusa('norm_nome', NOME, ['A B'], 'nome_tamanho')
await recusa('norm_nome', NOME, ['   '], 'nome_vazio')
await recusa('norm_nome', NOME, ['Maria ' + 'Silva '.repeat(14)], 'nome_tamanho')

// ---------- celular ----------
const CEL = 'select multiplica.norm_celular($1, $2) v'
await igual('norm_celular', CEL, ['BR', '(11) 91234-5678'], '+5511912345678')
await igual('norm_celular', CEL, ['BR', '+55 11 91234-5678'], '+5511912345678')
await igual('norm_celular', CEL, ['BR', '5511912345678'], '+5511912345678')
await igual('norm_celular', CEL, ['BR', '011 91234-5678'], '+5511912345678')
await igual('norm_celular', CEL, ['br', '61 99876 5432'], '+5561998765432')
await recusa('norm_celular', CEL, ['BR', '(10) 91234-5678'], 'ddd_invalido')
await recusa('norm_celular', CEL, ['BR', '(20) 91234-5678'], 'ddd_invalido')
await recusa('norm_celular', CEL, ['BR', '(11) 3333-4444'], 'celular_fixo')
await recusa('norm_celular', CEL, ['BR', '(11) 81234-5678'], 'celular_fixo')
await recusa('norm_celular', CEL, ['BR', '(11) 9123-4567'], 'celular_sem_nove')
await recusa('norm_celular', CEL, ['BR', '91234-5678'], 'celular_tamanho')
await recusa('norm_celular', CEL, ['BR', ''], 'celular_vazio')
await igual('norm_celular', CEL, ['PT', '912 345 678'], '+351912345678')
await igual('norm_celular', CEL, ['PT', '+351 912 345 678'], '+351912345678')
await igual('norm_celular', CEL, ['US', '(212) 555-0100'], '+12125550100')
await recusa('norm_celular', CEL, ['PT', '91234'], 'celular_tamanho_pais')
await recusa('norm_celular', CEL, ['ZZ', '912345678'], 'pais_invalido')

// ---------- e-mail ----------
const EMAIL = 'select multiplica.norm_email($1) v'
await igual('norm_email', EMAIL, ['Maria.Silva@Example.COM'], 'maria.silva@example.com')
await igual('norm_email', EMAIL, ['  joao+campanha@example.com.br '], 'joao+campanha@example.com.br')
await igual('norm_email', EMAIL, [''], null)
await recusa('norm_email', EMAIL, ['maria.example.com'], 'email_invalido')
await recusa('norm_email', EMAIL, ['maria@@example.com'], 'email_invalido')
await recusa('norm_email', EMAIL, ['maria@example'], 'email_invalido')
await recusa('norm_email', EMAIL, ['a'.repeat(115) + '@example.com'], 'email_tamanho')

// ---------- CPF ----------
const CPF = 'select multiplica.norm_cpf($1) v'
await igual('norm_cpf', CPF, [cpf1.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')], cpf1)
await igual('norm_cpf', CPF, [cpf2], cpf2)
await igual('norm_cpf', CPF, [''], null)
await recusa('norm_cpf', CPF, ['111.111.111-11'], 'cpf_invalido')
await recusa('norm_cpf', CPF, [cpf1.slice(0, 9) + String((+cpf1[9] + 1) % 10) + cpf1[10]], 'cpf_invalido')
await recusa('norm_cpf', CPF, ['0000000019'], 'cpf_tamanho')
{
  const r = (await db.query(`select (multiplica.cpf_proteger($1)).hash h1, (multiplica.cpf_proteger($2)).hash h2,
      extensions.pgp_sym_decrypt((multiplica.cpf_proteger($1)).cifrado, (select decrypted_secret from vault.decrypted_secrets where name = 'multiplica_cpf')) claro`,
    [cpf1, cpf1.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')])).rows[0]
  p.ok('cpf_proteger', r.h1 === r.h2 && /^[0-9a-f]{64}$/.test(r.h1), 'mesmo CPF com e sem máscara dá o mesmo hash')
  p.ok('cpf_proteger', r.claro === cpf1, 'cifra volta ao CPF com a chave do Vault')
  await db.exec(`delete from vault.decrypted_secrets where name = 'multiplica_cpf'`)
  await recusa('cpf_proteger', 'select (multiplica.cpf_proteger($1)).hash v', [cpf1], 'chave_cpf_ausente')
  await db.exec(`insert into vault.decrypted_secrets values ('multiplica_cpf', 'chave-de-teste-local-nao-usar-em-producao')`)
}

// ---------- CEP ----------
const CEP = 'select multiplica.norm_cep($1) v'
await igual('norm_cep', CEP, ['01310-100'], '01310100')
await igual('norm_cep', CEP, ['01310100'], '01310100')
await igual('norm_cep', CEP, [''], null)
await recusa('norm_cep', CEP, ['0131-100'], 'cep_invalido')
await recusa('norm_cep', CEP, ['00000-000'], 'cep_invalido')

// ---------- redes: válido, link da própria rede, link de outra rede, maiúscula ----------
const REDE = `select multiplica.norm_rede($1, $2) ->> 'identificador' v`
const casos = {
  instagram: ['@maria.silva', 'https://www.instagram.com/maria.silva/?hl=pt-br', 'https://www.tiktok.com/@maria', 'Maria.Silva', 'maria.silva'],
  facebook: ['maria.silva', 'https://m.facebook.com/maria.silva?ref=bookmarks', 'https://instagram.com/maria', 'Maria.Silva', 'maria.silva'],
  tiktok: ['@maria_silva', 'https://www.tiktok.com/@maria_silva?lang=pt', 'https://x.com/maria', 'Maria_Silva', 'maria_silva'],
  x: ['@maria_silva', 'https://twitter.com/maria_silva/status/1', 'https://facebook.com/maria', 'MARIA_SILVA', 'maria_silva'],
  youtube: ['@canal.maria', 'https://www.youtube.com/@canal.maria/videos', 'https://www.tiktok.com/@canal', '@Canal.Maria', 'canal.maria'],
  linkedin: ['maria-silva', 'https://www.linkedin.com/in/maria-silva/', 'https://www.youtube.com/@maria', 'Maria-Silva', 'maria-silva'],
  kwai: ['@maria2026', 'https://www.kwai.com/@maria2026', 'https://t.me/maria2026', 'Maria2026', 'maria2026'],
  threads: ['@maria.silva', 'https://www.threads.net/@maria.silva', 'https://www.instagram.com/maria.silva', 'MARIA.silva', 'maria.silva'],
  telegram: ['@maria_silva', 'https://t.me/maria_silva', 'https://www.kwai.com/@maria_silva', 'Maria_Silva', 'maria_silva'],
}
for (const [rede, [valido, linkProprio, linkOutro, maiuscula, esperado]] of Object.entries(casos)) {
  await igual(`norm_rede ${rede}`, REDE, [rede, valido], esperado)
  await igual(`norm_rede ${rede}`, REDE, [rede, linkProprio], esperado)
  await recusa(`norm_rede ${rede}`, REDE, [rede, linkOutro], 'rede_link_outra')
  await igual(`norm_rede ${rede}`, REDE, [rede, maiuscula], esperado)
}
// Limites próprios de cada rede.
await recusa('norm_rede limites', REDE, ['tiktok', '@maria.'], 'rede_formato')
await recusa('norm_rede limites', REDE, ['kwai', '@123456'], 'rede_formato')
await recusa('norm_rede limites', REDE, ['x', '@abc'], 'rede_formato')
await recusa('norm_rede limites', REDE, ['youtube', '@-maria'], 'rede_formato')
await recusa('norm_rede limites', REDE, ['facebook', 'mari'], 'rede_formato')
await recusa('norm_rede limites', REDE, ['telegram', '@mari'], 'rede_formato')
await recusa('norm_rede limites', REDE, ['instagram', 'a'.repeat(31)], 'rede_formato')
await recusa('norm_rede limites', REDE, ['youtube', 'https://www.youtube.com/channel/UC123'], 'rede_link_formato')
await igual('norm_rede limites', REDE, ['facebook', 'https://www.facebook.com/profile.php?id=100012345678'], 'id:100012345678')
await recusa('norm_rede limites', REDE, ['whatsapp', '11912345678'], 'rede_invalida')
await recusa('norm_rede limites', REDE, ['instagram', '  '], 'rede_vazia')
await igual('norm_rede limites', `select multiplica.norm_rede('instagram', '@maria.silva') ->> 'link' v`, [], 'https://www.instagram.com/maria.silva/')

// ---------- slug ----------
const SLUG = 'select multiplica.norm_slug($1) v'
await igual('norm_slug', SLUG, ['festa-do-peao'], 'festa-do-peao')
await igual('norm_slug', SLUG, ['FESTA-2026'], 'festa-2026')
await recusa('norm_slug', SLUG, ['admin'], 'slug_reservado')
await recusa('norm_slug', SLUG, ['app'], 'slug_reservado')
await recusa('norm_slug', SLUG, ['Festa do Peão'], 'slug_invalido')
await recusa('norm_slug', SLUG, ['festa_do_peao'], 'slug_invalido')
await recusa('norm_slug', SLUG, ['festa--peao'], 'slug_invalido')
await recusa('norm_slug', SLUG, ['-festa'], 'slug_invalido')
await recusa('norm_slug', SLUG, ['ab'], 'slug_invalido')
await recusa('norm_slug', SLUG, ['a'.repeat(41)], 'slug_invalido')
await igual('slug_de_nome', 'select multiplica.slug_de_nome($1) v', ['Paula de Souza'], 'paula-de-souza')
await igual('slug_de_nome', 'select multiplica.slug_de_nome($1) v', ['João Ávila Conceição'], 'joao-avila-conceicao')

// Slug repetido: 2 pessoas com o mesmo nome ganham paula-souza e paula-souza-2; link nomeado repetido é recusado.
await db.exec(`insert into multiplica.partido values ('PTST', 'Partido Teste', '96');
  insert into multiplica.campanha (nome, nome_urna, cargo, partido_sigla, eleicao_ano, ufs, slug)
  values ('Campanha Teste Formato', 'Teste', 'depfed', 'PTST', 2026, array['SP'], 'teste-formato');`)
const cid = (await db.query(`select id from multiplica.campanha where slug = 'teste-formato'`)).rows[0].id
await db.query(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod) values ($1, 'paula souza', '11900000001', '3550308')`, [cid])
await db.query(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod) values ($1, 'PAULA SOUZA', '11900000002', '3550308')`, [cid])
const slugs = (await db.query(`select l.slug from multiplica.link l join multiplica.pessoa p on p.id = l.dono_pessoa where p.campanha_id = $1 order by p.seq`, [cid])).rows.map((r) => r.slug)
p.ok('slug repetido', slugs.join() === 'paula-souza,paula-souza-2', `paula-souza e paula-souza-2 (veio ${slugs.join()})`)
const dup = await erroDe(db.query(`insert into multiplica.link (slug, campanha_id, tipo) values ('paula-souza', $1, 'nomeado')`, [cid]))
p.ok('slug repetido', /link_pkey|duplicate key/.test(dup || ''), `link com slug já usado é recusado (veio ${dup})`)
const dup2 = await erroDe(db.query(`insert into multiplica.link (slug, campanha_id, tipo) values ('Teste-Formato', $1, 'nomeado')`, [cid]))
p.ok('slug repetido', /link_pkey|duplicate key/.test(dup2 || ''), `slug igual com maiúscula também é recusado (veio ${dup2})`)

// O gatilho grava só no formato: entrada suja vira dado normalizado.
await db.query(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, email, cep, municipio_cod)
  values ($1, '  joana   DA  costa ', '+55 (21) 99876-5432', ' Joana@Example.com ', '20040-020', '3304557')`, [cid])
const g = (await db.query(`select nome, nome_busca, celular_e164, email, cep, uf from multiplica.pessoa where celular_e164 = '+5521998765432'`)).rows[0]
p.ok('gatilho de formato', g && g.nome === 'Joana da Costa' && g.nome_busca === 'joana da costa' && g.email === 'joana@example.com'
  && g.cep === '20040020' && g.uf === 'RJ', `pessoa gravada normalizada (veio ${JSON.stringify(g)})`)
const ruim = await erroDe(db.query(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod) values ($1, 'Rita Lima', '(10) 91234-5678', '3550308')`, [cid]))
p.ok('gatilho de formato', ruim === 'ddd_invalido', `gatilho recusa DDD inexistente (veio ${ruim})`)
const ruim2 = await erroDe(db.query(`insert into multiplica.pessoa_rede (pessoa_id, rede, identificador) select id, 'instagram', 'https://x.com/rita' from multiplica.pessoa where campanha_id = $1 limit 1`, [cid]))
p.ok('gatilho de formato', ruim2 === 'rede_link_outra', `gatilho recusa link de outra rede (veio ${ruim2})`)
const ruim3 = await erroDe(db.query(`update multiplica.pessoa set email = 'sem-arroba' where campanha_id = $1`, [cid]))
p.ok('gatilho de formato', ruim3 === 'email_invalido', `gatilho recusa e-mail inválido na alteração (veio ${ruim3})`)

let total = 0
for (const [, v] of p.grupos) total += v.total
console.log(`casos de formato: ${total}`)
process.exit(p.imprimir('Prova 3: formato') ? 1 : 0)
