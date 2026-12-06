/* web/js/componentes/aviso.js
   Aviso: confirmação curta com "Desfazer", no lugar de "tem certeza?".
   A ação só é gravada quando o aviso some. "Desfazer" cancela antes de gravar.
   Se a pessoa sai da página antes, a ação é gravada na hora. */
import { esc, html } from '../util.js';

// Com uma janela aberta, o resto da página fica inerte: o aviso nasce dentro da janela de cima.
function caixa() {
  const dono = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  let c = [...dono.children].find((x) => x.classList.contains('avisos'));
  if (!c) { c = html('<div class="avisos" role="status" aria-live="polite"></div>'); dono.append(c); }
  return c;
}

export function avisar(texto, { aoConfirmar = null, aoDesfazer = null, tempo = 6000 } = {}) {
  const el = html(`<div class="aviso"><p>${esc(texto)}</p></div>`);
  let feito = false;
  const concluir = (gravar) => {
    if (feito) return;
    feito = true;
    clearTimeout(relogio);
    document.removeEventListener('visibilitychange', aoSair);
    el.remove();
    if (gravar) aoConfirmar?.();
  };
  const aoSair = () => { if (document.visibilityState === 'hidden') concluir(true); };
  if (aoConfirmar) {
    const b = html('<button type="button" class="bt">Desfazer</button>');
    b.addEventListener('click', () => { concluir(false); aoDesfazer?.(); avisar('Ação desfeita.', { tempo: 2500 }); });
    el.append(b);
    document.addEventListener('visibilitychange', aoSair);
  }
  caixa().append(el);
  const relogio = setTimeout(() => concluir(true), tempo);
  return { fechar: () => concluir(true), desfazer: () => concluir(false) };
}
