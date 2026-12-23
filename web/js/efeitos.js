/* web/js/efeitos.js
   Todos os efeitos de movimento, num módulo só. Nenhuma tela escreve animação própria: chama uma função daqui.
   Regras: só transform, opacity e propriedade CSS registrada (--anel, --mx, --my, em base.css). Nenhum efeito segura
   a leitura nem o clique: o valor final já está no HTML. Com "reduzir movimento" no aparelho nada roda, e a troca da
   preferência no meio do uso vale na hora. Laço nenhum roda com a aba escondida. Aparelho que não dá conta fica só com
   o fundo vivo (vigia, abaixo).
   Os tempos vêm de tokens.css. */
import { fNum, semMovimento } from './util.js';

const CURVA = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
// lido 1 vez: cada leitura no meio dos efeitos faria o navegador recalcular a página
const tempos = new Map();
const tempo = (nome) => { if (!tempos.has(nome)) tempos.set(nome, parseFloat(getComputedStyle(document.documentElement).getPropertyValue(nome)) || 0); return tempos.get(nome); };

const finitas = new Set(); // animações com fim, em curso
const contagens = new Set(); // números que ainda sobem: cada item leva ao valor final
const lacos = new Map(); // elemento -> { quadros, opcoes, a }

// A tela monta o elemento antes de pôr na página, num documento sem relógio: a animação iniciada ali não anda.
// Espera o quadro em que ele entra, antes da primeira pintura.
const aoEntrar = (el, fazer) => { if (el.isConnected) fazer(); else requestAnimationFrame(() => { if (el.isConnected) fazer(); }); };

/* ---------- vigia: aparelho lento fica sem os efeitos com fim ---------- */
// Enquanto há efeito com fim, olha o intervalo entre os quadros. 4 quadros acima de 32 ms: leva tudo ao estado final e
// não começa outro até a página recarregar. Fora da conta: os 2 primeiros (a montagem da tela) e a volta de outra aba.
let lento = false, vigiando = false;
const acabar = () => { for (const a of [...finitas]) a.finish(); for (const fim of [...contagens]) fim(); };
function vigiar() {
  if (vigiando) return;
  vigiando = true;
  let antes = 0, vistos = 0, atrasos = 0;
  const olhar = (t) => {
    const passou = t - antes;
    antes = t;
    if (++vistos > 3 && passou > 32 && passou < 500 && ++atrasos >= 4) { lento = true; acabar(); }
    if (lento || !(finitas.size || contagens.size)) { vigiando = false; return; }
    requestAnimationFrame(olhar);
  };
  requestAnimationFrame(olhar);
}
const semEfeito = () => lento || semMovimento();

function animar(el, quadros, opcoes) {
  if (semEfeito() || !el.animate) return null;
  const a = el.animate(quadros, { easing: CURVA, fill: 'backwards', ...opcoes });
  finitas.add(a);
  vigiar();
  const tirar = () => finitas.delete(a);
  a.finished.then(tirar, tirar);
  return a;
}

/* ---------- laços: fundo vivo e pulso ---------- */
const parado = () => semMovimento() || document.hidden;
function cuidarDosLacos() {
  for (const [el, l] of lacos) {
    if (!el.isConnected) { l.a?.cancel(); lacos.delete(el); continue; }
    if (semMovimento()) { l.a?.cancel(); l.a = null; continue; }
    if (!l.a) l.a = el.animate(l.quadros, l.opcoes);
    if (parado()) l.a.pause(); else if (l.a.playState !== 'running') l.a.play();
  }
}
const laco = (el, quadros, opcoes) => aoEntrar(el, () => { lacos.set(el, { quadros, opcoes: { iterations: Infinity, ...opcoes }, a: null }); cuidarDosLacos(); });

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', cuidarDosLacos);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
    if (semMovimento()) acabar();
    cuidarDosLacos();
  });
}

// 3 luzes que derivam devagar atrás de tudo. A casca chama 1 vez.
export function fundoVivo() {
  if (document.querySelector('.fundo-vivo')) return;
  const camada = document.createElement('div');
  camada.className = 'fundo-vivo';
  camada.setAttribute('aria-hidden', 'true');
  camada.innerHTML = '<i></i><i></i><i></i>';
  document.body.prepend(camada);
  const base = tempo('--t-luz');
  [...camada.children].forEach((luz, i) => laco(luz, [{ transform: 'translate3d(0, 0, 0) scale(1)' }, { transform: `translate3d(${i === 1 ? -50 : 60}px, 40px, 0) scale(1.12)` }],
    { duration: base * [1, 1.3, 1.6][i], direction: 'alternate', easing: 'ease-in-out' }));
}

// ponto que pulsa: a onda é um filho que cresce e some
export function pulsar(ponto) {
  const onda = document.createElement('i');
  ponto.append(onda);
  laco(onda, [{ transform: 'scale(1)', opacity: 0.6 }, { transform: 'scale(3.4)', opacity: 0 }], { duration: tempo('--t-pulso'), easing: 'ease-out' });
}

