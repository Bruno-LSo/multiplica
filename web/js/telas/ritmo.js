/* web/js/telas/ritmo.js
   A frase do ritmo até o prazo da meta, igual em Hoje e em Metas. A conta é ritmoDaMeta (regras.js) e está escrita no
   "?" das 2 telas. Vazia quando não há prazo, a meta já foi batida ou o banco não manda o dado. */
import { fData, fTaxas } from '../formato.js';
import { ritmoDaMeta } from '../regras.js';

export function fraseDoRitmo({ total, meta, ate, entradas7, dias }) {
  const r = ritmoDaMeta({ total, meta, entradas7, dias });
  if (!r) return '';
  if (r.passou) return `O prazo passou em ${fData(ate)}.`;
  const [precisa, entra] = fTaxas(r.precisa, r.entra);
  return `Até o prazo, precisam entrar ${precisa} pessoas por dia. Entram ${entra} por dia. Neste ritmo, a rede ${r.chega ? 'chega' : 'não chega'} à meta no prazo.`;
}
