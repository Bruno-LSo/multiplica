/* web/js/campos/data.js: CampoData. Dia, mês e ano com máscara. Grava aaaa-mm-dd. Pede 16 anos ou mais. */
import { campoTexto } from './campo.js';
import { normData, mascaraData } from '../regras.js';

export const CampoData = ({ rotulo = 'Data de nascimento', opcional = true } = {}) =>
  campoTexto({ rotulo, opcional, regra: (v) => normData(v), mascara: mascaraData, inputmode: 'numeric', autocomplete: 'bday', maxlength: 10, placeholder: 'dd/mm/aaaa' });
