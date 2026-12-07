// Ferramenta temporária da onda A5: gera migrações e voltas a partir do texto atual das funções (_dump*).
// Cada troca tem de achar o trecho o número de vezes pedido; senão, para. Não vai para o git.
import { readFileSync, writeFileSync } from 'node:fs'

export function troca(pasta, nome, pares) {
  let t = readFileSync(`${pasta}/${nome}.sql`, 'utf8')
  for (const [de, para, vezes = 1] of pares) {
    const n = t.split(de).length - 1
    if (n !== vezes) throw new Error(`${nome}: trecho achado ${n} vezes (esperado ${vezes}): ${de.slice(0, 80)}`)
    t = t.split(de).join(para)
  }
  return t
}
export const original = (pasta, nome) => readFileSync(`${pasta}/${nome}.sql`, 'utf8')
export function gravar(caminho, partes) {
  const txt = partes.join('\n').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n')
  writeFileSync(caminho, txt.endsWith('\n') ? txt : txt + '\n')
}
