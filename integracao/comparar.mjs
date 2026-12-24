/* integracao/comparar.mjs
   Diferença de comportamento entre 2 bancos: as mesmas telas, os mesmos perfis, o mesmo roteiro.
   Uso: node integracao/comparar.mjs <saida do banco 30> <saida do banco 41>. Grava diferencas.md na segunda pasta.
   Compara números, contagem, texto e chamadas de cada tela, e a resposta e os campos de cada função por perfil (sonda). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [a, b] = process.argv.slice(2);
const ler = (pasta, f) => JSON.parse(readFileSync(join(pasta, f), 'utf8'));
const nomes = [a, b].map((x) => basename(x).split('-')[0]);
// data, hora e tempo decorrido mudam a cada rodada: ficam fora da comparação do texto
const limpo = (t) => t.replace(/\d{2}\/\d{2}(\/\d{2,4})?/g, 'DATA').replace(/\d{1,2}h\d{0,2}|\d{1,2}:\d{2}(:\d{2})?/g, 'HORA').replace(/hoje|ontem/gi, 'DIA').replace(/[ \t]+/g, ' ');
const linhasDe = (t) => new Set(limpo(t).split('\n').map((x) => x.trim()).filter(Boolean));
const telas = (pasta) => { const m = new Map(); for (const t of ler(pasta, 'telas.json')) { const k = `${t.perfil}|${t.rota}`; m.set(`${k}|${[...m.keys()].filter((x) => x.startsWith(k + '|')).length}`, t); } return m; };
const ta = telas(a), tb = telas(b);
const cel = (x) => String(x).replaceAll('|', '/').replaceAll('\n', ' ');
const saida = [`# Diferença de comportamento: banco ${nomes[0]} x banco ${nomes[1]}`, '', '## Telas', '', `| Perfil | Tela | Chamada | O que mudou | Banco ${nomes[0]} | Banco ${nomes[1]} |`, '|---|---|---|---|---|---|'];
let iguais = 0, mudou = 0;
for (const [k, x] of ta) {
  const y = tb.get(k);
  const [perfil, rota] = k.split('|');
  const chamadas = [...new Set(x.chamadas.map((c) => c.funcao))].filter((f) => !['conta_minha', 'meus_acessos'].includes(f)).join(', ');
  const por = (oque, p, q) => { mudou++; saida.push(`| ${cel(perfil)} | ${cel(rota)} | ${chamadas} | ${oque} | ${cel(p)} | ${cel(q)} |`); };
  if (!y) { por('tela só no primeiro', 'abriu', 'não abriu'); continue; }
  const antes = mudou;
  const nx = new Map(x.numeros), ny = new Map(y.numeros);
  for (const n of new Set([...nx.keys(), ...ny.keys()])) if (nx.get(n) !== ny.get(n)) por(`número "${n}"`, nx.get(n) ?? 'não vem', ny.get(n) ?? 'não vem');
  if (x.contagem !== y.contagem) por('contagem do alto', x.contagem, y.contagem);
  const lx = linhasDe(x.texto), ly = linhasDe(y.texto);
  const saiu = [...lx].filter((l) => !ly.has(l)), entrou = [...ly].filter((l) => !lx.has(l));
  if (mudou === antes && (saiu.length || entrou.length)) por('texto', saiu.slice(0, 4).join(' / ') || '-', entrou.slice(0, 4).join(' / ') || '-');
  if (mudou === antes) iguais++;
}
for (const k of tb.keys()) if (!ta.has(k)) { mudou++; saida.push(`| ${cel(k.split('|')[0])} | ${cel(k.split('|')[1])} | | tela só no segundo | - | abriu |`); }
saida.push('', `Telas comparadas: ${ta.size}. Iguais: ${iguais}. Diferenças: ${mudou}.`, '');

if (existsSync(join(a, 'sonda.json')) && existsSync(join(b, 'sonda.json'))) {
  const chave = (l) => `${l.funcao}|${l.perfil}|${l.alvo}`;
  const sa = new Map(ler(a, 'sonda.json').map((l) => [chave(l), l])), sb = new Map(ler(b, 'sonda.json').map((l) => [chave(l), l]));
  saida.push('## Funções por perfil', '', `| Função | Perfil | Alvo | O que mudou | Banco ${nomes[0]} | Banco ${nomes[1]} |`, '|---|---|---|---|---|---|');
  let n = 0;
  const por = (l, oque, p, q) => { n++; saida.push(`| \`${l.funcao}\` | ${l.perfil} | ${l.alvo} | ${oque} | ${cel(p)} | ${cel(q)} |`); };
  for (const [k, x] of sa) {
    const y = sb.get(k);
    if (!y) { por(x, 'função saiu', x.codigo, '-'); continue; }
    if (x.codigo !== y.codigo) { por(x, 'resposta', x.codigo, y.codigo); continue; }
    const sai = x.campos.filter((c) => !y.campos.includes(c)), entra = y.campos.filter((c) => !x.campos.includes(c));
    if (sai.length || entra.length) por(x, 'campos da resposta', sai.length ? `só aqui: ${sai.join(', ')}` : '-', entra.length ? `só aqui: ${entra.join(', ')}` : '-');
  }
  for (const f of new Set([...sb.values()].filter((l) => !sa.has(chave(l))).map((l) => l.funcao))) { n++; saida.push(`| \`${f}\` | todos | | função nova | - | ${[...sb.values()].filter((l) => l.funcao === f && l.alvo === 'própria').map((l) => `${l.perfil}: ${l.codigo}`).join('; ')} |`); }
  saida.push('', `Funções e perfis comparados: ${sa.size}. Diferenças: ${n}.`, '');
}
writeFileSync(join(b, 'diferencas.md'), saida.join('\n'));
console.log(`Comparação ${nomes.join(' x ')}: ${ta.size} telas, ${mudou} diferenças de tela. Em ${join(b, 'diferencas.md')}`);
