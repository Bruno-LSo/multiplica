/* web/js/telas/ritmo.js
   A frase do ritmo até o prazo da meta, igual em Hoje e em Metas. A conta é ritmoDaMeta (regras.js) e está escrita no
   "?" das 2 telas. Cada número sai 1 vez, e a data do prazo fica com quem chama, que já a mostra. Vazia quando não há
   prazo, a meta já foi batida ou o banco não manda o dado. A frase inteira usa 1 unidade só: por dia, por semana ou por mês. */
import { fNum, plural } from '../formato.js';
import { noMesmoPeriodo, ritmoDaMeta } from '../regras.js';

const emDias = (n) => plural(n, 'dia', 'dias');

export function fraseDoRitmo({ total, meta, entradas7, dias }) {
  const r = ritmoDaMeta({ total, meta, entradas7, dias });
  if (!r) return '';
  if (r.passou) return `O prazo passou. ${r.chegaEm ? `No ritmo dos últimos 7 dias, a rede chega à meta em ${emDias(r.chegaEm)}.` : 'Ninguém entrou nos últimos 7 dias.'}`;
  // o que falta sobe e o que entra desce. Só os números que a frase diz escolhem o período
  const contas = [...(r.chegaEm ? [[r.entra, Math.floor]] : []), ...(dias ? [[r.precisa, Math.ceil]] : []), ...(dias && r.chegaEm && !r.chega ? [[r.falta, Math.ceil]] : [])];
  if (!contas.length) return 'O prazo é hoje. Ninguém entrou nos últimos 7 dias. Neste ritmo, a rede não chega à meta.';
  let { periodo, quantas } = noMesmoPeriodo(contas);
  // se a rede chega e os 2 se cruzam nesse arredondamento, os 2 vão ao mais próximo
  if (r.chega && quantas[1] > quantas[0]) ({ periodo, quantas } = noMesmoPeriodo(contas.map(([v]) => [v, Math.round])));
  const [entra, precisa, falta] = r.chegaEm ? quantas : [null, ...quantas];
  const pessoas = (q) => (q ? `${fNum(q)} ${q < 2 ? 'pessoa' : 'pessoas'} por ${periodo}` : `menos de 1 pessoa por ${periodo}`);
  const partes = [dias ? `Até o prazo, ${precisa >= 2 ? 'precisam' : 'precisa'} entrar ${pessoas(precisa)}.` : 'O prazo é hoje.'];
  if (!r.chegaEm) return `${partes[0]} Ninguém entrou nos últimos 7 dias. Neste ritmo, a rede não chega à meta.`;
  partes.push(`${entra >= 2 ? 'Entram' : 'Entra'} ${fNum(entra)} por ${periodo}.`);
  if (r.chega) partes.push(`Neste ritmo, a rede chega à meta ${dias ? `em ${emDias(r.chegaEm)}, ${r.chegaEm < dias ? 'antes do prazo' : 'no dia do prazo'}` : 'hoje'}.`);
  else {
    partes.push(`Neste ritmo, a rede chega à meta ${dias ? `em ${emDias(r.chegaEm)}, ` : ''}${emDias(r.depois)} depois do prazo.`);
    if (dias) partes.push(`Para chegar no prazo, ${falta >= 2 ? 'faltam' : 'falta'} mais ${pessoas(falta)}.`);
  }
  return partes.join(' ');
}
