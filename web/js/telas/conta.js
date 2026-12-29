/* web/js/telas/conta.js
   Conta: a janela do botão com o nome, no canto do topo. Traz onde a pessoa está, Minha conta, tema claro ou escuro,
   Trocar de acesso (com mais de 1 acesso), Instalar o aplicativo (quando o navegador deixa) e Sair.
   Minha conta: nome completo só para ler, "Como quer aparecer" com "Gravar" (conta_nome_mudar) e a troca de senha,
   com o mesmo formulário da entrada. aoMudarNome recebe o nome que o banco devolve, para o topo mudar sem recarregar. */
import dados from '../dados.js';
import { esc, html, anunciar, iniciais } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { formSenha, ocupado, livre } from '../componentes/senha.js';
import { aplicarTema, botaoTema, temaAtual } from '../componentes/tema.js';
import { icone } from '../componentes/icones.js';
import { NOME, botaoInstalar, instalar, podeInstalar } from '../componentes/instalar.js';
import { CampoNomeExibicao } from '../campos/nome-exibicao.js';

// a troca de senha abre na mesma janela, com "Voltar"
function abrirTrocaSenha(conta, origem = null) {
  const f = formSenha({ email: conta.email, classe: 'form-conta', aoTrocar: async () => { anunciar('Senha trocada.'); j.fechar(); } });
  const j = abrirJanela({ titulo: 'Trocar a senha', estreita: true, conteudo: f, origem });
  f.querySelector('input').focus();
}

// a janela da conta. escolhido: a linha de meus_acessos em uso; trocarAcesso: nulo com 1 acesso só
export function abrirConta({ conta, escolhido, origem = null, aoMudarNome, trocarAcesso, sair }) {
  const corpo = html(`<div class="minha-conta"><div class="conta-cab"><span class="avatar conta" aria-hidden="true"></span><span><b data-nome-conta></b><span class="apoio">${esc(conta.nome === escolhido.perfil ? escolhido.nome : `${escolhido.perfil} em ${escolhido.nome}`)}</span></span></div><div class="conta-acoes"></div></div>`);
  const nomear = (nome) => { corpo.querySelector('b').textContent = nome; corpo.querySelector('.avatar').textContent = iniciais(nome); };
  nomear(conta.nome);
  const acoes = corpo.querySelector('.conta-acoes');
  const botao = (nome, ic, aoClicar) => { const b = html(`<button type="button" class="bt sec cheio"><span class="ic">${icone(ic)}</span><span class="nome">${esc(nome)}</span></button>`); b.addEventListener('click', () => aoClicar(b)); acoes.append(b); };
  botao('Minha conta', 'conta', () => abrirMinhaConta({ conta, aoMudarNome: (nome) => { nomear(nome); aoMudarNome(nome); } }));
  acoes.append(botaoTema('bt sec cheio'));
  if (trocarAcesso) botao('Trocar de acesso', 'trocar', () => trocarAcesso());
  if (podeInstalar()) acoes.append(botaoInstalar());
  botao('Sair', 'sair', sair);
  return abrirJanela({ titulo: 'Conta', estreita: true, conteudo: corpo, origem });
}

// as mesmas ações, para a busca
export const acoesDaConta = ({ conta, aoMudarNome, trocarAcesso, sair }) => [
  { nome: 'Minha conta', icone: 'conta', palavras: 'nome perfil', executar: (fechar) => { fechar(); abrirMinhaConta({ conta, aoMudarNome }); } },
  { nome: 'Trocar a senha', icone: 'conta', palavras: 'conta', executar: (fechar) => { fechar(); abrirTrocaSenha(conta); } },
  temaAtual() === 'escuro' ? { nome: 'Usar tema claro', icone: 'tema', palavras: 'cor', executar: (fechar) => { fechar(); aplicarTema('claro'); } }
    : { nome: 'Usar tema escuro', icone: 'tema', palavras: 'cor', executar: (fechar) => { fechar(); aplicarTema('escuro'); } },
  ...(trocarAcesso ? [{ nome: 'Trocar de acesso', icone: 'trocar', palavras: 'candidatura organização', executar: (fechar) => { fechar(); trocarAcesso(); } }] : []),
  ...(podeInstalar() ? [{ nome: NOME, icone: 'baixar', palavras: 'aplicativo celular tela de início', executar: (fechar) => { fechar(); instalar(); } }] : []),
  { nome: 'Sair', icone: 'sair', palavras: 'encerrar', executar: (fechar) => { fechar(); sair(); } },
].map((a) => ({ grupo: 'Conta', detalhe: '', ...a }));

function abrirMinhaConta({ conta, origem = null, aoMudarNome = () => {} }) {
  const corpo = html(`<div class="minha-conta"><dl class="ficha-dados">
      <div><dt>Nome completo</dt><dd>${esc(conta.nome_completo || conta.nome)}</dd></div>
      <div><dt>E-mail</dt><dd>${esc(conta.email)}</dd></div></dl></div>`);
  const form = html('<form class="form-conta" novalidate></form>');
  const campo = CampoNomeExibicao({ valor: conta.nome_exibicao });
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const gravar = html('<button type="submit" class="bt">Gravar</button>');
  const senha = html('<button type="button" class="bt sec">Trocar a senha</button>');
  const acoes = html('<div class="acoes"></div>');
  acoes.append(gravar, senha);
  form.append(campo.el, PeJanela(erro, acoes));
  corpo.append(form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const r = campo.ler();
    if (r.erro) return campo.focar();
    ocupado(gravar, 'Gravando');
    try {
      let nova = await dados.conta_nome_mudar(r.valor ?? '');
      if (nova.repetida) nova = await dados.conta_minha(); // já gravado: o nome vem da leitura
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

  senha.addEventListener('click', () => abrirTrocaSenha(conta));

  return abrirJanela({ titulo: 'Minha conta', estreita: true, conteudo: corpo, origem });
}
