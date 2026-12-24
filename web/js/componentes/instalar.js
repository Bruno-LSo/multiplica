/* web/js/componentes/instalar.js
   Instalar o aplicativo. O botão só aparece quando dá para instalar: o navegador mandou beforeinstallprompt, ou o
   aparelho é iPhone ou iPad, onde esse evento não existe e o botão abre o passo a passo. Instalado, o botão some.
   O Voltar do aparelho: no aplicativo instalado em navegador sem CloseWatcher, ele fecha a janela antes de trocar de tela. */
import { html } from '../util.js';
import { icone } from './icones.js';
import { abrirJanela, voltarJanela, paginasAbertas } from './janela.js';

export const NOME = 'Instalar o aplicativo';
let pedido = null; // o beforeinstallprompt guardado; serve 1 vez
let feito = false;
const botoes = new Set();

export const instalado = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches;
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const podeInstalar = () => !feito && !instalado() && (!!pedido || apple());

function atualizar() {
  for (const b of botoes) if (b.isConnected || !b.visto) { b.hidden = !podeInstalar(); b.visto ||= b.isConnected; } else botoes.delete(b);
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e; atualizar(); });
addEventListener('appinstalled', () => { pedido = null; feito = true; atualizar(); });

function passoAPasso(origem) {
  const corpo = html(`<div class="instalar"><p class="apoio">No iPhone e no iPad, a instalação sai do menu Compartilhar do navegador.</p><ol>
      <li><span class="ic">${icone('compartilhar')}</span><span>Toque em <b>Compartilhar</b>, na barra do navegador. No Safari, ele pode estar dentro do botão com 3 pontos.</span></li>
      <li><span class="ic">${icone('incluir')}</span><span>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</span></li>
      <li><span class="ic">${icone('ligado')}</span><span>Deixe <b>Abrir como App da Web</b> ligado.</span></li>
      <li><span class="ic">${icone('certo')}</span><span>Toque em <b>Adicionar</b>.</span></li></ol>
      <p class="nota">O link abriu dentro de outro aplicativo, como o WhatsApp? Abra este endereço no Safari primeiro.</p></div>`);
  return abrirJanela({ titulo: NOME, estreita: true, conteudo: corpo, origem });
}

export async function instalar(origem = null) {
  if (!pedido) { passoAPasso(origem); return; }
  const p = pedido;
  pedido = null;
  await p.prompt();
  await p.userChoice;
  atualizar(); // recusou: o botão volta quando o navegador mandar o evento de novo
}

export function botaoInstalar(classe = 'bt sec cheio') {
  const b = html(`<button type="button" class="${classe}" data-instalar><span class="ic">${icone('baixar')}</span><span class="nome">${NOME}</span></button>`);
  b.hidden = !podeInstalar();
  b.addEventListener('click', () => instalar(b));
  botoes.add(b);
  return b;
}

// Com CloseWatcher (Chrome do Android), o próprio navegador fecha a janela no Voltar. Sem ele, 1 passo a mais no
// histórico faz o mesmo papel.
export function voltarFechaJanela() {
  if ('CloseWatcher' in window || !instalado()) return;
  let passo = false;
  const guardar = () => { if (!passo) { history.pushState(history.state, ''); passo = true; } };
  addEventListener('multiplica:janela', guardar);
  addEventListener('popstate', () => {
    if (!passo) return;
    passo = false;
    if (!paginasAbertas()) return;
    voltarJanela();
    if (paginasAbertas()) guardar();
  });
}
