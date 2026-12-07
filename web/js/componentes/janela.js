/* web/js/componentes/janela.js
   Janela: detalhe no centro da tela. Fecha por "Fechar", por Esc e por clique que desce e sobe fora dela.
   Clicar dentro e arrastar para fora não fecha. Ao fechar, o foco volta para quem abriu.
   Nunca 2 janelas empilhadas: com uma janela aberta, abrir outra troca o conteúdo da mesma janela e mostra
   "Voltar" (ou o texto de voltar recebido, como "Voltar à lista"). Voltar e Esc devolvem a página de antes,
   com o estado dela. Clique fora fecha tudo.
   origem: elemento de onde a janela nasce (o cartão de número), para o movimento de abrir.
   Devolve { el, corpo, fechar, titulo(texto) }. */
import { esc, novoId, semMovimento } from '../util.js';

let aberta = null; // { d, paginas: [{ id, el, corpo, estreita, aoFechar, quemAbriu }] }

function mostrarTopo() {
  const { d, paginas } = aberta;
  paginas.forEach((p, i) => { p.el.hidden = i !== paginas.length - 1; });
  const topo = paginas.at(-1);
  d.classList.toggle('estreita', topo.estreita);
  d.setAttribute('aria-labelledby', topo.id + '-t');
}

// tira as páginas de cima até a página pedida (inclusive). Sem página: fecha a janela inteira.
function tirar(ate = null) {
  if (!aberta) return;
  const { d, paginas } = aberta;
  while (paginas.length) {
    const p = paginas.pop();
    p.el.remove();
    p.fechada = true;
    const ultima = !paginas.length;
    if (ultima) { d.close(); d.remove(); aberta = null; }
    else mostrarTopo();
    if (p.quemAbriu && p.quemAbriu.isConnected) p.quemAbriu.focus();
    p.aoFechar?.();
    if (p === ate) break;
  }
}

function novaPagina({ titulo, conteudo, estreita, aoFechar, voltar, raiz }) {
  const id = novoId('janela');
  const el = document.createElement('div');
  el.className = 'janela-pagina';
  el.innerHTML = `<div class="janela-topo"><h2 id="${id}-t">${esc(titulo)}</h2><button type="button" class="bt sec" data-fechar>${esc(raiz ? 'Fechar' : voltar)}</button></div><div class="janela-corpo"></div>`;
  const corpo = el.querySelector('.janela-corpo');
  if (typeof conteudo === 'string') corpo.innerHTML = conteudo; else if (conteudo) corpo.append(conteudo);
  const p = { id, el, corpo, estreita, aoFechar, quemAbriu: document.activeElement, fechada: false };
  el.querySelector('[data-fechar]').addEventListener('click', () => tirar(p));
  return p;
}

const api = (p) => ({
  el: aberta.d, corpo: p.corpo,
  fechar: () => { if (!p.fechada) tirar(p); },
  titulo: (texto) => { p.el.querySelector('h2').textContent = texto; },
});

export function abrirJanela({ titulo, conteudo, estreita = false, origem = null, aoFechar = null, voltar = 'Voltar' }) {
  if (aberta) {
    const p = novaPagina({ titulo, conteudo, estreita, aoFechar, voltar, raiz: false });
    aberta.d.append(p.el);
    aberta.paginas.push(p);
    mostrarTopo();
    p.el.querySelector('[data-fechar]').focus();
    return api(p);
  }
  const d = document.createElement('dialog');
  d.className = 'janela';
  const p = novaPagina({ titulo, conteudo, estreita, aoFechar, voltar, raiz: true });
  d.append(p.el);
  document.body.append(d);
  aberta = { d, paginas: [p] };
  mostrarTopo();
  d.addEventListener('cancel', (e) => { e.preventDefault(); tirar(aberta.paginas.at(-1)); });

  // fora = o ponto está fora do retângulo da janela (o clique cai no fundo)
  const fora = (e) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  let desceuFora = false;
  d.addEventListener('pointerdown', (e) => { desceuFora = fora(e); });
  d.addEventListener('pointerup', (e) => { if (desceuFora && fora(e)) tirar(); desceuFora = false; });

  d.showModal();
  if (origem && !semMovimento() && d.animate) {
    const a = origem.getBoundingClientRect(), b = d.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    d.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${Math.max(a.width / b.width, 0.2)}, ${Math.max(a.height / b.height, 0.1)})`, opacity: 0.4 },
      { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }
  return api(p);
}

// quantas páginas a janela aberta tem (0 sem janela). Serve à tela que decide o texto de "Voltar".
export const paginasAbertas = () => (aberta ? aberta.paginas.length : 0);
