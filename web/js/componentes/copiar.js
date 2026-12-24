/* web/js/componentes/copiar.js: botão que copia um texto e diz se copiou, e o de mandar o link no WhatsApp. feito: o texto depois de copiar; senao: o texto quando o navegador não deixa. */
import { anunciar, html } from '../util.js';

export function ligarCopiar(botao, texto, { feito, senao }) {
  botao.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(texto); botao.textContent = feito; anunciar(`${feito}.`); } catch { botao.textContent = senao; }
  });
  return botao;
}
export const copiarLink = (botao, url) => ligarCopiar(botao, url, { feito: 'Link copiado', senao: 'Copie o link acima' });
export const mandarNoWhatsApp = (mensagem, url) => html(`<a class="bt" href="https://wa.me/?text=${encodeURIComponent(`${mensagem} ${url}`)}" target="_blank" rel="noopener noreferrer">Mandar no WhatsApp</a>`);
