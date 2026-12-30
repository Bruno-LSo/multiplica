/* web/js/telas/mudar-dados.js
   Mudar dados de uma candidatura numa janela no centro: partido, cargo, ano da eleição, estado, cidade e número de urna.
   Organização: organizacao_candidatura_ajustar; na Frente, sem partido nem número. Plataforma: plataforma_candidatura_mudar,
   o único caminho para mudar partido e número de uma candidatura da Frente. Manda só o que mudou. */
import { esc, html } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { avisar } from '../componentes/aviso.js';
import { ocupado, livre } from '../componentes/senha.js';
import { CamposCandidatura } from '../campos/candidatura.js';

export function abrirMudarDados({ nome, origem, inicial = {}, partido = false, numero = true, dica = '', gravar, depois }) {
  const form = html(`<form class="secao form-candidatura" novalidate>${dica ? `<p class="dica">${esc(dica)}</p>` : ''}</form>`);
  const campos = CamposCandidatura({ id: 'md', partido, numero, ano: true, inicial, parcial: true });
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Gravar os dados</button>');
  form.append(campos.el, PeJanela(erro, ok));
  const j = abrirJanela({ titulo: `Mudar dados de ${nome}`, conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const r = campos.ler();
    if (r.erro) { erro.textContent = r.erro; return r.focar(); }
    if (!Object.keys(r.valor).length) { erro.textContent = 'Nenhum dado mudou. Mude um campo ou feche a janela.'; return campos.focar(); }
    ocupado(ok, 'Gravando');
    try {
      await gravar(r.valor);
      j.fechar();
      avisar(`Dados de ${nome} gravados.`);
      depois?.();
    } catch (ex) { erro.textContent = ex.message; } finally { if (ok.isConnected) livre(ok); }
  });
  campos.focar();
  return j;
}
