/* web/js/componentes/so-ler.js
   Formulário para quem abre o assunto e não edita: os campos ficam só para ler, sem o botão de gravar, com o motivo. */
import { html } from '../util.js';

export function soLer(form) {
  form.querySelectorAll('input, select, textarea').forEach((x) => { x.disabled = true; });
  form.querySelector('[type="submit"]').remove();
  form.append(html('<p class="apoio" data-so-ler>O seu perfil abre este assunto só para ler. Quem tem a permissão Mudar dados grava aqui.</p>'));
}
