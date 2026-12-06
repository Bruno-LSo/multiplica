/* web/js/campos/nome.js: CampoNome. 2 palavras ou mais, só letras, de 5 a 80 caracteres. */
import { campoTexto } from './campo.js';
import { normNome } from '../regras.js';

export const CampoNome = ({ rotulo = 'Nome completo', opcional = false } = {}) =>
  campoTexto({ rotulo, opcional, regra: normNome, autocomplete: 'name', maxlength: 80 });
