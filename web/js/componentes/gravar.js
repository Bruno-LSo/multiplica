/* web/js/componentes/gravar.js
   Gravar depois do aviso, igual em toda tela: "Desfazer" cancela antes de gravar. Se a gravação falha, a tela volta ao
   que era, diz o que houve e oferece "Tentar de novo". dados.js cuida para a repetição não gravar 2 vezes. */
import { avisar } from './aviso.js';

export function avisarFalha(e, repetir) {
  avisar(`Não foi possível confirmar a gravação. ${e.message}`, { tempo: 20000, acao: { rotulo: 'Tentar de novo', aoClicar: repetir } });
}

// gravar(): a chamada ao banco. depois(): recarrega a tela. voltar(): desfaz o que a tela já mostrou.
export function gravarComAviso(texto, gravar, { depois = null, voltar = null } = {}) {
  const tentar = () => gravar().then(() => depois?.(), (e) => { voltar?.(); avisarFalha(e, tentar); });
  avisar(texto, { aoConfirmar: tentar, aoDesfazer: voltar });
}
