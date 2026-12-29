/* web/js/componentes/encher.js
   Tela larga (1920 px ou mais) com pouco conteúdo: aumenta o conteúdo por igual (letra, número, ícone e espaço juntos, sem
   deformar) até ele ocupar a altura do miolo, com limite de 1,6 vez. O resto da altura vai para as linhas da grade, em
   css/app.css, "tela larga". O tamanho achado fica em --z, no miolo. Conteúdo que já enche a tela não muda.
   app.js só carrega este arquivo em tela larga. O celular não paga por ele. */
const LARGA = matchMedia('(min-width: 1920px)');
const PASSOS = 12; // de 1 a 1,6, de 0,05 em 0,05
// texto que muda enquanto a pessoa usa a tela não refaz a conta: o tamanho não pula debaixo do ponteiro
const PARADO = 'form, details, button, .retorno, .contagem, .dia-foco, .rede-topo, [aria-live]';

export function encher(conteudo) {
  let pedido = 0;
  const ajustar = () => {
    pedido = 0;
    if (!LARGA.matches) { conteudo.style.removeProperty('--z'); return; }
    const miolo = conteudo.querySelector('.rede:only-child:not(.tudo-rola) > .rede-miolo') || conteudo;
    const cabe = (n) => { conteudo.style.setProperty('--z', String(1 + n * 0.05)); return miolo.scrollHeight <= miolo.clientHeight + 1 && miolo.scrollWidth <= miolo.clientWidth + 1; };
    let sim = 0, nao = PASSOS + 1;
    while (nao - sim > 1) { const n = (sim + nao) >> 1; if (cabe(n)) sim = n; else nao = n; }
    cabe(sim);
  };
  const pedir = () => { pedido ||= requestAnimationFrame(ajustar); };
  new MutationObserver((l) => { if (l.some((m) => !m.target.closest?.(PARADO))) pedir(); }).observe(conteudo, { childList: true, subtree: true });
  new ResizeObserver(pedir).observe(conteudo);
  document.fonts?.ready.then(pedir);
  pedir();
}
