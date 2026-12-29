/* web/js/componentes/aviso.js
   Aviso: confirmação curta com "Desfazer", no lugar de "tem certeza?".
   A ação só é gravada quando o aviso some. "Desfazer" cancela antes de gravar.
   Se a pessoa sai da página antes, a ação é gravada na hora. */
import { esc, html } from '../util.js';

// O aviso tem linha própria na página, entre o miolo e a barra do rodapé: não cobre nada.
// Com uma janela aberta, o resto da página fica inerte: o aviso nasce no pé da janela de cima.
const pagina = () => document.getElementById('app') || document.body;
function caixa(dono = [...document.querySelectorAll('dialog[open]')].at(-1) || pagina()) {
  let c = [...dono.children].find((x) => x.classList.contains('avisos'));
  if (!c) { c = html('<div class="avisos" role="status" aria-live="polite"></div>'); dono.insertBefore(c, dono.querySelector(':scope > .barra')); }
  return c;
}

export function avisar(texto, { aoConfirmar = null, aoDesfazer = null, acao = null, tempo = 6000 } = {}) {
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
  if (acao) {
    const b = html(`<button type="button" class="bt">${esc(acao.rotulo)}</button>`);
    b.addEventListener('click', () => { concluir(false); acao.aoClicar(); });
    el.append(b);
  }
  caixa().append(el);
  const relogio = setTimeout(() => concluir(true), tempo);
  return { fechar: () => concluir(true), desfazer: () => concluir(false) };
}

// Aviso que fica até a pessoa decidir: a ação e "Depois". Nasce na página, nunca por cima de uma janela aberta.
export function avisoFixo(texto, { rotulo, aoClicar }) {
  const el = html(`<div class="aviso fixo"><p>${esc(texto)}</p><button type="button" class="bt" data-agora>${esc(rotulo)}</button><button type="button" class="bt" data-depois>Depois</button></div>`);
  el.querySelector('[data-agora]').addEventListener('click', aoClicar);
  el.querySelector('[data-depois]').addEventListener('click', () => el.remove());
  caixa(pagina()).append(el);
  return { fechar: () => el.remove() };
}
