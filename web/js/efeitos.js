/* web/js/efeitos.js
   Todos os efeitos de movimento, num módulo só. Nenhuma tela escreve animação própria: chama uma função daqui.
   Regras: só transform, opacity e propriedade CSS registrada (--anel, --mx, --my, em base.css). Nenhum efeito segura
   a leitura nem o clique: o valor final já está no HTML. Com "reduzir movimento" no aparelho nada roda, e a troca da
   preferência no meio do uso vale na hora. O fundo vivo para com a aba escondida e com uma janela aberta. Aparelho que
   não dá conta fica só com o fundo vivo (vigia, abaixo).
   Os tempos vêm de tokens.css: 120 a 320 ms, fora a volta do fundo. */
import { semMovimento } from './util.js';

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
// Enquanto há efeito com fim, olha o intervalo entre os quadros. 4 quadros seguidos acima de 32 ms: leva tudo ao estado
// final. Na 3ª vez, não começa outro até a página recarregar. Um atraso solto é a tela carregando, não o aparelho. Fora da conta: os
// 2 primeiros (a montagem da tela) e a volta de outra aba.
let lento = false, vigiando = false, quedas = 0;
const acabar = () => { for (const a of [...finitas]) a.finish(); for (const c of [...contagens]) c.fim(); };
function vigiar() {
  if (vigiando) return;
  vigiando = true;
  let antes = 0, vistos = 0, atrasos = 0;
  const olhar = (t) => {
    const passou = t - antes;
    antes = t;
    if (++vistos > 3) atrasos = passou > 32 && passou < 500 ? atrasos + 1 : 0;
    if (atrasos >= 4) { lento = ++quedas >= 3; acabar(); }
    if (!(finitas.size || contagens.size)) { vigiando = false; return; }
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

/* ---------- laço: fundo vivo ---------- */
// com a janela aberta, o fundo dela está desfocado: mover o que está atrás refaria o desfoque a cada quadro
const parado = () => semMovimento() || document.hidden || !!document.querySelector('dialog[open]');
export function cuidarDosLacos() {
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

// 1 camada de luzes que deriva devagar atrás de tudo. A casca chama 1 vez.
export function fundoVivo() {
  if (document.querySelector('.fundo-vivo')) return;
  const camada = document.createElement('div');
  camada.className = 'fundo-vivo';
  camada.setAttribute('aria-hidden', 'true');
  camada.innerHTML = '<i></i>';
  document.body.prepend(camada);
  laco(camada.firstChild, ['0, 0, 0) scale(1', '5%, 3%, 0) scale(1.06', '-3%, 5%, 0) scale(1.03', '0, 0, 0) scale(1'].map((p) => ({ transform: `translate3d(${p})`, easing: 'ease-in-out' })), { duration: tempo('--t-luz') });
}

// ponto que pulsa 3 vezes quando a tela abre: a onda é um filho que cresce e some
export function pulsar(ponto) {
  const onda = document.createElement('i');
  ponto.append(onda);
  aoEntrar(onda, () => animar(onda, [{ transform: 'scale(1)', opacity: 0.6 }, { transform: 'scale(3.4)', opacity: 0 }], { duration: tempo('--t-pulso'), iterations: 3, delay: tempo('--t-entrada'), easing: 'ease-out' }));
}

/* ---------- número que sobe ---------- */
export function contar(alvo, valor, { duracao = tempo('--t-contagem'), casas = 0, formatar }) {
  alvo.textContent = formatar(valor);
  if (semEfeito() || document.hidden || !valor) return;
  aoEntrar(alvo, () => subir(alvo, valor, duracao, casas, formatar));
}
// Os números que começam juntos medem o próprio tamanho de uma vez e só depois mudam a página. Enquanto sobe, cada
// número fica numa caixa de tamanho fixo (.subindo, em app.css): trocar o texto não refaz a conta da tela.
let fila = null;
// 1 relógio para todos os números e o anel: a página refaz o estilo 1 vez a cada 48 ms, não 1 vez por efeito e por quadro
let batendo = false, batida = 0;
function avancar(duracao, mostrar, acabou) {
  const c = { inicio: performance.now(), duracao, mostrar, fim() { contagens.delete(c); acabou(); } };
  contagens.add(c);
  mostrar(0);
  vigiar();
  if (!batendo) { batendo = true; requestAnimationFrame(bater); }
}
function bater(t) {
  if (!contagens.size) { batendo = false; return; }
  requestAnimationFrame(bater);
  if (t - batida < 48) return;
  batida = t;
  for (const c of [...contagens]) { const p = Math.max(0, (t - c.inicio) / c.duracao); if (p >= 1) c.fim(); else c.mostrar(1 - (1 - p) ** 3); }
}
function subir(alvo, valor, duracao, casas, formatar) {
  const comecar = (r) => {
    const z = alvo.currentCSSZoom || 1; // tela larga: o conteúdo aumentado (componentes/encher.js) já multiplica esta medida
    alvo.style.width = `${r.width / z}px`; alvo.style.height = `${r.height / z}px`;
    alvo.classList.add('subindo');
    const texto = alvo.firstChild, f = 10 ** casas;
    avancar(duracao, (e) => { const novo = formatar(Math.floor(valor * e * f) / f); if (novo !== texto.data) texto.data = novo; },
      () => { texto.data = formatar(valor); alvo.classList.remove('subindo'); alvo.style.width = alvo.style.height = ''; });
  };
  if (!fila) { fila = []; queueMicrotask(() => { const lote = fila; fila = null; lote.map(([el]) => el.getBoundingClientRect()).forEach((r, i) => lote[i][1](r)); }); }
  fila.push([alvo, comecar]);
}

// Faz quando o elemento aparece na tela pela primeira vez. Se ele aparece porque a pessoa está rolando, não faz: o valor
// final já está lá, e o efeito no meio da rolagem custava até metade dos quadros em CPU lenta.
const aoVer = new WeakMap();
let rolouEm = -Infinity;
if (typeof document !== 'undefined') document.addEventListener('scroll', () => { rolouEm = performance.now(); }, { capture: true, passive: true });
const rolando = () => performance.now() - rolouEm < 150;
const observador = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((itens) => {
  for (const i of itens) if (i.isIntersecting) { observador.unobserve(i.target); if (!rolando()) aoVer.get(i.target)?.(); aoVer.delete(i.target); }
}) : null;
const quandoVir = (elemento, fazer) => { if (observador) { aoVer.set(elemento, fazer); observador.observe(elemento); } };
export const contarAoVer = (elemento, alvo, valor, opcoes) => quandoVir(elemento, () => contar(alvo, valor, opcoes));

/* ---------- anel, faixas e barras ---------- */
// parte: de 0 a 100. O CSS desenha o arco pela propriedade registrada --anel, no próprio arco.
export function desenharAnel(arco, parte) {
  const por = (e) => arco.style.setProperty('--anel', String(e * parte / 100));
  por(1);
  aoEntrar(arco, () => { if (!semEfeito()) avancar(tempo('--t-contagem'), por, () => por(1)); });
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
  [...formas].forEach((p, i) => animar(p, [{ opacity: 0.1 }, { opacity: 1 }], { duration: tempo('--t-entrada'), delay: Math.min(i, 40) * tempo('--t-passo') }));
}

/* ---------- entrada e troca de tela, janela ---------- */
// cada seção vem de trás e de baixo, com um passo curto entre elas; depois, um reflexo cruza os cartões à vista 1 vez
export function entrarSecoes(alvo) {
  [...alvo.children].filter((el) => !el.matches('.so-leitor')).forEach((el, i) => animar(el, [{ opacity: 0, transform: 'translateY(1.25rem)' }, { opacity: 1, transform: 'none' }],
    { duration: tempo('--t-entrada'), delay: Math.min(i, 3) * 40 }));
  // só depois do 1º desenho: medir antes obrigava o navegador a montar a página 2 vezes
  if (!semEfeito()) requestAnimationFrame(() => requestAnimationFrame(() => refletir(alvo)));
}
function refletir(alvo) {
  if (!alvo.isConnected || semEfeito()) return;
  const cartoes = [...alvo.querySelectorAll('.cartao, .lista')].filter((c) => !c.parentElement.closest('.cartao, .lista'));
  const lugares = cartoes.map((c) => c.getBoundingClientRect()); // mede todos antes de mexer na página
  cartoes.filter((c, i) => lugares[i].top < innerHeight && lugares[i].width).slice(0, 4).forEach((c, i) => {
    const r = document.createElement('span');
    r.className = 'reflexo';
    r.setAttribute('aria-hidden', 'true');
    r.append(document.createElement('i'));
    c.append(r);
    const a = animar(r.firstChild, [{ transform: 'translateX(-100%)' }, { transform: 'translateX(100%)' }], { duration: tempo('--t-entrada'), delay: 80 + i * 40, easing: 'ease-in-out' });
    const tirar = () => r.remove();
    if (a) a.finished.then(tirar, tirar); else tirar();
  });
}
// Troca o conteúdo de el em profundidade: a tela nova chega de trás para a frente. A foto das 2 telas (View Transitions)
// custava 30% dos quadros em CPU lenta, por isso só a que entra se move.
export function trocarTela(el, fazer) {
  fazer();
  animar(el.childElementCount === 1 ? el.firstElementChild : el, [{ transform: 'scale(0.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: tempo('--t-troca') });
}
// a janela nasce do elemento que a abriu, e o fundo escurece junto
export function nascerDe(janela, origem) {
  if (semEfeito()) return;
  animar(janela, [{ opacity: 0 }, { opacity: 1 }], { duration: tempo('--t-troca'), pseudoElement: '::backdrop' });
  const a = origem && origem !== document.body && origem.isConnected ? origem.getBoundingClientRect() : null, b = janela.getBoundingClientRect();
  if (!a?.width) { animar(janela, [{ transform: 'translateY(1.5rem) scale(0.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: tempo('--t-troca') }); return; }
  const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
  animar(janela, [{ transform: `translate(${dx}px, ${dy}px) scale(${Math.max(a.width / b.width, 0.2)}, ${Math.max(a.height / b.height, 0.1)})`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: tempo('--t-troca') });
}

/* ---------- luz que segue o ponteiro e cartão que inclina ---------- */
// 1 escuta para a página inteira, 1 conta por quadro. No toque não existe. Só inclina o cartão que é botão ou link.
const INCLINA = '.numero:not(.grande), a.cartao, .cartao-acesso', GRAUS = 5;
export function luzDoPonteiro() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let cartao = null, x = 0, y = 0, pedido = 0;
  const soltar = () => { if (cartao) { delete cartao.dataset.luz; delete cartao.dataset.inclina; } cartao = null; };
  const pintar = () => {
    pedido = 0;
    if (!cartao?.isConnected) return;
    const r = cartao.getBoundingClientRect(), z = cartao.currentCSSZoom || 1;
    cartao.style.setProperty('--mx', `${(x - r.left) / z}px`);
    cartao.style.setProperty('--my', `${(y - r.top) / z}px`);
    cartao.dataset.luz = '';
    if (!cartao.matches(INCLINA)) return;
    cartao.style.setProperty('--rx', `${(0.5 - (y - r.top) / r.height) * GRAUS}deg`);
    cartao.style.setProperty('--ry', `${((x - r.left) / r.width - 0.5) * GRAUS}deg`);
    cartao.dataset.inclina = '';
  };
  document.addEventListener('pointermove', (e) => {
    if (semMovimento()) { soltar(); return; }
    const c = e.target.closest?.('.cartao, .cartao-acesso') || null;
    if (c !== cartao) soltar();
    cartao = c; x = e.clientX; y = e.clientY;
    if (c && !pedido) pedido = requestAnimationFrame(pintar);
  }, { passive: true });
}
