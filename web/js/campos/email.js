/* web/js/campos/email.js: CampoEmail. Minúsculo, 1 arroba, domínio com ponto, até 120 caracteres. */
import { campoTexto } from './campo.js';
import { normEmail } from '../regras.js';

export const CampoEmail = ({ rotulo = 'E-mail', opcional = true } = {}) =>
  campoTexto({ rotulo, opcional, regra: normEmail, tipo: 'email', inputmode: 'email', autocomplete: 'email', maxlength: 120 });
