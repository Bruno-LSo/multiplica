/* web/js/sem-conexao.js
   Tela "Sem conexão", que o service worker mostra no lugar da página pedida. O endereço continua o da página.
   "Tentar de novo" pergunta ao servidor antes de recarregar. Quando a internet volta, a página abre sozinha. */
const botao = document.getElementById('tentar');
const retorno = document.getElementById('retorno');

async function tentar() {
  botao.disabled = true;
  retorno.textContent = 'Procurando a internet.';
  try {
    await fetch('/app/versao.json', { cache: 'no-store' });
    location.reload();
  } catch {
    retorno.textContent = 'Ainda sem internet. Confira o Wi-Fi ou os dados do celular e tente de novo.';
    botao.disabled = false;
    botao.focus();
  }
}
botao.addEventListener('click', tentar);
addEventListener('online', tentar);
