/* web/js/componentes/navegacao.js
   Navegacao: os mesmos destinos em 2 lugares. No computador, na barra de vidro do topo; no celular, na barra fixa do
   rodapé. Os 2 ficam no HTML; o CSS mostra um. O topo traz também a busca e o botão da conta, nos 2 tamanhos.
   destinos: [{ chave, nome, icone? }]. O ícone sai de icones.js pela chave.
   contexto: { onde, nome, perfil, busca }: a candidatura ou a organização aberta, o nome da conta, o perfil e o texto
   do botão de busca.
   Nada abre de lado: a busca e a conta abrem em janela no centro. */
import { esc, html, iniciais } from '../util.js';
import { NOME_PRODUTO } from '../config.js';
import { SIMBOLO } from './tema.js';
import { icone } from './icones.js';

const mac = () => /Mac|iPhone|iPad/.test(navigator.platform || '');

// o nome para leitor de tela traz todo o texto à vista: quem fala o que lê aciona o botão certo
export function Navegacao({ destinos, contexto, aoBuscar, aoConta }) {
  const atalho = mac() ? 'Cmd K' : 'Ctrl K';
  const topo = html(`<header class="topo">
    <a class="topo-marca" href="#/">${SIMBOLO}<span><b>${NOME_PRODUTO}</b><span class="onde" title="${esc(contexto.onde)}">${esc(contexto.onde)}</span></span></a>
    <nav class="topo-nav" aria-label="Principal">${destinos.map((d) => `<a class="item" href="#/${d.chave}" data-destino="${d.chave}">${esc(d.nome)}</a>`).join('')}</nav>
    <div class="topo-lado">
      <button type="button" class="bt-busca" data-buscar aria-haspopup="dialog" aria-label="${esc(contexto.busca)} ${atalho}" aria-keyshortcuts="Control+K Meta+K">${icone('busca')}<span class="txt" aria-hidden="true">${esc(contexto.busca)}</span> <kbd aria-hidden="true">${atalho}</kbd></button>
      <button type="button" class="bt-conta" data-conta aria-haspopup="dialog"><span class="avatar conta" aria-hidden="true"></span><span class="txt"><b data-nome-conta></b> <span data-perfil-conta>${esc(contexto.perfil)}</span></span></button>
    </div></header>`);
  const barra = html(`<nav class="barra" aria-label="Principal">${destinos.map((d) => `<a class="item" href="#/${d.chave}" data-destino="${d.chave}"><span class="ic">${icone(d.icone || d.chave)}</span><span class="nome">${esc(d.nome)}</span></a>`).join('')}</nav>`);

  const conta = topo.querySelector('[data-conta]');
  // Minha conta muda o nome sem recarregar a página
  const nomear = (nome) => {
    conta.querySelector('[data-nome-conta]').textContent = nome;
    conta.querySelector('.avatar').dataset.iniciais = iniciais(nome);
    // o perfil não se repete quando a conta tem o mesmo nome dele
    conta.querySelector('[data-perfil-conta]').hidden = nome === contexto.perfil;
    conta.setAttribute('aria-label', `Conta: ${nome}${nome === contexto.perfil ? '' : `, ${contexto.perfil}`}`);
  };
  nomear(contexto.nome);
  conta.addEventListener('click', () => aoConta(conta));
  topo.querySelector('[data-buscar]').addEventListener('click', (e) => aoBuscar(e.currentTarget));

  const marcar = (chave) => {
    for (const a of [...topo.querySelectorAll('[data-destino]'), ...barra.querySelectorAll('[data-destino]')]) {
      if (a.dataset.destino === chave) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
  };
  return { topo, barra, marcar, nomear };
}
