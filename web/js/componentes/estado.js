/* web/js/componentes/estado.js
   Os 4 estados, iguais em toda tela: carregando (esqueleto no formato da tela), vazio, erro e sem permissão.
   Quem trata uma falha chama Estado.falha: ela separa o erro, com "Tentar de novo", da falta de permissão, que diz o que
   o perfil não mostra e a quem pedir. oQue: o nome do que falta, com artigo ("as regiões"). */
import { esc, html } from '../util.js';

const FORMATOS = {
  // cada formato imita a tela que vai chegar
  inicio: '<div class="bloco" style="min-height:120px"></div><div class="grade"><div class="bloco" style="min-height:108px"></div><div class="bloco" style="min-height:108px"></div><div class="bloco" style="min-height:108px"></div><div class="bloco" style="min-height:108px"></div></div><div class="bloco" style="min-height:180px"></div>',
  lista: '<div class="linha-e" style="width:40%"></div><div class="linha-e"></div><div class="linha-e"></div><div class="linha-e"></div><div class="linha-e"></div><div class="linha-e" style="width:70%"></div>',
  convite: '<div class="linha-e" style="width:30%"></div><div class="bloco" style="min-height:96px"></div><div class="linha-e" style="width:80%"></div><div class="linha-e" style="width:60%"></div><div class="bloco" style="min-height:48px"></div>',
  cartoes: '<div class="grade"><div class="bloco" style="min-height:96px"></div><div class="bloco" style="min-height:96px"></div></div>',
};

function botao(acao, classe = 'bt') {
  const b = html(`<button type="button" class="${classe}">${esc(acao.rotulo)}</button>`);
  b.addEventListener('click', acao.aoClicar);
  return b;
}

const SEM_PERMISSAO = new Set(['sem_permissao', 'fora_do_escopo']);
export const faltaPermissao = (e) => SEM_PERMISSAO.has(e?.codigo);
// no lugar da contagem do cabeçalho; o quadro da tela diz o que fazer
export const semContagem = (e) => (faltaPermissao(e) ? 'Sem contagem no seu perfil' : 'A contagem não carregou.');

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
  falha(e, tentar, oQue) {
    return faltaPermissao(e) ? Estado.semPermissao({ oQue }) : Estado.erro({ texto: e.message, tentar, oQue });
  },
  erro({ texto, tentar, oQue = '' }) {
    const el = html(`<section class="estado erro" data-estado="erro" role="alert"><span class="selo">Erro</span><h2>Não foi possível carregar${oQue ? ` ${esc(oQue)}` : ''}</h2><p class="apoio">${esc(texto)}</p></section>`);
    if (tentar) el.append(botao({ rotulo: 'Tentar de novo', aoClicar: tentar }));
    return el;
  },
  semPermissao({ oQue = 'esta parte', texto = `Para ver ${oQue}, peça o acesso a quem coordena a campanha.`, acao = null } = {}) {
    const el = html(`<section class="estado sem-permissao" data-estado="sem-permissao"><span class="selo">Sem permissão</span><h2>O seu perfil não mostra ${esc(oQue)}</h2><p class="apoio">${esc(texto)}</p></section>`);
    if (acao) el.append(botao(acao, 'bt sec'));
    return el;
  },
};
