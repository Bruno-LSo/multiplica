// Ferramenta temporária: grava o texto atual de cada função do schema em _dump/<nome>.sql. Não vai para o git.
import { bancoCompleto } from './base.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const db = await bancoCompleto()
const OUT = process.argv[2] || '_dump'
mkdirSync(OUT, { recursive: true })
const r = await db.query(`select p.proname, pg_get_functiondef(p.oid) d, pg_get_function_identity_arguments(p.oid) a
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'multiplica' order by 1, 3`)
const cont = {}
for (const x of r.rows) {
  cont[x.proname] = (cont[x.proname] || 0) + 1
  writeFileSync(`${OUT}/${x.proname}${cont[x.proname] > 1 ? '_' + cont[x.proname] : ''}.sql`, x.d.replace(/\r/g, '') + ';\n')
}
const t = await db.query(`select pg_get_constraintdef(c.oid) d, c.conname, cl.relname from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace where n.nspname = 'multiplica' and cl.relname in ('organizacao','conta','pessoa')`)
writeFileSync(OUT + '/_restricoes.txt', t.rows.map((x) => `${x.relname} ${x.conname}: ${x.d}`).join('\n'))
console.log(r.rows.length, 'funções')
