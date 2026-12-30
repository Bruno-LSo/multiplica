/* web/js/componentes/senha-inicial.js
   Mostra a senha inicial 1 vez, na janela de quem criou o acesso: a senha, "Copiar" e o aviso de repassar.
   A senha não fica em lista, histórico nem planilha: ao fechar a janela, ela some da tela.
   Conta que já existia não ganha senha: a janela diz que a pessoa entra com a senha que já tem e o que houve com o e-mail do acesso novo.
   aviso: o que houve com o e-mail que o sistema manda à pessoa (aviso_email do banco). Sem valor, a janela não fala dele.
   repetida: a gravação entrou e a resposta com a senha se perdeu. gerar() traz uma senha nova, no mesmo lugar. */
import { NOME_PRODUTO } from '../config.js';
import { emailHtml, esc, html } from '../util.js';
import { abrirJanela } from './janela.js';
import { ligarCopiar } from './copiar.js';
import { PeJanela } from './pe-janela.js';

const AVISOS = {
  pedido: 'O sistema também mandou um <span class="nw">e-mail</span> à pessoa, com o passo para criar a própria senha.',
  recusado_limite: 'O <span class="nw">e-mail</span> de aviso não saiu: o limite de envios foi atingido. Repasse a senha.',
  falhou: 'O <span class="nw">e-mail</span> de aviso não saiu. Repasse a senha.',
};

const AVISOS_JA_TEM = {
  pedido: 'O sistema mandou um <span class="nw">e-mail</span> à pessoa sobre o acesso novo.',
  recusado_limite: 'O <span class="nw">e-mail</span> de aviso não saiu: o limite de envios foi atingido. Avise a pessoa.',
  falhou: 'O <span class="nw">e-mail</span> de aviso não saiu. Avise a pessoa.',
};

export function mostrarSenhaInicial({ titulo = 'Acesso criado', email, senha, conta_nova = !!senha, repetida = false, aviso = '', gerar = null, origem = null, aoFechar = null }) {
  const corpo = html('<div class="secao senha-inicial"></div>');
  const ok = html('<button type="button" class="bt sec">Concluir</button>'), pe = PeJanela(ok);
  const mostrar = (s, avisado) => {
    corpo.innerHTML = `<p class="de-quem">Senha inicial de <b>${emailHtml(email)}</b>:</p>
      <p class="senha-caixa"><code>${esc(s)}</code></p>
      <div class="acoes"><button type="button" class="bt" data-copiar>Copiar a senha</button></div>
      <p class="nota" role="note">Repasse a senha à pessoa por um canal seguro. Ela aparece só agora. No primeiro acesso, a pessoa troca a senha.</p>
      ${AVISOS[avisado] ? `<p class="apoio" data-aviso>${AVISOS[avisado]}</p>` : ''}`;
    ligarCopiar(corpo.querySelector('[data-copiar]'), s, { feito: 'Senha copiada', senao: 'Copie a senha acima' });
    corpo.append(pe);
  };
  if (repetida) {
    corpo.innerHTML = `<p>O acesso de <b>${emailHtml(email)}</b> foi gravado, mas a internet caiu antes de a senha chegar. Essa senha se perdeu.</p>
      <p class="apoio">Gere uma senha nova para repassar. Se a pessoa já tinha login na ${NOME_PRODUTO}, ela entra com a senha que já tem: nesse caso, toque em Concluir.</p>
      <p class="retorno erro" role="alert"></p><div class="acoes"><button type="button" class="bt" data-gerar>Gerar senha nova</button></div>`;
    corpo.querySelector('[data-gerar]').addEventListener('click', async (e) => {
      const b = e.currentTarget, erro = corpo.querySelector('[role="alert"]');
      b.disabled = true;
      erro.textContent = '';
      try {
        const r = await gerar();
        if (r.senha_inicial) { mostrar(r.senha_inicial, r.aviso_email); return; }
        erro.textContent = 'A internet caiu de novo antes de a senha chegar. Gere outra.';
      } catch (ex) { erro.textContent = ex.message; }
      b.disabled = false;
    });
    corpo.append(pe);
  } else if (conta_nova && senha) mostrar(senha, aviso);
  else {
    corpo.innerHTML = `<p><b>${emailHtml(email)}</b> já tem login na ${NOME_PRODUTO}.</p><p class="apoio">A pessoa entra com a senha que já tem. Não há senha nova para repassar.</p>${AVISOS_JA_TEM[aviso] ? `<p class="apoio" data-aviso>${AVISOS_JA_TEM[aviso]}</p>` : ''}`;
    corpo.append(pe);
  }
  const j = abrirJanela({ titulo, conteudo: corpo, estreita: true, origem, aoFechar });
  ok.addEventListener('click', () => j.fechar());
  return j;
}
