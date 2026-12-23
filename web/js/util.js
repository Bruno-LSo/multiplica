/* web/js/util.js: pequenas ferramentas usadas por todas as telas. */

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

const MAPA_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAPA_ESC[c]);

export const fNum = new Intl.NumberFormat('pt-BR');
export const fData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
export const fDataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const fDia = (iso) => fData.format(new Date(iso + 'T12:00:00'));

// reais no padrão brasileiro: R$ 1.250,50
const fMoeda = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fReais = (n) => `R$ ${fMoeda.format(n ?? 0)}`;
// data aaaa-mm-dd como dd/mm/aaaa
export const fDataCompleta = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

export const plural = (n, um, varios) => `${fNum.format(n)} ${n === 1 ? um : varios}`;

export const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Cria elemento a partir de HTML. Use só com texto já passado por esc().
export function html(texto) {
  const t = document.createElement('template');
  t.innerHTML = texto.trim();
  return t.content.firstElementChild;
}

// "Renata Lobo" vira "RL"; 1 nome só dá 1 letra
export const iniciais = (nome) => { const p = String(nome || '').trim().split(/\s+/).filter(Boolean); return ((p[0]?.[0] || '') + (p.length > 1 ? p.at(-1)[0] : '')).toUpperCase(); };

let seq = 0;
export const novoId = (prefixo) => `${prefixo}-${++seq}`;

// Anúncio para leitor de tela, numa região já presente na página.
export function anunciar(texto) {
  let r = document.getElementById('anuncio');
  if (!r) { r = html('<p id="anuncio" class="so-leitor" role="status" aria-live="polite"></p>'); document.body.append(r); }
  r.textContent = '';
  setTimeout(() => { r.textContent = texto; }, 30);
}

// Link de convite em partes: a linha quebra só depois da barra e depois de cada hífen do slug, nunca no meio da palavra.
export function linkHtml(url) {
  const sem = url.replace(/^https?:\/\//, '');
  const i = sem.lastIndexOf('/');
  return `<span>${esc(sem.slice(0, i + 1))}</span><wbr><span class="slug">${sem.slice(i + 1).split('-').map(esc).join('-<wbr>')}</span>`;
}
