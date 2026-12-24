/* web/js/telas/recarregar.js: depois de gravar, desenha a mesma tela de novo, com os filtros que estão no endereço. */
import { avisar } from '../componentes/aviso.js';

export const recarregador = (tela, alvo, ctx) => () => tela(alvo, ctx, new URLSearchParams(location.hash.split('?')[1]))
  .catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
