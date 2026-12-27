/* web/js/componentes/faixa-filtros.js
   A faixa de filtros do cabeçalho, uma só para a Rede, Convites e os assuntos de Gestão.
   Até 1240 px, os filtros desligados rolam de lado. Os ligados e o "Limpar filtros" ficam na caixa de cima, que quebra
   linha: sempre à vista e inteiros. Mais larga que isso, os 2 lugares somem no desenho e vale a ordem de sempre.
   arrumar(pecas): põe cada peça no lugar dela. Sem argumento, usa as mesmas peças, que mudaram de estado. */
import { html } from '../util.js';

// peça: botão .toque, .toque-duplo (escolha com "x"), etiquetas (.chips) ou Limpar filtros. "Mais filtros" nunca é filtro ligado.
const estaLigada = (p) => (p.matches('.toque') ? p.getAttribute('aria-pressed') === 'true' && p.getAttribute('aria-disabled') !== 'true'
  : p.matches('.toque-duplo') ? p.classList.contains('ligado') : !p.hidden);

export function FaixaFiltros() {
  const estreita = matchMedia('(max-width: 1240px)');
  const el = html('<div class="rede-filtros" role="group" aria-label="Filtros"><div class="ligados"></div><div class="faixa"></div></div>');
  const [ligados, faixa] = el.children;
  let pecas = [];
  el.arrumar = (novas = pecas) => {
    const foco = document.activeElement;
    pecas = novas;
    for (const [caixa, dela] of [[ligados, true], [faixa, false]]) {
      const suas = pecas.filter((p) => (estreita.matches && estaLigada(p)) === dela);
      if (suas.length !== caixa.children.length || suas.some((p, i) => caixa.children[i] !== p)) caixa.replaceChildren(...suas);
    }
    faixa.scrollLeft = 0;
    if (foco !== document.activeElement && el.contains(foco)) foco.focus({ preventScroll: true }); // mudar de caixa tira o foco
  };
  estreita.addEventListener('change', function mudouLargura() { if (el.isConnected) el.arrumar(); else estreita.removeEventListener('change', mudouLargura); });
  return el;
}
