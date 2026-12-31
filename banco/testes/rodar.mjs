// Roda todas as provas em sequência, uma por processo, e resume o resultado.
// Uso: cd banco/testes && npm install && node rodar.mjs [da prova] [até a prova]. Exemplo de um trecho: node rodar.mjs 1 19
import { spawnSync } from 'node:child_process'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const [de, ate] = [Number(process.argv[2] || 1), Number(process.argv[3] || 999)]
const provas = ['t1_ida_volta.mjs', 't2_formato.mjs', 't3_unicidade_publicas.mjs', 't4_permissao.mjs',
  't5_frente.mjs', 't6_numeros.mjs', 't7_rede.mjs', 't8_medicao.mjs', 't9_titular.mjs', 't10_referencia.mjs',
  't11_login.mjs', 't12_contas_permissao.mjs', 't13_producao.mjs', 't14_telas_numeros.mjs', 't15_telas_permissao.mjs',
  't16_producao_a4.mjs', 't17_nome.mjs', 't18_exibicao.mjs', 't19_producao_a5.mjs', 't20_medicao_a5.mjs',
  't21_sessao_leitura.mjs', 't22_conta_filtro.mjs', 't23_dado_pessoal.mjs', 't24_perfis_convites.mjs', 't25_producao_b1.mjs',
  't26_medicao_b1.mjs', 't27_chave.mjs', 't28_seguranca.mjs',
  't29_contrato.mjs', 't30_planilha.mjs', 't31_equipe.mjs', 't32_volta_b2.mjs',
  't33_fecho.mjs', 't34_regioes.mjs', 't35_volta_b3.mjs', 't36_medicao_b3.mjs',
  't37_erro_tratado.mjs', 't38_volta_b4.mjs', 't39_medicao_b4.mjs',
  't40_mensagens_metas.mjs', 't41_volta_b5.mjs', 't42_medicao_b5.mjs',
  't43_so_a_area.mjs', 't44_volta_b6.mjs', 't45_medicao_b6.mjs',
  't46_historico_area.mjs', 't47_volta_b7.mjs', 't48_medicao_b7.mjs',
  't49_arvore_inteira.mjs', 't50_volta_b8.mjs',
  't51_pediu_para_sair.mjs', 't52_financeiro.mjs', 't53_populacao.mjs', 't54_campos_e_origem.mjs',
  't55_volta_b9.mjs', 't56_medicao_b9.mjs',
  't57_senha_codigo.mjs', 't58_email.mjs', 't59_volta_b12.mjs',
  't60_perfil_nome.mjs', 't61_perfis_do_lugar.mjs',
  't62_ano_da_eleicao.mjs', 't63_email_acesso.mjs', 't64_final_do_link.mjs', 't65_volta_b17.mjs',
  't66_mudar_ano.mjs', 't67_volta_b19.mjs',
  't68_faixa_do_ano.mjs', 't69_volta_b20.mjs',
  't70_sobras.mjs', 't71_codigo_e_emails.mjs', 't72_volta_b22.mjs',
  't73_codigo_com_bilhete.mjs', 't74_volta_b23.mjs'].filter((f) => { const n = parseInt(f.slice(1)); return n >= de && n <= ate })
const resumo = []
for (const f of provas) {
  const t0 = Date.now()
  const r = spawnSync(process.execPath, [f], { cwd: aqui, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  process.stdout.write(r.stdout)
  if (r.stderr) process.stderr.write(r.stderr)
  // Uma prova pode imprimir mais de um placar (t8): soma todos.
  const placares = [...r.stdout.matchAll(/TOTAL\s+(\d+)\/(\d+)/g)]
  const total = placares.length ? `${placares.reduce((s, m) => s + Number(m[1]), 0)}/${placares.reduce((s, m) => s + Number(m[2]), 0)}` : ''
  resumo.push([f, r.status === 0 ? 'passou' : 'FALHOU', total || '-', ((Date.now() - t0) / 1000).toFixed(1).replace('.', ',') + ' s'])
}
console.log('\nResumo')
for (const [f, s, t, d] of resumo) console.log(`  ${f.padEnd(28)} ${s.padEnd(7)} ${t.padStart(8)}  ${d}`)
process.exit(resumo.some((x) => x[1] !== 'passou') ? 1 : 0)
