/* web/js/componentes/janela.js
   Janela: detalhe no centro da tela. Fecha por "Fechar", por Esc e por clique que desce e sobe fora dela.
   Clicar dentro e arrastar para fora não fecha. Ao fechar, o foco volta para quem abriu.
   origem: elemento de onde a janela nasce (o cartão de número), para o movimento de abrir. */
import { esc, novoId, semMovimento } from '../util.js';

export function abrirJanela({ titulo, conteudo, estreita = false, origem = null, aoFechar = null }) {
  const quemAbriu = document.activeElement;
  const id = novoId('janela');
  const d = document.createElement('dialog');
  d.className = 'janela' + (estreita ? ' estreita' : '');
  d.setAttribute('aria-labelledby', id + '-t');
  d.innerHTML = `<div class="janela-topo"><h2 id="${id}-t">${esc(titulo)}</h2><button type="button" class="bt sec" data-fechar>Fechar</button></div><div class="janela-corpo"></div>`;
  const corpo = d.querySelector('.janela-corpo');
  if (typeof conteudo === 'string') corpo.innerHTML = conteudo; else if (conteudo) corpo.append(conteudo);
  document.body.append(d);

  let fechada = false;
  const fechar = () => {
    if (fechada) return;
    fechada = true;
    d.close();
    d.remove();
    if (quemAbriu && quemAbriu.isConnected) quemAbriu.focus();
    aoFechar?.();
  };
  d.querySelector('[data-fechar]').addEventListener('click', fechar);
  d.addEventListener('cancel', (e) => { e.preventDefault(); fechar(); });

  // fora = o ponto está fora do retângulo da janela (o clique cai no fundo)
  const fora = (e) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  let desceuFora = false;
  d.addEventListener('pointerdown', (e) => { desceuFora = fora(e); });
  d.addEventListener('pointerup', (e) => { if (desceuFora && fora(e)) fechar(); desceuFora = false; });

  d.showModal();
  if (origem && !semMovimento() && d.animate) {
    const a = origem.getBoundingClientRect(), b = d.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    d.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${Math.max(a.width / b.width, 0.2)}, ${Math.max(a.height / b.height, 0.1)})`, opacity: 0.4 },
      { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }
  return { el: d, corpo, fechar };
}
