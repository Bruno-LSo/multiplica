/* web/js/componentes/secao.js: seção com título e, quando há, o "?" de ajuda; e o título que abre e fecha. */
import { esc, html } from '../util.js';
import { Ajuda } from './ajuda.js';
import { icone } from './icones.js';

export function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// O título que abre e fecha, um só para a aplicação: a seta da árvore de Quem trouxe quem, que vira ao abrir, e aria-expanded.
export function tituloQueAbre(titulo, conteudo, aberto = false) {
  const el = html(`<details class="dias-link"${aberto ? ' open' : ''}><summary aria-expanded="${aberto}">${icone('ramo')}${esc(titulo)}</summary></details>`);
  el.append(conteudo);
  el.addEventListener('toggle', () => el.firstElementChild.setAttribute('aria-expanded', String(el.open)));
  return el;
}
