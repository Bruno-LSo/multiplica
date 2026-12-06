/* web/js/componentes/qr.js
   QR do link, desenhado no navegador com a biblioteca local qrcode-generator. Carrega só quando a tela pede. */

export async function qrSvg(texto, descricao) {
  const { default: qrcode } = await import('../../vendor/qrcode.mjs');
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: descricao });
}
