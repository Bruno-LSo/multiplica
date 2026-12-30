/* web/js/componentes/faixa-filtros.js
   A faixa de filtros do cabeçalho, uma só para a Rede, Convites e os assuntos de Gestão.
   Até 1240 px, os ligados e o "Limpar filtros" ficam na caixa de cima, e os desligados, na de baixo. As 2 quebram linha:
   todo filtro fica à vista e inteiro. Mais larga que isso, os 2 lugares somem no desenho e vale a ordem de sempre.
   Abaixo de 600 px, com 4 controles ou mais, os desligados saem do cabeçalho: el.botao ("Filtros", ou "Filtros (2)" com 2
   ligados) abre a janela com todos (aoAbrir). A tela põe el.botao ao lado da busca. Os ligados continuam à vista, com o "x".
   minimo: 1 nas telas em que a lista não cabia abaixo do cabeçalho (Gastos e Equipe).
   arrumar(pecas): põe cada peça no lugar dela. Sem argumento, usa as mesmas peças, que mudaram de estado. */
import { html } from '../util.js';

// peça: botão .toque, .toque-duplo (escolha com "x"), etiquetas (.chips) ou Limpar filtros. "Mais filtros" nunca é filtro ligado.
const estaLigada = (p) => (p.matches('.toque') ? p.getAttribute('aria-pressed') === 'true' && p.getAttribute('aria-disabled') !== 'true'
  : p.matches('.toque-duplo') ? p.classList.contains('ligado') : !p.hidden);
const MUITOS = 4; // a partir daqui, a tela de celular guarda os desligados na janela

export function FaixaFiltros({ aoAbrir, minimo = MUITOS }) {
  const estreita = matchMedia('(max-width: 1240px)'), celular = matchMedia('(max-width: 599.98px)');
  const el = html('<div class="rede-filtros" role="group" aria-label="Filtros"><div class="ligados"></div><div class="faixa"></div></div>');
  const [ligados, faixa] = el.children;
  const botao = html('<button type="button" class="toque bt-filtros" data-filtros aria-haspopup="dialog" hidden>Filtros</button>');
  botao.addEventListener('click', () => aoAbrir(botao));
  el.botao = botao;
  let pecas = [];
  el.arrumar = (novas = pecas) => {
    const foco = document.activeElement, focoAqui = el.contains(foco) || foco === botao;
    pecas = novas;
    for (const [caixa, dela] of [[ligados, true], [faixa, false]]) {
      const suas = pecas.filter((p) => (estreita.matches && estaLigada(p)) === dela);
      if (suas.length !== caixa.children.length || suas.some((p, i) => caixa.children[i] !== p)) caixa.replaceChildren(...suas);
    }
    const controles = pecas.filter((p) => p.matches('.toque, .toque-duplo'));
    faixa.hidden = celular.matches && controles.length >= minimo;
    botao.hidden = !faixa.hidden;
    const n = controles.filter(estaLigada).length + pecas.filter((p) => p.matches('.chips')).reduce((s, p) => s + p.children.length, 0);
    botao.textContent = n ? `Filtros (${n})` : 'Filtros';
    el.classList.toggle('vazia', faixa.hidden && !ligados.children.length);
    // mudar de caixa tira o foco; o filtro que foi para a janela deixa o foco no botão dela
    if (focoAqui && foco !== document.activeElement) (foco.isConnected && foco.checkVisibility() ? foco : botao).focus({ preventScroll: true });
  };
  // o lugar do foco depois de limpar tudo: o botão da janela, ou o que a tela pedir
  el.focar = (senao) => (botao.hidden ? senao || faixa.querySelector('button') : botao)?.focus();
  for (const m of [estreita, celular]) m.addEventListener('change', function mudouLargura() { if (el.isConnected) el.arrumar(); else m.removeEventListener('change', mudouLargura); });
  return el;
}
