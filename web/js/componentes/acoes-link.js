/* web/js/componentes/acoes-link.js
   Os botões de um link de convite, iguais em Hoje, em Convites e nos convites da organização:
   mandar no WhatsApp, copiar o link e mostrar o QR. */
import { html } from '../util.js';
import { abrirJanela } from './janela.js';
import { CaixaQr, LEGENDA_QR } from './qr.js';
import { copiarLink, mandarNoWhatsApp } from './copiar.js';

export function acoesDoLink(url, { mensagem, tituloQr = 'QR do seu link', legenda = LEGENDA_QR }) {
  const enviar = mandarNoWhatsApp(mensagem, url);
  const copiar = html('<button type="button" class="bt sec" data-copiar>Copiar link</button>');
  copiarLink(copiar, url);
  const qr = html('<button type="button" class="bt sec" data-qr>Mostrar QR</button>');
  qr.addEventListener('click', () => { abrirJanela({ titulo: tituloQr, estreita: true, conteudo: CaixaQr(url, legenda), origem: qr }); });
  return [enviar, copiar, qr];
}
