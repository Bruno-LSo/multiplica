/* web/js/componentes/ajuda.js
   Ajuda: o "?" de cada seção. Abre o texto numa janela no centro. */
import { esc } from '../util.js';
import { abrirJanela } from './janela.js';

export function Ajuda(titulo, paragrafos) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bt-ajuda';
  b.textContent = '?';
  b.setAttribute('aria-label', `Ajuda: ${titulo}`);
  b.addEventListener('click', () => abrirJanela({ titulo, estreita: true, conteudo: `<div class="texto">${paragrafos.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` }));
  return b;
}
