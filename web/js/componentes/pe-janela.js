/* web/js/componentes/pe-janela.js
   Pé da janela: o erro e os botões ficam à vista, e só o miolo rola (.pe-janela, em base.css).
   Quem monta o formulário em texto escreve <div class="pe-janela"> no lugar. */
import { html } from '../util.js';

export function PeJanela(...els) {
  const pe = html('<div class="pe-janela"></div>');
  pe.append(...els);
  return pe;
}
