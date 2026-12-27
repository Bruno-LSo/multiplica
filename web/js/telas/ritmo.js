/* web/js/telas/ritmo.js
   A frase do ritmo até o prazo da meta, igual em Hoje e em Metas. A conta é ritmoDaMeta (regras.js) e está escrita no
   "?" das 2 telas. Cada número sai 1 vez, e a data do prazo fica com quem chama, que já a mostra. Vazia quando não há
   prazo, a meta já foi batida ou o banco não manda o dado. */
import { fNum, plural } from '../formato.js';
import { porPeriodo, ritmoDaMeta } from '../regras.js';

const pessoas = (x) => (x ? `${fNum(x.quantas)} ${x.quantas < 2 ? 'pessoa' : 'pessoas'} por ${x.periodo}` : 'menos de 1 pessoa por mês');
const muitas = (x) => x?.quantas >= 2;
const emDias = (n) => plural(n, 'dia', 'dias');

export function fraseDoRitmo({ total, meta, entradas7, dias }) {
  const r = ritmoDaMeta({ total, meta, entradas7, dias });
  if (!r) return '';
  if (r.passou) return `O prazo passou. ${r.chegaEm ? `No ritmo dos últimos 7 dias, a rede chega à meta em ${emDias(r.chegaEm)}.` : 'Ninguém entrou nos últimos 7 dias.'}`;
  let precisa = porPeriodo(r.precisa), entra = porPeriodo(r.entra, Math.floor);
  // o que falta sobe e o que entra desce; se a rede chega e os 2 se cruzam nesse arredondamento, os 2 vão ao mais próximo
  if (r.chega && precisa?.periodo === entra.periodo && precisa.quantas > entra.quantas) [precisa, entra] = [r.precisa, r.entra].map((v) => porPeriodo(v, Math.round));
  const partes = [dias === 0 ? 'O prazo é hoje.' : `Até o prazo, ${muitas(precisa) ? 'precisam' : 'precisa'} entrar ${pessoas(precisa)}.`];
  if (!r.chegaEm) return `${partes[0]} Ninguém entrou nos últimos 7 dias. Neste ritmo, a rede não chega à meta.`;
  partes.push(`${muitas(entra) ? 'Entram' : 'Entra'} ${fNum(entra.quantas)} por ${entra.periodo}.`);
  if (r.chega) partes.push(`Neste ritmo, a rede chega à meta ${dias === 0 ? 'hoje' : `em ${emDias(r.chegaEm)}, ${r.chegaEm < dias ? 'antes do prazo' : 'no dia do prazo'}`}.`);
  else {
    partes.push(`Neste ritmo, a rede chega à meta ${dias === 0 ? '' : `em ${emDias(r.chegaEm)}, `}${emDias(r.depois)} depois do prazo.`);
    const falta = porPeriodo(r.falta);
    if (dias > 0) partes.push(`Para chegar no prazo, ${muitas(falta) ? 'faltam' : 'falta'} mais ${pessoas(falta)}.`);
  }
  return partes.join(' ');
}
