/* web/js/componentes/qr.js
   QR do link, desenhado no navegador com a biblioteca local qrcode-generator, que carrega só quando a tela pede.
   CaixaQr devolve a caixa na hora; o desenho entra depois, com a legenda. Se a biblioteca não chegar, a caixa diz o que fazer. */
import { esc, html } from '../util.js';

export const LEGENDA_QR = 'Mostre o QR para quem está perto.';

async function qrSvg(texto, descricao) {
  const { default: qrcode } = await import('../../vendor/qrcode.mjs');
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: descricao });
}

export function CaixaQr(url, legenda = LEGENDA_QR) {
  const caixa = html('<div class="qr" aria-busy="true"></div>');
  qrSvg(url, `QR do link ${url.replace(/^https?:\/\//, '')}`)
    .then((svg) => { caixa.innerHTML = `${svg}<p class="t-legenda">${esc(legenda)}</p>`; })
    .catch(() => { caixa.innerHTML = '<p class="apoio">O QR não carregou. Use Copiar link.</p>'; })
    .finally(() => caixa.removeAttribute('aria-busy'));
  return caixa;
}
