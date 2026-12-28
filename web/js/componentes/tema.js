/* web/js/componentes/tema.js
   Tema claro (o padrão) e escuro azul-marinho. A escolha fica guardada no navegador.
   O <head> de cada página aplica o tema antes de pintar; aqui ficam a troca, o botão e o logo de cada tema. */

import { NOME_PRODUTO } from '../config.js';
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

// Símbolo da marca: o ícone do aplicativo em poucas formas (2 barras em relevo sobre vidro), legível em 24 px. Cores em tokens.css.
export const SIMBOLO = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="7.5" style="fill:var(--logo-vidro)"/><g fill="none" stroke-width="7" stroke-linecap="round"><path d="M10 11.4l12 12" style="stroke:var(--logo-a2)"/><path d="M10 9.4l12 12" style="stroke:var(--logo-a)"/><path d="M10 23.4l12-12" style="stroke:var(--logo-b2)"/><path d="M10 21.4l12-12" style="stroke:var(--logo-b)"/></g></svg>';

export const marcaHtml = (href) => href
  ? `<a class="marca" href="${href}">${SIMBOLO}<span>${NOME_PRODUTO}</span></a>`
  : `<span class="marca">${SIMBOLO}<span>${NOME_PRODUTO}</span></span>`;
