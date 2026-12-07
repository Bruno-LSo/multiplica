/* web/js/componentes/senha-inicial.js
   Mostra a senha inicial 1 vez, na janela de quem criou o acesso: a senha, "Copiar" e o aviso de repassar.
   A senha não fica em lista, histórico nem planilha: ao fechar a janela, ela some da tela.
   Conta que já existia não ganha senha: a janela diz que a pessoa entra com a senha que já tem. */
import { esc, html, anunciar } from '../util.js';
import { abrirJanela } from './janela.js';

export function mostrarSenhaInicial({ titulo = 'Acesso criado', email, senha, conta_nova = !!senha, origem = null, aoFechar = null }) {
  const corpo = html(`<div class="secao senha-inicial"></div>`);
  if (conta_nova && senha) {
    corpo.innerHTML = `<p>Senha inicial de <b>${esc(email)}</b>:</p>
      <p class="senha-caixa"><code>${esc(senha)}</code></p>
      <div class="acoes"><button type="button" class="bt" data-copiar>Copiar a senha</button></div>
      <p class="nota" role="note">Repasse a senha à pessoa por um canal seguro. Ela aparece só agora. No primeiro acesso, a pessoa troca a senha.</p>`;
    corpo.querySelector('[data-copiar]').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(senha); b.textContent = 'Senha copiada'; anunciar('Senha copiada.'); } catch { b.textContent = 'Copie a senha acima'; }
    });
  } else {
    corpo.innerHTML = `<p><b>${esc(email)}</b> já tem login na Multiplica.</p><p class="apoio">A pessoa entra com a senha que já tem. Não há senha nova para repassar.</p>`;
  }
  const ok = html('<button type="button" class="bt sec">Concluir</button>');
  corpo.append(ok);
  const j = abrirJanela({ titulo, conteudo: corpo, estreita: true, origem, aoFechar });
  ok.addEventListener('click', () => j.fechar());
  return j;
}
