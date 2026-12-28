/* web/js/componentes/slug-do-nome.js: o final do link de convite sai do nome até a pessoa escrever o próprio endereço.
   aoMudar: chamado a cada mudança do endereço. Devolve usar(endereco), que troca o endereço e para de seguir o nome. */
import { slugDoNome } from '../regras.js';

export function seguirNome(nome, slug, aoMudar = () => {}) {
  let escrito = false;
  slug.addEventListener('input', () => { escrito = true; aoMudar(); });
  nome.addEventListener('input', () => { if (!escrito) { slug.value = nome.value.trim() ? slugDoNome(nome.value) : ''; aoMudar(); } });
  return (endereco) => { slug.value = endereco; escrito = true; };
}
