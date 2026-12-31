/* web/js/componentes/faixa-filtros.js
   A faixa de filtros do cabeçalho, uma só para a Rede, Convites e os assuntos de Gestão.
   Até 1240 px, os ligados e o "Limpar filtros" ficam na caixa de cima, e os desligados, na de baixo. As 2 quebram linha:
   todo filtro fica à vista e inteiro. Mais larga que isso, os 2 lugares somem no desenho e vale a ordem de sempre.
   Abaixo de 600 px, em toda tela, os desligados saem do cabeçalho: el.botao ("Filtros", ou "Filtros (2)" com 2
   ligados) abre a janela com todos (aoAbrir). A tela põe el.botao ao lado da busca. Os ligados continuam à vista, com o "x".
   Ainda abaixo de 600 px, com 2 ligados ou mais, as etiquetas ocupam 1 linha (caber): as que cabem, inteiras, e "+2", que abre a
   mesma janela. Se nenhuma cabe, fica só "Filtros (3)". "Limpar filtros" entra nessa linha se couber; a janela sempre tem o dela.
   Com 1 ligado que não cabe ao lado do vizinho, a etiqueta fica só com o valor ("Quociente eleitoral"); o leitor de tela ouve o campo.
   Se nem o valor cabe, ele fica em 2 linhas dentro da etiqueta, sem partir palavra. Se a palavra maior não cabe, a ação vizinha
   ("Novo cenário") também fica em 2 linhas. Se nem assim cabe, a etiqueta desce.
   arrumar(pecas): põe cada peça no lugar dela. Sem argumento, usa as mesmas peças, que mudaram de estado. */
import { html } from '../util.js';

// peça: botão .toque, .toque-duplo (escolha com "x"), etiquetas (.chips) ou Limpar filtros. "Mais filtros" nunca é filtro ligado.
const estaLigada = (p) => (p.matches('.toque') ? p.getAttribute('aria-pressed') === 'true' && p.getAttribute('aria-disabled') !== 'true'
  : p.matches('.toque-duplo') ? p.classList.contains('ligado') : !p.hidden);

