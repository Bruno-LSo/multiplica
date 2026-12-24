/* web/js/componentes/secao.js: seção com título e, quando há, o "?" de ajuda. */
import { esc, html } from '../util.js';
import { Ajuda } from './ajuda.js';

export function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}
