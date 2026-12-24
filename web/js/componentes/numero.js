/* web/js/componentes/numero.js
   Numero: cartão de número que é um botão. Sobe até o valor na primeira vez que aparece (efeitos.js).
   Mostra rótulo, valor e medida. A medida some quando repete o rótulo ("Lideranças" com "lideranças").
   O clique chama a ação recebida (abrir a lista que soma o número).
   A cor vem da medida, num mapa único: a mesma medida tem sempre a mesma cor. */
import { esc } from '../util.js';
import { fNum } from '../formato.js';
import { paraBusca } from '../regras.js';
import { contarAoVer } from '../efeitos.js';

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
  'municípios': ['cidade', 'cidades'],
  cidades: ['cidade', 'cidades'],
  pedidos: ['pedido', 'pedidos'],
  campanhas: ['candidatura', 'candidaturas'],
};
export const textoMedida = (medida, n) => (NOME_MEDIDA[medida] || [medida, medida])[n === 1 ? 0 : 1];
// palavras que já dizem a medida no rótulo ("Pessoas na rede"). Em "Cidades com pessoas" há 2 medidas no rótulo: a unidade fica escrita
const DIZ_A_MEDIDA = { pessoas: ['pessoa', 'pessoas'], 'municípios': [],
  liderancas: ['lideranca', 'liderancas'], pedidos: ['pedido', 'pedidos'], campanhas: ['candidatura', 'candidaturas'] };
const palavras = (s) => paraBusca(s).split(/[^a-z]+/).filter(Boolean);
// a medida aparece só quando diz algo que o rótulo ainda não disse
export const medidaVisivel = (rotulo, medida, n) => {
  const m = textoMedida(medida, n);
  const diz = DIZ_A_MEDIDA[medida] || palavras(m);
  return palavras(rotulo).some((p) => diz.includes(p)) ? '' : m;
};

// formatar: outro formato do valor (reais); o valor já leva a unidade e a medida não aparece
export function Numero({ rotulo, valor, medida, aoClicar, grande = false, extra = null, descricao = '', formatar = null }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'cartao numero' + (grande ? ' grande' : '') + (formatar ? ' formatado' : '');
  b.dataset.valor = valor;
  b.dataset.medida = medida;
  b.style.setProperty('--cor-medida', CORES_MEDIDA[medida] || 'var(--linha)');
  const med = formatar ? '' : medidaVisivel(rotulo, medida, valor);
  const f = formatar || fNum;
  b.setAttribute('aria-label', `${rotulo}: ${f(valor)}${med ? ' ' + med : ''}.${descricao ? ' ' + descricao : ''} Abrir a lista.`);
  b.innerHTML = `<span class="nome">${esc(rotulo)}</span><span class="valor">${f(valor)}</span>${med ? `<span class="medida">${esc(med)}</span>` : ''}`;
  if (extra) b.append(extra);
  b.addEventListener('click', () => aoClicar?.(b));
  contarAoVer(b, b.querySelector('.valor'), valor, { formatar: f });
  return b;
}
