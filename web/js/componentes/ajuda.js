/* web/js/componentes/ajuda.js
   Ajuda: o "?" de cada seção. Abre o texto numa janela no centro.
   texto: lista de parágrafos, ou { oque, como, exemplo } para o modelo "O que é, Como usar, Exemplo".
   fontes: [[nome, endereço]], com link que abre em outra aba. */
import { esc } from '../util.js';
import { abrirJanela } from './janela.js';

const PARTES = [['oque', 'O que é'], ['como', 'Como usar'], ['exemplo', 'Exemplo']];
const corpo = (texto) => (Array.isArray(texto)
  ? texto.map((p) => `<p>${esc(p)}</p>`).join('')
  : PARTES.filter(([k]) => texto[k]).map(([k, n]) => `<h3>${n}</h3><p>${esc(texto[k])}</p>`).join('')
    + (texto.fontes ? `<h3>Fonte</h3>${texto.fontes.map(([n, url]) => `<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(n)}</a></p>`).join('')}` : ''));

export function Ajuda(titulo, texto) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bt-ajuda';
  b.textContent = '?';
  b.setAttribute('aria-label', `Ajuda: ${titulo}`);
  b.addEventListener('click', () => abrirJanela({ titulo, estreita: true, conteudo: `<div class="texto">${corpo(texto)}</div>` }));
  return b;
}
