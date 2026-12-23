/* web/js/componentes/acoes-link.js
   Os botões de um link de convite, iguais em Hoje, em Convites e nos convites da organização:
   mandar no WhatsApp, copiar o link e mostrar o QR. */
import { esc, html, anunciar } from '../util.js';
import { abrirJanela } from './janela.js';
import { qrSvg } from './qr.js';

export function acoesDoLink(url, { mensagem, tituloQr = 'QR do seu link', legenda = 'Mostre o QR para quem está perto.' }) {
  const enviar = html(`<a class="bt" href="https://wa.me/?text=${encodeURIComponent(`${mensagem} ${url}`)}" target="_blank" rel="noopener noreferrer">Mandar no WhatsApp</a>`);
  const copiar = html('<button type="button" class="bt sec" data-copiar>Copiar link</button>');
  copiar.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url); copiar.textContent = 'Link copiado'; anunciar('Link copiado.'); } catch { copiar.textContent = 'Copie o link acima'; }
  });
  const qr = html('<button type="button" class="bt sec" data-qr>Mostrar QR</button>');
  qr.addEventListener('click', async () => {
    const j = abrirJanela({ titulo: tituloQr, estreita: true, conteudo: '<div class="qr" aria-busy="true"></div>', origem: qr });
    const q = j.corpo.querySelector('.qr');
    q.innerHTML = `${await qrSvg(url, `QR do link ${url}`)}<p class="t-legenda">${esc(legenda)}</p>`;
    q.removeAttribute('aria-busy');
  });
  return [enviar, copiar, qr];
}
