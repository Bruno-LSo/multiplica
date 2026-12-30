/* web/js/telas/mudar-link.js
   "Mudar o final do link" de um convite que já existe, com o mesmo campo da criação (FinalDoLink): a candidatura em Ajustes,
   a Frente e o Partido em Convites (link_final_mudar). O final antigo continua a abrir o mesmo convite.
   depois(slug) recebe o final que ficou. */
import dados from '../dados.js';
import { html } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { avisar } from '../componentes/aviso.js';
import { ocupado, livre } from '../componentes/senha.js';
import { FinalDoLink } from '../campos/final-do-link.js';

export function botaoMudarLink({ acesso, slug, titulo, depois, classe = 'bt link' }) {
  let atual = slug;
  const b = html(`<button type="button" class="${classe}" data-mudar-final>Mudar o final do link</button>`);
  b.addEventListener('click', () => {
    const form = html('<form class="secao form-link" novalidate></form>');
    const link = FinalDoLink({ id: 'ml-slug', titulo, inicial: atual });
    const erro = html('<p class="retorno erro" role="alert"></p>'), ok = html('<button type="submit" class="bt cheio">Gravar o link</button>');
    form.append(link.el, html('<p class="nota" role="note">O link antigo e o QR que você já mandou continuam a abrir este convite.</p>'), PeJanela(erro, ok));
    const j = abrirJanela({ titulo: 'Mudar o final do link', conteudo: form, origem: b });
    form.addEventListener('input', () => { erro.textContent = ''; }); // o erro é do final que saiu
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const novo = link.ler();
      erro.textContent = novo.erro || (novo.valor === atual ? 'O final do link é o mesmo. Digite outro ou feche a janela.' : '');
      if (erro.textContent) return link.abrir();
      ocupado(ok, 'Gravando');
      try {
        await dados.link_final_mudar(acesso, novo.valor);
        atual = novo.valor;
        j.fechar();
        avisar('Link mudado. O link antigo continua a abrir o convite.');
        depois(atual);
      } catch (ex) { erro.textContent = ex.message; if (/^slug_/.test(ex.codigo)) link.abrir(); } finally { if (ok.isConnected) livre(ok); }
    });
    link.focar();
  });
  return b;
}
