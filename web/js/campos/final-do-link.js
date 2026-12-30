/* web/js/campos/final-do-link.js
   O link de convite já pronto, calculado do nome, com "Mudar o final do link" para quem quer outro.
   titulo: 1 frase que diz para que o link serve. Devolve { el, seguir(nome), ler(), abrir() }.
   inicial: o final de um link que já existe. O campo nasce aberto com ele, sem marca de erro.
   ler() devolve o mesmo que normSlug. abrir() mostra o campo e leva o foco: é o caminho de todo erro no final do link. */
import { esc, html, linkHtml } from '../util.js';
import { normSlug } from '../regras.js';
import { enderecoDoConvite } from '../config.js';
import { seguirNome } from '../componentes/slug-do-nome.js';

export function FinalDoLink({ id, titulo, inicial = '' }) {
  const el = html(`<div class="campo final-do-link" role="group" aria-labelledby="${id}-t"><p class="titulo-link" id="${id}-t">${esc(titulo)}</p>
    <p class="link-endereco" id="${id}-l"></p>
    <button type="button" class="bt link" data-mudar-link>Mudar o final do link</button>
    <div class="campo" data-editar-link hidden><label for="${id}">Final do link</label><p class="dica" id="${id}-d">Letras sem acento, números e hífen.</p><input id="${id}" maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="${id}-d ${id}-l"></div></div>`);
  const $ = (s) => el.querySelector(s);
  const input = $('input'), botao = $('[data-mudar-link]');
  const mostrar = () => {
    input.removeAttribute('aria-invalid');
    $('.link-endereco').innerHTML = linkHtml(enderecoDoConvite(input.value.trim().toLowerCase()));
  };
  const mostrarCampo = () => { botao.hidden = true; $('[data-editar-link]').hidden = false; };
  const editar = () => { mostrarCampo(); input.focus(); };
  botao.addEventListener('click', editar);
  if (inicial) {
    input.value = inicial;
    input.addEventListener('input', mostrar);
    mostrarCampo();
  }
  mostrar();
  return {
    el,
    seguir: (nome) => seguirNome(nome, input, mostrar),
    ler: () => normSlug(input.value),
    focar: () => input.focus(),
    abrir: () => { input.setAttribute('aria-invalid', 'true'); editar(); },
  };
}
