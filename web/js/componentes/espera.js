/* web/js/componentes/espera.js
   Espera que o banco pede depois de vários erros de entrada: conta os segundos e libera o botão no fim.
   Só é lido quando o banco pede, para não pesar na abertura da tela Entrar. */
import { plural } from '../formato.js';

// a contagem à vista; o leitor de tela ouve só o começo e o fim (o texto da contagem fica fora da fala)
export function esperar(ok, nota, segundos) {
  const fim = Date.now() + segundos * 1000;
  const texto = (n) => (n >= 60 ? `${plural(Math.floor(n / 60), 'minuto', 'minutos')}${n % 60 ? ` e ${plural(n % 60, 'segundo', 'segundos')}` : ''}` : plural(n, 'segundo', 'segundos'));
  ok.disabled = true;
  nota.hidden = false;
  nota.innerHTML = `<span class="so-leitor">Espere ${texto(segundos)} para tentar de novo.</span><span aria-hidden="true"></span>`;
  const conta = nota.lastElementChild;
  const andar = () => {
    const falta = Math.ceil((fim - Date.now()) / 1000);
    if (!ok.isConnected) return clearInterval(relogio);
    if (falta > 0) { conta.textContent = `Espere ${texto(falta)} para tentar de novo.`; return undefined; }
    clearInterval(relogio);
    ok.disabled = false;
    nota.textContent = 'Você já pode tentar de novo.';
    return undefined;
  };
  const relogio = setInterval(andar, 1000);
  andar();
}
