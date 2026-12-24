// banco/testes/base.mjs: banco PGlite em memória com o mínimo do Supabase para testar o schema multiplica.
// Simula: schema extensions, papéis anon, authenticated e service_role, auth.users e auth.uid() (as 13 primeiras
// migrações citam auth.users, como em produção), cabeçalhos do PostgREST em request.headers
// e vault.decrypted_secrets com a chave multiplica_cpf (chave fictícia, só de teste).
// Identidade: login próprio. A sessão de teste é gravada direto em multiplica.sessao (só o hash) e o token
// vai no cabeçalho x-multiplica-sessao, como a tela faz.
import { PGlite } from '@electric-sql/pglite'
import { ltree } from '@electric-sql/pglite/contrib/ltree'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'
import { auto_explain } from '@electric-sql/pglite/contrib/auto_explain'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, createHash } from 'node:crypto'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
export const pasta = (nome) => join(RAIZ, nome)

const SUPABASE_MINIMO = `
create schema if not exists extensions;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
grant usage on schema extensions to anon, authenticated, service_role;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;
create table if not exists auth.users (id uuid primary key, email text unique);
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;
create schema if not exists vault;
create table if not exists vault.decrypted_secrets (name text primary key, decrypted_secret text not null);
insert into vault.decrypted_secrets values ('multiplica_cpf', 'chave-de-teste-local-nao-usar-em-producao')
  on conflict do nothing;
`

// No PGlite 0.6.1, parte das instâncias nasce com o digest do pgcrypto quebrado ("Cipher cannot be initialized") e
// não calcula nenhum hash até o fim. Confere na criação, avisa e troca a instância. A extensão sai em seguida:
// quem a instala é a 1ª migração.
async function instanciaSa() {
  for (let i = 1; i <= 10; i++) {
    const db = await PGlite.create({ extensions: { ltree, pgcrypto, pg_trgm, unaccent, auto_explain } })
    await db.exec('create extension pgcrypto')
    const erro = await db.query(`select digest('x', 'sha256')`).then(() => null, (e) => e.message)
    await db.exec('drop extension pgcrypto')
    if (!erro) return db
    if (!/Cipher cannot be initialized/.test(erro)) throw new Error(`pgcrypto: ${erro}`)
    console.log(`aviso: instância ${i} do PGlite descartada, digest quebrado`)
    await db.close()
  }
  throw new Error('10 instâncias seguidas do PGlite com o digest quebrado')
}

export async function novoBanco({ comChave = true } = {}) {
  const db = await instanciaSa()
  await db.exec(SUPABASE_MINIMO)
  if (!comChave) await db.exec(`delete from vault.decrypted_secrets`)
  return db
}

export const arquivos = (nome) =>
  existsSync(pasta(nome)) ? readdirSync(pasta(nome)).filter((f) => f.endsWith('.sql')).sort() : []

export async function aplicar(db, nomePasta, lista = arquivos(nomePasta)) {
  for (const f of lista) {
    try {
      await db.exec(readFileSync(join(pasta(nomePasta), f), 'utf8'))
    } catch (e) {
      throw new Error(`${nomePasta}/${f}: ${e.message}${e.detail ? ' | ' + e.detail : ''}`)
    }
  }
  return lista.length
}

// Banco completo: migrações, cargas e (opcional) dados de exemplo.
export async function bancoCompleto({ exemplo = false } = {}) {
  const db = await novoBanco()
  await aplicar(db, 'migracoes')
  await aplicar(db, 'cargas')
  if (exemplo) await aplicar(db, 'exemplo')
  return db
}

// Sessão de teste de uma conta: token de 32 bytes, gravado só pelo hash. Guardada por banco e por conta.
const sessoes = new WeakMap()
export async function novaSessao(db, conta) {
  const token = randomBytes(32).toString('hex')
  await db.query(`insert into multiplica.sessao (token_hash, conta_id, expira_em) values ($1, $2, now() + interval '7 days')`,
    [createHash('sha256').update(token).digest('hex'), conta])
  if (!sessoes.has(db)) sessoes.set(db, new Map())
  sessoes.get(db).set(conta, token)
  return token
}
export async function sessaoDe(db, conta) {
  return sessoes.get(db)?.get(conta) || novaSessao(db, conta)
}

