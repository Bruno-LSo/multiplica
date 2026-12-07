/* web/js/campos/nome-exibicao.js: CampoNomeExibicao. O nome que aparece (D22), opcional, de 2 a 40 caracteres.
   Serve ao convite e a Minha conta: vazio volta ao nome completo. */
import { campoTexto } from './campo.js';
import { normNomeExibicao, REGRA_NOME_EXIBICAO } from '../regras.js';

export function CampoNomeExibicao({ valor = '' } = {}) {
  const c = campoTexto({ rotulo: 'Como quer aparecer', opcional: true, dica: `${REGRA_NOME_EXIBICAO} Use de 2 a 40 caracteres.`,
    regra: normNomeExibicao, autocomplete: 'nickname', maxlength: 40, mostrarGravado: false });
  c.input.value = valor || '';
  return c;
}
