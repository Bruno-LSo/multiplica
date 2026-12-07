/* web/js/telas/conta.js
   Minha conta: janela no centro, aberta pelo nome da pessoa no topo ou pelo menu. Nome completo só para ler,
   "Como quer aparecer" com "Gravar" (conta_nome_mudar) e a troca de senha, com o mesmo formulário da entrada.
   aoMudarNome recebe o nome que o banco devolve, para o topo e o menu mudarem sem recarregar. */
import dados from '../dados.js';
import { esc, html, anunciar } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { formSenha, ocupado, livre } from '../componentes/senha.js';
import { CampoNomeExibicao } from '../campos/nome-exibicao.js';

export function abrirMinhaConta({ conta, origem = null, aoMudarNome = () => {} }) {
  const corpo = html(`<div class="minha-conta"><dl class="ficha-dados">
      <div><dt>Nome completo</dt><dd>${esc(conta.nome_completo || conta.nome)}</dd></div>
      <div><dt>E-mail</dt><dd>${esc(conta.email)}</dd></div></dl></div>`);
  const form = html('<form class="form-conta" novalidate></form>');
  const campo = CampoNomeExibicao({ valor: conta.nome_exibicao });
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const gravar = html('<button type="submit" class="bt cheio">Gravar</button>');
  form.append(campo.el, erro, gravar);
  const senha = html('<button type="button" class="bt sec">Trocar a senha</button>');
  corpo.append(form, senha);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const r = campo.ler();
    if (r.erro) return campo.focar();
    ocupado(gravar, 'Gravando');
    try {
      const nova = await dados.conta_nome_mudar(r.valor ?? '');
      Object.assign(conta, nova);
      campo.input.value = nova.nome_exibicao || '';
      aoMudarNome(nova.nome);
      // a linha de erro tem role="alert": a confirmação é lida ali, 1 vez
      erro.className = 'retorno';
      erro.textContent = `Gravado. Você aparece como ${nova.nome}.`;
    } catch (ex) {
      erro.className = 'retorno erro';
      erro.textContent = ex.message;
      campo.focar();
    } finally { if (gravar.isConnected) livre(gravar); }
  });

  // a troca de senha abre na mesma janela, com "Voltar"
  senha.addEventListener('click', () => {
    const f = formSenha({ email: conta.email, classe: 'form-conta', aoTrocar: async () => { anunciar('Senha trocada.'); j.fechar(); } });
    const j = abrirJanela({ titulo: 'Trocar a senha', estreita: true, conteudo: f });
    f.querySelector('input').focus();
  });

  return abrirJanela({ titulo: 'Minha conta', estreita: true, conteudo: corpo, origem });
}
