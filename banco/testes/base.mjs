// banco/testes/base.mjs: banco PGlite em memória com o mínimo do Supabase para testar o schema multiplica.
// Simula: schema extensions, papéis anon, authenticated e service_role, auth.users e auth.uid(),
// e vault.decrypted_secrets com a chave multiplica_cpf (chave fictícia, só de teste).
import { PGlite } from '@electric-sql/pglite'
import { ltree } from '@electric-sql/pglite/contrib/ltree'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'
import { auto_explain } from '@electric-sql/pglite/contrib/auto_explain'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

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

export async function novoBanco({ comChave = true } = {}) {
  const db = await PGlite.create({ extensions: { ltree, pgcrypto, pg_trgm, unaccent, auto_explain } })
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

// Executa como um papel do Supabase. usuario = id do auth.users (ou null para anon).
export async function como(db, papel, usuario, fn, ip = '203.0.113.10') {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${papel}`)
    if (usuario) await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [usuario])
    await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'cf-connecting-ip': ip })])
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

// Acesso (linha de membro) de um login de exemplo, pelo e-mail.
export async function acessoDe(db, email) {
  const r = (await db.query(`select m.id, m.usuario from multiplica.membro m join auth.users u on u.id = m.usuario where u.email = $1`, [email])).rows[0]
  if (!r) throw new Error('login de exemplo não encontrado: ' + email)
  return r
}

// Chama uma função como o login (papel authenticated). sql devolve 1 coluna chamada r.
export async function chamar(db, acesso, sql, args = []) {
  return como(db, 'authenticated', acesso.usuario, async (tx) => (await tx.query(sql, [acesso.id, ...args])).rows[0].r)
}
