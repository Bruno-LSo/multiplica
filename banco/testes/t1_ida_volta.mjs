// Prova 2: aplica todas as migrações do zero, todas as voltas na ordem inversa e aplica de novo. Espera 0 erros.
import { novoBanco, aplicar, arquivos, placar } from './base.mjs'

const p = placar()
const migs = arquivos('migracoes')
const voltas = arquivos('voltas')
p.ok('estrutura', migs.length > 0 && migs.join() === voltas.join(), `cada migração tem a volta com o mesmo nome (${migs.length} e ${voltas.length})`)

const db = await novoBanco()
const objetos = async () => (await db.query(`
  select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'multiplica')::int
       + (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'multiplica')::int as n`)).rows[0].n

let erros = 0
const passo = async (nome, fn) => { try { await fn(); p.ok('ida e volta', true, nome) } catch (e) { erros++; p.ok('ida e volta', false, `${nome}: ${e.message}`) } }

await passo('aplicar do zero', () => aplicar(db, 'migracoes'))
const n1 = await objetos()
await passo('voltas na ordem inversa', () => aplicar(db, 'voltas', [...voltas].reverse()))
const n0 = (await db.query(`select count(*)::int n from pg_namespace where nspname = 'multiplica'`)).rows[0].n
p.ok('ida e volta', n0 === 0, `schema multiplica some depois das voltas (sobrou ${n0})`)
await passo('aplicar de novo', () => aplicar(db, 'migracoes'))
const n2 = await objetos()
p.ok('ida e volta', n1 === n2 && n1 > 0, `mesmo número de objetos nas 2 idas (${n1} e ${n2})`)
console.log(`migrações: ${migs.length}; objetos no schema: ${n1}; erros: ${erros}`)
process.exit(p.imprimir('Prova 2: ida, volta e ida') ? 1 : 0)