/* ---------- número que sobe ---------- */
export function contar(alvo, valor, { duracao = tempo('--t-contagem'), casas = 0, formatar = (n) => fNum.format(n) } = {}) {
  alvo.textContent = formatar(valor);
  if (semEfeito() || document.hidden || !valor) return;
  aoEntrar(alvo, () => subir(alvo, valor, duracao, casas, formatar));
}
// Os números que começam juntos medem o próprio tamanho de uma vez e só depois mudam a página. Enquanto sobe, cada
// número fica numa caixa de tamanho fixo (.subindo, em app.css): trocar o texto não refaz a conta da tela.
let fila = null;
function subir(alvo, valor, duracao, casas, formatar) {
  const comecar = (r) => {
    alvo.style.width = `${r.width}px`; alvo.style.height = `${r.height}px`;
    alvo.classList.add('subindo');
    const texto = alvo.firstChild, inicio = performance.now(), f = 10 ** casas;
    let vivo = true;
    const fim = () => { vivo = false; contagens.delete(fim); texto.data = formatar(valor); alvo.classList.remove('subindo'); alvo.style.width = alvo.style.height = ''; };
    contagens.add(fim);
    vigiar();
    const passo = (t) => {
      if (!vivo) return;
      const p = Math.max(0, (t - inicio) / duracao);
      if (p >= 1) { fim(); return; }
      const novo = formatar(Math.floor(valor * (1 - (1 - p) ** 3) * f) / f);
      if (novo !== texto.data) texto.data = novo;
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };
  if (!fila) { fila = []; queueMicrotask(() => { const lote = fila; fila = null; lote.map(([el]) => el.getBoundingClientRect()).forEach((r, i) => lote[i][1](r)); }); }
  fila.push([alvo, comecar]);
}

// faz quando o elemento aparece na tela pela primeira vez
const aoVer = new WeakMap();
const observador = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((itens) => {
  for (const i of itens) if (i.isIntersecting) { observador.unobserve(i.target); aoVer.get(i.target)?.(); aoVer.delete(i.target); }
}) : null;
const quandoVir = (elemento, fazer) => { if (observador) { aoVer.set(elemento, fazer); observador.observe(elemento); } };
export const contarAoVer = (elemento, alvo, valor, opcoes) => quandoVir(elemento, () => contar(alvo, valor, opcoes));

/* ---------- anel, faixas e barras ---------- */
// parte: de 0 a 100. O CSS desenha o arco pela propriedade registrada --anel, no próprio arco.
export function desenharAnel(arco, parte) {
  arco.style.setProperty('--anel', String(parte / 100));
  aoEntrar(arco, () => animar(arco, [{ '--anel': 0 }, { '--anel': parte / 100 }], { duration: tempo('--t-contagem') }));
}
// faixa horizontal: a cor entra pela esquerda até a parte
export function encherFaixa(cor, parte, atraso = 0) {
  const fim = `translateX(${Math.min(100, parte) - 100}%)`;
  cor.style.transform = fim;
  aoEntrar(cor, () => animar(cor, [{ transform: 'translateX(-100%)' }, { transform: fim }], { duration: tempo('--t-barra'), delay: atraso }));
}
// barras verticais que crescem em sequência, na primeira vez que o gráfico aparece
export function crescerBarras(grafico, barras) {
  const crescer = () => [...barras].forEach((b, i) => animar(b, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: tempo('--t-barra'), delay: i * tempo('--t-passo') }));
  aoEntrar(grafico, () => { if (grafico.getBoundingClientRect().top < innerHeight) crescer(); else quandoVir(grafico, crescer); });
}
// municípios do mapa acendem 1 vez, em sequência
export function acender(formas) {
  [...formas].forEach((p, i) => animar(p, [{ opacity: 0.1 }, { opacity: 1 }], { duration: 420, delay: Math.min(i, 40) * 12 }));
}

/* ---------- entrada da tela e da janela ---------- */
// cada seção da tela entra de baixo, com um passo curto entre elas
export function entrarSecoes(alvo) {
  [...alvo.children].filter((el) => !el.matches('.so-leitor')).forEach((el, i) => animar(el, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
    { duration: tempo('--t-entrada'), delay: Math.min(i, 4) * 50 }));
}
// a janela nasce do elemento que a abriu
export function nascerDe(janela, origem) {
  if (!origem || semEfeito()) return;
  const a = origem.getBoundingClientRect(), b = janela.getBoundingClientRect();
  const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
  animar(janela, [{ transform: `translate(${dx}px, ${dy}px) scale(${Math.max(a.width / b.width, 0.2)}, ${Math.max(a.height / b.height, 0.1)})`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 260 });
}

/* ---------- luz que segue o ponteiro ---------- */
// 1 escuta para a página inteira, 1 conta por quadro. No toque não existe.
export function luzDoPonteiro() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let cartao = null, x = 0, y = 0, pedido = 0;
  const pintar = () => {
    pedido = 0;
    if (!cartao?.isConnected) return;
    const r = cartao.getBoundingClientRect();
    cartao.style.setProperty('--mx', `${x - r.left}px`);
    cartao.style.setProperty('--my', `${y - r.top}px`);
    cartao.dataset.luz = '';
  };
  document.addEventListener('pointermove', (e) => {
    if (semMovimento()) return;
    const c = e.target.closest?.('.cartao, .cartao-acesso') || null;
    if (cartao && c !== cartao) delete cartao.dataset.luz;
    cartao = c; x = e.clientX; y = e.clientY;
    if (c && !pedido) pedido = requestAnimationFrame(pintar);
  }, { passive: true });
}
