/* web/js/componentes/tema.js
   Tema claro (o padrão) e escuro azul-marinho. A escolha fica guardada no navegador.
   O <head> de cada página aplica o tema antes de pintar; aqui ficam a troca, o botão e o logo de cada tema. */

import { icone } from './icones.js';

const CHAVE = 'multiplica.tema';

export const temaAtual = () => document.documentElement.dataset.tema || 'claro';

export function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  localStorage.setItem(CHAVE, tema);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
  meta.content = getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim(); // a cor mora em tokens.css
  document.querySelectorAll('[data-botao-tema]').forEach(atualizarBotao);
}

function atualizarBotao(b) {
  const escuro = temaAtual() === 'escuro';
  b.querySelector('.nome').textContent = escuro ? 'Usar tema claro' : 'Usar tema escuro';
}

// Botão que troca o tema. classe: classes extras do botão.
export function botaoTema(classe = 'bt fantasma') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = classe;
  b.dataset.botaoTema = '';
  b.innerHTML = `<span class="ic">${icone('tema')}</span><span class="nome"></span>`;
  b.addEventListener('click', () => aplicarTema(temaAtual() === 'escuro' ? 'claro' : 'escuro'));
  atualizarBotao(b);
  return b;
}

// Símbolo da marca: o × de duas pessoas. As cores vêm de --logo-a e --logo-b, uma dupla por tema.
export const SIMBOLO = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">'
  + '<path d="M15 53 L40 28" style="stroke:var(--logo-a)" stroke-width="10" stroke-linecap="round" fill="none"/>'
  + '<circle cx="50" cy="16" r="7.5" style="fill:var(--logo-a)"/>'
  + '<path d="M49 53 L24 28" style="stroke:var(--logo-b)" stroke-width="10" stroke-linecap="round" fill="none"/>'
  + '<circle cx="14" cy="16" r="7.5" style="fill:var(--logo-b)"/></svg>';

export const marcaHtml = (href) => href
  ? `<a class="marca" href="${href}">${SIMBOLO}<span>Multiplica</span></a>`
  : `<span class="marca">${SIMBOLO}<span>Multiplica</span></span>`;
