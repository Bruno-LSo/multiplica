// Roda todas as provas em sequência, uma por processo, e resume o resultado.
// Uso: cd banco/testes && npm install && node rodar.mjs
import { spawnSync } from 'node:child_process'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const provas = ['t1_ida_volta.mjs', 't2_formato.mjs', 't3_unicidade_publicas.mjs', 't4_permissao.mjs',
  't5_frente.mjs', 't6_numeros.mjs', 't7_rede.mjs', 't8_medicao.mjs', 't9_titular.mjs', 't10_referencia.mjs',
  't11_login.mjs', 't12_contas_permissao.mjs', 't13_producao.mjs']
const resumo = []
for (const f of provas) {
  const t0 = Date.now()
  const r = spawnSync(process.execPath, [f], { cwd: aqui, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  process.stdout.write(r.stdout)
  if (r.stderr) process.stderr.write(r.stderr)
  const total = (r.stdout.match(/TOTAL\s+(\d+)\/(\d+)/) || []).slice(1).join('/')
  resumo.push([f, r.status === 0 ? 'passou' : 'FALHOU', total || '-', ((Date.now() - t0) / 1000).toFixed(1).replace('.', ',') + ' s'])
}
console.log('\nResumo')
for (const [f, s, t, d] of resumo) console.log(`  ${f.padEnd(28)} ${s.padEnd(7)} ${t.padStart(8)}  ${d}`)
process.exit(resumo.some((x) => x[1] !== 'passou') ? 1 : 0)
