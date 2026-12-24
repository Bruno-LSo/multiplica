// Prova pela API local (onda B2), fora da bateria: PostgREST em 127.0.0.1:8793, com o banco e o exemplo já carregados.
// O PGlite tem 1 conexão só. Aqui há chamadas ao mesmo tempo e cabeçalhos mandados por um cliente de verdade.
// uso: node api_b2.mjs [antes]. Com "antes", só o caso da origem, contra um banco com 41 migrações.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { placar } from './base.mjs'

const antes = process.argv[2] === 'antes', banco = antes ? 'multiplica_41' : 'multiplica_50'
const PSQL = process.env.MULTIPLICA_PG ? process.env.MULTIPLICA_PG + '/psql' : 'C:/Program Files/PostgreSQL/17/bin/psql.exe'
const sql = (t) => { const r = spawnSync(PSQL, ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', '5479', '-U', 'postgres', '-d', banco], { input: t, encoding: 'utf8', env: { ...process.env, PGCLIENTENCODING: 'UTF8' } }); if (r.status) throw new Error(r.stderr.slice(0, 500)); return r.stdout.trim() }
const p = placar()
const rpc = async (fn, corpo, cab = {}) => {
  const r = await fetch(`http://127.0.0.1:8793/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Profile': 'multiplica', ...cab }, body: JSON.stringify(corpo) })
  const j = await r.json(); return { status: r.status, codigo: r.ok ? j?.erro ?? null : j.message, corpo: j }
}
const juntas = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)))
const conta = (rs, c) => rs.filter((r) => r.codigo === c).length
const slug = sql(`select slug from multiplica.link where tipo = 'nomeado' and ativo and (validade is null or validade > now()) and campanha_id = (select m.campanha_id from multiplica.membro m join multiplica.conta c on c.id = m.usuario where c.email = 'coordenacao.c1@example.com') limit 1`)

if (!antes) {
  const sessao = () => { const t = randomBytes(32).toString('hex'); sql(`insert into multiplica.sessao (token_hash, conta_id, expira_em) select '${createHash('sha256').update(t).digest('hex')}', id, now() + interval '1 hour' from multiplica.conta where email = 'coordenacao.c1@example.com'`); return t }
  const A = sessao(), B = sessao()
  const acesso = sql(`select m.id from multiplica.membro m join multiplica.conta c on c.id = m.usuario where c.email = 'coordenacao.c1@example.com'`)
  const gastos = () => Number(sql('select count(*) from multiplica.gasto'))
  const gasto = (t, k) => rpc('gasto_incluir', { p_acesso: acesso, p_dados: { tipo_gasto: 'material', valor_combinado: 10 } }, { 'x-multiplica-sessao': t, 'cf-connecting-ip': '203.0.113.9', ...(k ? { 'x-multiplica-chave': k } : {}) })
  const medir = async (f) => { const a = gastos(); const r = await f(); return [gastos() - a, r] }
  const k = randomUUID()
  let [d, r] = await medir(() => juntas(2, () => gasto(A, k)))
  p.ok('chave, ao mesmo tempo', d === 1 && conta(r, 'gravacao_repetida') === 1 && r.find((x) => x.codigo).status === 400, `2 POST iguais, mesma chave, juntos: ${d} registro, 1 resposta gravacao_repetida (HTTP 400)`)
  ;[d, r] = await medir(() => juntas(12, () => gasto(A, k)))
  p.ok('chave, ao mesmo tempo', d === 0 && conta(r, 'gravacao_repetida') === 12, `mais 12 com a mesma chave: ${d} registros`)
  ;[d, r] = await medir(() => juntas(2, () => gasto(A, randomUUID())))
  p.ok('chave, ao mesmo tempo', d === 2, `2 POST iguais, chaves diferentes: ${d} registros`)
  ;[d, r] = await medir(() => juntas(2, () => gasto(A)))
  p.ok('chave, ao mesmo tempo', d === 2, `2 POST iguais, sem a chave: ${d} registros, como antes`)
  ;[d, r] = await medir(() => juntas(1, () => gasto(B, k)))
  p.ok('chave, ao mesmo tempo', d === 1, `a mesma chave em outra sessão: ${d} registro`)
  const kc = randomUUID(), cel = '1191' + String(Date.now()).slice(-7)
  const mun = sql(`select cod_ibge from multiplica.municipio where uf = 'SP' limit 1`)
  const cad = () => rpc('convite_cadastrar', { p_slug: slug, p_dados: { nome: 'Prova Pela Api', pais: 'BR', celular: cel, municipio: mun, consentimentos: { cadastro: true } } }, { 'x-multiplica-chave': kc, 'cf-connecting-ip': '203.0.113.44' })
  r = await juntas(4, cad)
  p.ok('convite, ao mesmo tempo', Number(sql(`select count(*) from multiplica.pessoa where celular_e164 = '+55${cel}'`)) === 1 && r.filter((x) => x.corpo.ok).length === 1 && conta(r, 'gravacao_repetida') === 3, `4 envios iguais do convite: 1 pessoa (${r.map((x) => x.codigo ?? 'ok').join(', ')})`)
  const meus = await rpc('meus_acessos', {}, { 'x-multiplica-sessao': A })
  p.ok('contrato', meus.status === 200 && meus.corpo.every((x) => 'dado_pessoal' in x && 'editar' in x), 'meus_acessos traz dado_pessoal e editar')
  const pag = await rpc('planilha_pagina', { p_acesso: acesso, p_qual: 'pessoas' }, { 'x-multiplica-sessao': A })
  p.ok('contrato', pag.status === 200 && pag.corpo.linhas.length === pag.corpo.total, `planilha_pagina responde pela API (${pag.corpo.total} linhas)`)
}

// ---------- origem: 130 aberturas de convite, com o limite de 120 por origem ----------
const abrir = async (cab) => { sql('delete from multiplica.tentativa'); const r = []; for (let i = 0; i < 130; i += 10) r.push(...await juntas(10, (j) => rpc('convite_abrir', { p_slug: slug }, cab(i + j)))); return r.filter((x) => x.corpo.ok === false).length }
const real = '198.51.100.23'
const xff = await abrir((i) => ({ 'x-forwarded-for': `10.9.${i}.1, ${real}` }))
if (antes) p.ok('origem forjada', xff === 0, `ANTES: trocar o 1º item de x-forwarded-for passa do limite (recusas em 130: ${xff}). Defeito confirmado`)
else p.ok('origem forjada', xff === 10, `trocar o 1º item de x-forwarded-for não passa do limite (recusas em 130: ${xff})`)
const cf = await abrir((i) => ({ 'x-forwarded-for': `10.9.${i}.1, ${real}`, 'cf-connecting-ip': real }))
p.ok('origem forjada', cf === 10, `com o cf-connecting-ip da Cloudflare, o limite vale (recusas em 130: ${cf})`)
const forja = await abrir((i) => ({ 'cf-connecting-ip': `10.8.${i}.1` }))
console.log(`limite da prova: aqui não há Cloudflare na frente. Um cliente que escreve o próprio cf-connecting-ip passa (recusas em 130: ${forja}). Em produção, quem escreve esse cabeçalho é a Cloudflare.`)
process.exit(p.imprimir(`Prova pela API local, ${banco}`) ? 1 : 0)
