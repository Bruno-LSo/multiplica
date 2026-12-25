/* web/js/telas/liderancas.js
   Colunas do filtro Lideranças, na Lista: entradas em 14 dias, Na rede e Ver a rede. liderancas_listar já traz os 2
   números de cada liderança e a ordem: mais entradas em 14 dias primeiro. */
import { fNum, plural } from '../formato.js';
import { esc } from '../util.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { COLUNAS } from './lista-pessoas.js';

export const ORDEM = 'Da mais ativa para a menos ativa: mais entradas na rede em 14 dias primeiro.';

// numeros: metricas(), com o nome de cada número
export function colunasDeLiderancas(numeros) {
  const numero = (campo, nome, rotulo) => ({ campo, nome, num: true,
    formato: (l) => `<button type="button" class="bt link" data-lider="${campo}" aria-label="${esc(rotulo(l[campo], l.nome || 'esta pessoa'))}">${fNum(l[campo])}</button>` });
  return [COLUNAS.nome, COLUNAS.cidade, COLUNAS.celular, COLUNAS.papel,
    numero('novos_14d', numeros.novos_14d.rotulo, (n, quem) => `Ver ${plural(n, 'pessoa que entrou', 'pessoas que entraram')} na rede de ${quem} em 14 dias`),
    numero('rede', 'Na rede', (n, quem) => `Ver ${plural(n, 'pessoa', 'pessoas')} da rede de ${quem}`),
    { campo: 'id', nome: 'Árvore', formato: (l) => `<button type="button" class="bt link" data-ver-rede aria-label="Ver a rede de ${esc(l.nome || 'esta pessoa')}">Ver a rede</button>` }];
}

export function ligarLiderancas({ ctx, lista, verRede, numeros }) {
  lista.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lider], [data-ver-rede]');
    if (!b) return;
    const tr = b.closest('tr'), id = tr.dataset.k, nome = tr.querySelector('.linha-abrir').textContent.trim();
    if ('verRede' in b.dataset) { verRede(id); return; }
    const novos = b.dataset.lider === 'novos_14d';
    abrirListaPessoas({ ctx, filtro: { sub_rede_de: id, ...(novos ? { chave: 'novos_14d' } : {}) }, titulo: `Rede de ${nome}${novos ? `: ${numeros.novos_14d.rotulo}` : ''}`, origem: b });
  });
}