// Executa como um papel do Supabase. conta = id em multiplica.conta (ou null, sem sessão).
// token: cabeçalho x-multiplica-sessao explícito (para testar sessão forjada, vencida ou encerrada).
// extra: outros cabeçalhos da chamada, como x-multiplica-chave.
export async function como(db, papel, conta, fn, ip = '203.0.113.10', token = undefined, extra = {}) {
  const tok = token !== undefined ? token : conta ? await sessaoDe(db, conta) : null
  const cab = { 'cf-connecting-ip': ip, ...extra }
  if (tok) cab['x-multiplica-sessao'] = tok
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${papel}`)
    await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(cab)])
    return fn(tx)
  })
}

// Pequeno registro de casos: conta por grupo e guarda falhas.
export function placar() {
  const grupos = new Map()
  const falhas = []
  return {
    ok(grupo, cond, descricao) {
      const g = grupos.get(grupo) || { total: 0, ok: 0 }
      g.total++
      if (cond) g.ok++
      else falhas.push(`[${grupo}] ${descricao}`)
      grupos.set(grupo, g)
    },
    grupos,
    falhas,
    imprimir(titulo) {
      console.log(`\n${titulo}`)
      let t = 0, o = 0
      for (const [g, v] of grupos) { console.log(`  ${g.padEnd(34)} ${v.ok}/${v.total}`); t += v.total; o += v.ok }
      console.log(`  ${'TOTAL'.padEnd(34)} ${o}/${t}`)
      for (const f of falhas) console.log('  FALHA ' + f)
      return falhas.length
    },
  }
}

// Código do erro levantado por multiplica.erro (message) ou pela restrição (constraint).
export async function erroDe(promessa) {
  try { await promessa; return null } catch (e) { return e.message || String(e) }
}

// Acesso (linha de membro) de uma conta de exemplo, pelo e-mail.
export async function acessoDe(db, email) {
  const r = (await db.query(`select m.id, m.usuario from multiplica.membro m join multiplica.conta u on u.id = m.usuario where u.email = $1`, [email])).rows[0]
  if (!r) throw new Error('login de exemplo não encontrado: ' + email)
  return r
}

// Chama uma função com a sessão da conta, no papel anon (a tela usa a chave anon). sql devolve 1 coluna chamada r.
export async function chamar(db, acesso, sql, args = [], extra = {}) {
  return como(db, 'anon', acesso.usuario, async (tx) => (await tx.query(sql, [acesso.id, ...args])).rows[0].r, undefined, undefined, extra)
}

// Acesso novo com um perfil criado para a prova. perfil: colunas de multiplica.perfil. lugar: { campanha } ou { organizacao }.
let seqAcesso = 0
export async function novoAcesso(db, lugar, perfil = {}, { pessoa = null, regiao = null } = {}) {
  const n = ++seqAcesso
  const um = async (sql, args) => (await db.query(sql, args)).rows[0].id
  const pf = await um(`insert into multiplica.perfil (campanha_id, organizacao_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, so_propria_rede, preso_a_regiao)
    values ($1, $2, $3, 'personalizado', $4, $5, $6, $7, $8, $9) returning id`, [lugar.campanha || null, lugar.organizacao || null, `Perfil de prova ${n}`,
    perfil.destinos || [], !!perfil.ver, !!perfil.editar, !!perfil.financeiro, !!perfil.so_rede, !!perfil.preso])
  const conta = await um(`insert into multiplica.conta (email, nome, senha_hash, trocar_senha)
    values ($1, 'Conta de prova', extensions.crypt('x', extensions.gen_salt('bf', 4)), false) returning id`, [`prova.${n}@example.com`])
  const id = await um(`insert into multiplica.membro (usuario, campanha_id, organizacao_id, perfil_id, pessoa_id, regiao_id) values ($1, $2, $3, $4, $5, $6) returning id`,
    [conta, lugar.campanha || null, lugar.organizacao || null, pf, pessoa, regiao])
  return { id, usuario: conta, perfil: pf }
}
