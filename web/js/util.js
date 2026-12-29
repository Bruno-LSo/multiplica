/* web/js/util.js: pequenas ferramentas usadas por todas as telas. */

export const $ = (sel, raiz = document) => raiz.querySelector(sel);

const MAPA_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAPA_ESC[c]);

// o nome de uma chave numa lista [[chave, nome]]; chave fora da lista aparece como veio
export const nomeDe = (lista, chave) => lista.find(([k]) => k === chave)?.[1] || chave;

export const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// só o miolo rola: a volta ao alto é dele (base.css, "casca")
export const rolarAoAlto = () => document.querySelectorAll('body > main, .conteudo, .rede-miolo').forEach((el) => el.scrollTo(0, 0));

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
// e-mail longo em tela estreita: a linha quebra depois do @, nunca no meio de uma palavra
export const emailHtml = (email) => esc(email).replace('@', '@<wbr>');
