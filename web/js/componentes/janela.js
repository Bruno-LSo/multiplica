/* web/js/componentes/janela.js
   Janela: detalhe no centro da tela. Fecha por "Fechar", por Esc e por clique que desce e sobe fora dela.
   Clicar dentro e arrastar para fora não fecha. Ao fechar, o foco volta para quem abriu.
   Nunca 2 janelas empilhadas: com uma janela aberta, abrir outra troca o conteúdo da mesma janela e mostra
   "Voltar" (ou o texto de voltar recebido, como "Voltar à lista"). Voltar e Esc devolvem a página de antes,
   com o estado dela. Clique fora fecha tudo.
   origem: elemento de onde a janela nasce (o cartão de número), para o movimento de abrir.
   Devolve { el, corpo, fechar, titulo(texto) }. */
import { esc, novoId } from '../util.js';
import { nascerDe, cuidarDosLacos } from '../efeitos.js';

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
    if (ultima) { d.close(); d.remove(); aberta = null; cuidarDosLacos(); }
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
  // Esc volta 1 página. A tecla é tratada aqui porque o navegador só deixa segurar o "cancel" 1 vez seguida: na próxima
  // ele fecha a janela inteira sozinho. "cancel" fica para o botão Voltar do Android; "close" limpa o que sobrar.
  const voltarUma = (e) => { e.preventDefault(); if (aberta?.d === d) tirar(aberta.paginas.at(-1)); };
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) voltarUma(e); });
  d.addEventListener('cancel', voltarUma);
  d.addEventListener('close', () => { if (aberta?.d === d) tirar(); });

  // fora = o ponto está fora do retângulo da janela (o clique cai no fundo)
  const fora = (e) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  let desceuFora = false;
  d.addEventListener('pointerdown', (e) => { desceuFora = fora(e); });
  d.addEventListener('pointerup', (e) => { if (desceuFora && fora(e)) tirar(); desceuFora = false; });

  d.showModal();
  dispatchEvent(new Event('multiplica:janela')); // o aplicativo instalado liga o Voltar do aparelho (instalar.js)
  cuidarDosLacos();
  nascerDe(d, origem || p.quemAbriu);
  return api(p);
}

// fecha a página de cima, como o Voltar
export const voltarJanela = () => { if (aberta) tirar(aberta.paginas.at(-1)); };

// quantas páginas a janela aberta tem (0 sem janela). Serve à tela que decide o texto de "Voltar".
export const paginasAbertas = () => (aberta ? aberta.paginas.length : 0);

// Janela que espera o arquivo ou o banco: chame no toque, e abra só se a resposta for verdadeira. Com o servidor lento, a
// pessoa pode ter ido para outra tela, aberto outra janela ou tocado 2 vezes; a janela atrasada não abre por cima.
export function lugarDoToque(origem = null) {
  const lugar = location.hash, paginas = paginasAbertas();
  return () => location.hash === lugar && paginasAbertas() === paginas && (!origem || origem.isConnected);
}