export function FaixaFiltros({ aoAbrir }) {
  const estreita = matchMedia('(max-width: 1240px)'), celular = matchMedia('(max-width: 599.98px)');
  const el = html('<div class="rede-filtros" role="group" aria-label="Filtros"><div class="ligados"></div><div class="faixa"></div></div>');
  const [ligados, faixa] = el.children;
  const botao = html('<button type="button" class="toque bt-filtros" data-filtros aria-haspopup="dialog" hidden>Filtros</button>');
  botao.addEventListener('click', () => aoAbrir(botao));
  el.botao = botao;
  const mais = html('<button type="button" class="toque mais-ligados" data-mais-ligados aria-haspopup="dialog"></button>');
  mais.addEventListener('click', (e) => { e.stopPropagation(); aoAbrir(mais); });
  // a largura do desenho parado: getBoundingClientRect() vem menor enquanto a tela entra com escala (js/efeitos.js, trocarTela)
  const largura = (e) => parseFloat(getComputedStyle(e).width) || 0;
  function caber() {
    const topo = el.parentElement, limpar = ligados.querySelector(':scope > [data-limpar]:not([hidden])');
    const etiquetas = [...ligados.children].filter((p) => p !== limpar && !p.hidden).flatMap((p) => (p.matches('.chips') ? [...p.children] : [p]));
    const uma = celular.matches && etiquetas.length > 1;
    topo?.classList.toggle('em-linha', uma);
    for (const p of [...etiquetas, ...(limpar ? [limpar] : [])]) p.classList.remove('fora', 'curta', 'dupla');
    topo?.querySelector('.rede-acoes')?.classList.remove('dupla');
    if (!celular.matches || !etiquetas.length || !topo?.clientWidth) return;
    const s = getComputedStyle(topo), vao = parseFloat(s.columnGap) || 0, linha = topo.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    // quem divide a linha com as etiquetas: na Rede, a busca; em Convites e Gestão, a ação principal ou, sem busca, o botão Filtros
    const busca = topo.querySelector('.rede-busca:not([hidden])'), acao = topo.querySelector('.rede-acoes'), naRede = !topo.closest('.painel');
    const vizinhos = naRede ? (uma && busca ? [parseFloat(getComputedStyle(busca).minWidth)] : []) : [...(acao ? [largura(acao)] : []), ...(busca ? [] : [largura(botao)])];
    let livre = vizinhos.reduce((resta, w) => (w + vao < resta ? resta - w - vao : linha - w - vao), linha);
    if (!uma) { // 1 filtro: a etiqueta fica sempre, na linha do vizinho ou na de baixo
      let w = largura(etiquetas[0]);
      if (w > livre) {
        const e = etiquetas[0], umaLinha = parseFloat(getComputedStyle(e).minHeight) || botao.offsetHeight, serve = () => largura(e) <= livre && e.offsetHeight <= umaLinha + 1;
        const tentar = () => { e.classList.remove('dupla'); if (!serve()) e.classList.add('dupla'); return serve(); };
        e.classList.add('curta');
        let coube = tentar();
        if (!coube && acao) {
          const antes = largura(acao);
          acao.classList.add('dupla');
          livre += antes - largura(acao);
          coube = acao.offsetHeight <= umaLinha + 1 && tentar();
          if (!coube) { livre -= antes - largura(acao); acao.classList.remove('dupla'); }
        }
        if (coube) w = largura(e); else e.classList.remove('curta', 'dupla');
      }
      if (limpar) limpar.classList.toggle('fora', w + vao + largura(limpar) > (w <= livre ? livre : linha));
      return;
    }
    mais.textContent = `+${etiquetas.length}`;
    ligados.insertBefore(mais, limpar);
    const larguras = etiquetas.map(largura), doMais = largura(mais) + vao, soma = larguras.reduce((t, w) => t + w + vao, -vao);
    // na Rede, o botão Filtros também precisa de lugar quando não há "+2"
    const tudo = soma + (naRede ? largura(botao) + vao : 0) <= livre;
    if (!tudo) livre -= doMais;
    let resto = livre;
    const fora = tudo ? [] : etiquetas.filter((p, i) => { if (larguras[i] > resto) return true; resto -= larguras[i] + vao; return false; });
    if (tudo) resto = livre - soma - vao - (naRede ? largura(botao) + vao : 0);
    for (const p of fora) p.classList.add('fora');
    limpar?.classList.toggle('fora', fora.length === etiquetas.length || largura(limpar) > resto);
    if (!fora.length || fora.length === etiquetas.length) { mais.remove(); return; }
    mais.textContent = `+${fora.length}`;
    mais.setAttribute('aria-label', `+${fora.length} ${fora.length === 1 ? 'filtro ligado' : 'filtros ligados'}: ${fora.map((p) => p.textContent.replace('×', '').trim()).join('; ')}. Abrir os filtros`);
  }
  let pecas = [];
  el.arrumar = (novas = pecas) => {
    const foco = document.activeElement, focoAqui = el.contains(foco) || foco === botao;
    pecas = novas;
    mais.remove();
    for (const [caixa, dela] of [[ligados, true], [faixa, false]]) {
      const suas = pecas.filter((p) => (estreita.matches && estaLigada(p)) === dela);
      if (suas.length !== caixa.children.length || suas.some((p, i) => caixa.children[i] !== p)) caixa.replaceChildren(...suas);
    }
    const controles = pecas.filter((p) => p.matches('.toque, .toque-duplo'));
    faixa.hidden = celular.matches && controles.length > 0;
    botao.hidden = !faixa.hidden;
    const n = controles.filter(estaLigada).length + pecas.filter((p) => p.matches('.chips')).reduce((s, p) => s + p.children.length, 0);
    botao.textContent = n ? `Filtros (${n})` : 'Filtros';
    el.classList.toggle('vazia', faixa.hidden && !ligados.children.length);
    if (el.parentElement) vigia.observe(el.parentElement);
    caber();
    // mudar de caixa tira o foco; o filtro que foi para a janela deixa o foco no botão dela
    if (focoAqui && (foco !== document.activeElement || !foco.checkVisibility())) (foco.isConnected && foco.checkVisibility() ? foco : abre()).focus({ preventScroll: true });
  };
  const abre = () => (mais.isConnected && !botao.checkVisibility() ? mais : botao);
  // o lugar do foco depois de limpar tudo: o botão da janela, ou o que a tela pedir
  el.focar = (senao) => (botao.hidden ? senao || faixa.querySelector('button') : abre())?.focus();
  for (const m of [estreita, celular]) m.addEventListener('change', function mudouLargura() { if (el.isConnected) el.arrumar(); else m.removeEventListener('change', mudouLargura); });
  // a largura do cabeçalho (ao entrar na tela, ao girar o aparelho) e a letra que chega depois mudam o que cabe
  let antes = 0;
  const vigia = new ResizeObserver(([{ contentRect: { width } }]) => { if (celular.matches && width && width !== antes) el.arrumar(); antes = width; });
  document.fonts?.ready.then(() => { if (el.isConnected && celular.matches) el.arrumar(); });
  return el;
}
