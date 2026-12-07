/* web/js/componentes/navegacao.js
   Navegacao: no celular, barra fixa no rodapé com os destinos do perfil e "Mais" numa janela no centro.
   No computador, menu à esquerda que recolhe e empurra o conteúdo. Os 2 ficam no HTML; o CSS mostra um.
   destinos: [{ chave, nome, icone? }]. O ícone de traço sai de icones.js pela chave do destino.
   mais: itens do "Mais". { chave, nome } leva a um destino; { nome, icone, aoClicar } faz uma ação;
   { criar } devolve um elemento pronto (o botão de tema), criado de novo em cada lugar.
   contexto: { nome, detalhe, conta? }. conta: { nome, aoClicar } põe o nome da pessoa, que abre Minha conta. */
import { esc, html } from '../util.js';
import { abrirJanela } from './janela.js';
import { marcaHtml } from './tema.js';
import { icone } from './icones.js';

const CHAVE_MENU = 'multiplica.menu';
const itemHtml = (d, classe) => d.chave
  ? `<a class="${classe}" href="#/${d.chave}" data-destino="${d.chave}"><span class="ic">${icone(d.icone || d.chave)}</span><span class="nome">${esc(d.nome)}</span></a>`
  : `<button type="button" class="${classe}"><span class="ic">${icone(d.icone)}</span><span class="nome">${esc(d.nome)}</span></button>`;

// antes: o que roda antes da ação (o Mais fecha primeiro, para a ação poder abrir a própria janela)
function criarItem(m, classe, antes = null) {
  if (m.criar) return m.criar(classe);
  const el = html(itemHtml(m, classe));
  el.addEventListener('click', (e) => { antes?.(); m.aoClicar?.(e); });
  return el;
}

export function Navegacao({ destinos, mais, contexto }) {
  const menu = html(`<nav class="menu" aria-label="Menu principal">
    <div class="menu-topo">${marcaHtml('#/')}<button type="button" class="bt-recolher" aria-expanded="true" aria-label="Recolher o menu"><span aria-hidden="true">‹</span></button></div>
    <div class="menu-contexto"><b>${esc(contexto.nome)}</b><span>${esc(contexto.detalhe)}</span>${contexto.conta ? `<button type="button" class="bt-conta" aria-haspopup="dialog" title="Minha conta"><span class="ic">${icone('conta')}</span><span data-nome-conta>${esc(contexto.conta.nome)}</span></button>` : ''}</div>
    <div class="menu-itens">${destinos.map((d) => itemHtml(d, 'item')).join('')}</div>
    <p class="rotulo menu-grupo">Mais</p>
    <div class="menu-itens menu-mais"></div></nav>`);
  for (const m of mais) menu.querySelector('.menu-mais').append(criarItem(m, 'item'));
  menu.querySelector('.bt-conta')?.addEventListener('click', (e) => contexto.conta.aoClicar(e.currentTarget));

  const barra = html(`<nav class="barra" aria-label="Destinos">${destinos.map((d) => itemHtml(d, 'item')).join('')}<button type="button" class="item" data-mais aria-haspopup="dialog"><span class="ic">${icone('mais')}</span><span class="nome">Mais</span></button></nav>`);
  barra.querySelector('[data-mais]').addEventListener('click', (e) => {
    const lista = html('<div class="mais-lista"></div>');
    const j = abrirJanela({ titulo: 'Mais', estreita: true, conteudo: lista, origem: e.currentTarget });
    for (const m of mais) {
      const el = criarItem(m, 'bt sec cheio', () => j.fechar());
      lista.append(el);
    }
  });

  // recolher e abrir o menu do computador; a escolha fica guardada
  const recolher = menu.querySelector('.bt-recolher');
  const aplicar = (recolhido) => {
    document.documentElement.dataset.menu = recolhido ? 'recolhido' : 'aberto';
    recolher.setAttribute('aria-expanded', String(!recolhido));
    recolher.setAttribute('aria-label', recolhido ? 'Abrir o menu' : 'Recolher o menu');
    recolher.querySelector('span').textContent = recolhido ? '›' : '‹';
    menu.querySelectorAll('.item').forEach((i) => { const n = i.querySelector('.nome'); if (recolhido && n) i.title = n.textContent; else i.removeAttribute('title'); });
  };
  recolher.addEventListener('click', () => { const r = document.documentElement.dataset.menu !== 'recolhido'; localStorage.setItem(CHAVE_MENU, r ? '1' : '0'); aplicar(r); });
  aplicar(localStorage.getItem(CHAVE_MENU) === '1');

  const marcar = (chave) => {
    for (const a of [...menu.querySelectorAll('[data-destino]'), ...barra.querySelectorAll('[data-destino]')]) {
      if (a.dataset.destino === chave) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    barra.querySelector('[data-mais]').toggleAttribute('data-ativo', mais.some((m) => m.chave === chave));
  };
  return { menu, barra, marcar };
}
