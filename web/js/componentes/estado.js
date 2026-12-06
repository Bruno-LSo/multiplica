/* web/js/componentes/estado.js
   Os 4 estados, iguais em toda tela: carregando (esqueleto no formato da tela), vazio, erro e sem permissão. */
import { esc, html } from '../util.js';

const FORMATOS = {
  // cada formato imita a tela que vai chegar
  inicio: '<div class="bloco" style="height:120px"></div><div class="grade"><div class="bloco" style="height:108px"></div><div class="bloco" style="height:108px"></div><div class="bloco" style="height:108px"></div><div class="bloco" style="height:108px"></div></div><div class="bloco" style="height:180px"></div>',
  lista: '<div class="linha-e" style="width:40%"></div><div class="linha-e"></div><div class="linha-e"></div><div class="linha-e"></div><div class="linha-e"></div><div class="linha-e" style="width:70%"></div>',
  convite: '<div class="linha-e" style="width:30%"></div><div class="bloco" style="height:96px"></div><div class="linha-e" style="width:80%"></div><div class="linha-e" style="width:60%"></div><div class="bloco" style="height:48px"></div>',
  cartoes: '<div class="grade"><div class="bloco" style="height:96px"></div><div class="bloco" style="height:96px"></div></div>',
};

function botao(acao, classe = 'bt') {
  const b = html(`<button type="button" class="${classe}">${esc(acao.rotulo)}</button>`);
  b.addEventListener('click', acao.aoClicar);
  return b;
}

export const Estado = {
  carregando(formato = 'lista', texto = 'Carregando os dados.') {
    return html(`<div class="esqueleto" data-estado="carregando" aria-busy="true"><p class="so-leitor" role="status">${esc(texto)}</p>${FORMATOS[formato] || FORMATOS.lista}</div>`);
  },
  // selo: null tira a etiqueta (no convite público ela não diz nada a quem abriu o link)
  vazio({ titulo, texto, acao = null, selo = 'Vazio' }) {
    const el = html(`<section class="estado vazio" data-estado="vazio">${selo ? `<span class="selo">${esc(selo)}</span>` : ''}<h2>${esc(titulo)}</h2><p class="apoio">${esc(texto)}</p></section>`);
    if (acao) el.append(botao(acao));
    return el;
  },
  erro({ texto, tentar }) {
    const el = html(`<section class="estado erro" data-estado="erro" role="alert"><span class="selo">Erro</span><h2>Não foi possível carregar</h2><p class="apoio">${esc(texto)} Confira a conexão e tente de novo.</p></section>`);
    if (tentar) el.append(botao({ rotulo: 'Tentar de novo', aoClicar: tentar }));
    return el;
  },
  semPermissao({ texto = 'O seu perfil não abre esta tela. Peça o acesso a quem coordena a campanha.', acao = null } = {}) {
    const el = html(`<section class="estado sem-permissao" data-estado="sem-permissao"><span class="selo">Sem permissão</span><h2>Esta tela não está no seu perfil</h2><p class="apoio">${esc(texto)}</p></section>`);
    if (acao) el.append(botao(acao, 'bt sec'));
    return el;
  },
};
