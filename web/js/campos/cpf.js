/* web/js/campos/cpf.js: CampoCpf. Máscara 000.000.000-00, 2 verificadores, recusa números repetidos. */
import { campoTexto } from './campo.js';
import { normCpf, mascaraCpf } from '../regras.js';

export const CampoCpf = ({ rotulo = 'CPF', opcional = true } = {}) =>
  campoTexto({ rotulo, opcional, regra: normCpf, mascara: mascaraCpf, inputmode: 'numeric', maxlength: 14, placeholder: '000.000.000-00' });
