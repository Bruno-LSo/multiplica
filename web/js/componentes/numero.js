/* web/js/componentes/numero.js
   Numero: cartão de número que é um botão. Conta até o valor ao entrar na tela (até 600 ms).
   Mostra rótulo, valor e medida. A medida some quando repete o rótulo ("Lideranças" com "lideranças").
   O clique chama a ação recebida (abrir a lista que soma o número).
   A cor vem da medida, num mapa único: a mesma medida tem sempre a mesma cor. */
import { esc, fNum, semMovimento } from '../util.js';

export const CORES_MEDIDA = {
  pessoas: 'var(--multiplica-vivo)',
  liderancas: 'var(--abraco-vivo)',
  'municípios': 'var(--ideia)',
  pedidos: 'var(--abraco-vivo)',
  campanhas: 'var(--tinta-3)',
};
// singular e plural de cada medida que o banco manda
export const NOME_MEDIDA = {
  pessoas: ['pessoa', 'pessoas'],
  liderancas: ['liderança', 'lideranças'],
  'municípios': ['município', 'municípios'],
  cidades: ['cidade', 'cidades'],
  pedidos: ['pedido', 'pedidos'],
  campanhas: ['candidatura', 'candidaturas'],
};
export const textoMedida = (medida, n) => (NOME_MEDIDA[medida] || [medida, medida])[n === 1 ? 0 : 1];
// palavras que já dizem a medida no rótulo ("Pessoas na rede", "Cidades com pessoas")
const DIZ_A_MEDIDA = { pessoas: ['pessoa', 'pessoas'], 'municípios': ['municipio', 'municipios', 'cidade', 'cidades'],
  liderancas: ['lideranca', 'liderancas'], pedidos: ['pedido', 'pedidos'], campanhas: ['candidatura', 'candidaturas'] };
const palavras = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
// a medida aparece só quando diz algo que o rótulo ainda não disse
export const medidaVisivel = (rotulo, medida, n) => {
  const m = textoMedida(medida, n);
  const diz = DIZ_A_MEDIDA[medida] || palavras(m);
  return palavras(rotulo).some((p) => diz.includes(p)) ? '' : m;
};

export function contar(alvo, valor, duracao = 600, formatar = (n) => fNum.format(n)) {
  if (semMovimento() || valor === 0) { alvo.textContent = formatar(valor); return; }
  const inicio = performance.now();
  const passo = (t) => {
    const p = Math.min(1, (t - inicio) / duracao);
    alvo.textContent = p < 1 ? formatar(Math.round(valor * (1 - (1 - p) ** 3))) : formatar(valor);
    if (p < 1) requestAnimationFrame(passo);
  };
  alvo.textContent = formatar(0);
  requestAnimationFrame(passo);
}

// conta quando o cartão aparece na tela pela primeira vez
const observador = typeof window !== 'undefined' && 'IntersectionObserver' in window ? new IntersectionObserver((itens) => {
  for (const i of itens) if (i.isIntersecting) { observador.unobserve(i.target); contar(i.target.querySelector('.valor'), +i.target.dataset.valor, 600, i.target.formatar); }
}) : null;

// formatar: outro formato do valor (reais); o valor já leva a unidade e a medida não aparece
export function Numero({ rotulo, valor, medida, aoClicar, grande = false, extra = null, descricao = '', formatar = null }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'numero' + (grande ? ' grande' : '') + (formatar ? ' formatado' : '');
  b.dataset.valor = valor;
  b.dataset.medida = medida;
  b.style.setProperty('--cor-medida', CORES_MEDIDA[medida] || 'var(--linha)');
  const med = formatar ? '' : medidaVisivel(rotulo, medida, valor);
  const f = formatar || ((n) => fNum.format(n));
  b.formatar = f;
  b.setAttribute('aria-label', `${rotulo}: ${f(valor)}${med ? ' ' + med : ''}.${descricao ? ' ' + descricao : ''} Abrir a lista.`);
  b.innerHTML = `<span class="nome">${esc(rotulo)}</span><span class="valor">${f(valor)}</span>${med ? `<span class="medida">${esc(med)}</span>` : ''}`;
  if (extra) b.append(extra);
  b.addEventListener('click', () => aoClicar?.(b));
  if (observador) observador.observe(b);
  return b;
}
