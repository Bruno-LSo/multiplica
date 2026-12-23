/* web/js/telas/gestao.js
   Gestão: 1 cartão por tela de gestão que o perfil abre. O cartão leva à tela; nela, "Voltar para Gestão". */
import { esc, html } from '../util.js';
import { icone } from '../componentes/icones.js';
import { TELAS } from '../rotas-app.js';

export async function telaGestao(alvo, ctx) {
  const lista = html('<nav class="gestao" aria-label="Telas de gestão"></nav>');
  for (const k of ctx.casca.gestao) {
    const t = TELAS[k];
    lista.append(html(`<a class="cartao" href="#/${k}" data-cartao="${k}"><span class="ic">${icone(t.icone || k)}</span><b>${esc(t.nome)}</b><span class="apoio">${esc(t.texto)}</span></a>`));
  }
  alvo.replaceChildren(html('<h1>Gestão</h1>'), lista);
}
