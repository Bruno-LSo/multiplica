/* web/js/componentes/senha-codigo.js
   "Esqueci a senha": no mesmo cartão da tela Entrar, a pessoa pede o código por e-mail e cria a senha nova.
   Passo 1: o e-mail. Passo 2: o código de 6 números e a senha nova, com a regra à vista.
   A tela nunca diz se o e-mail tem conta. Servidor sem envio de e-mail: a tela manda falar com quem administra a equipe.
   Só é lido quando a pessoa toca no botão, para não pesar na abertura da tela Entrar. */
import dados from '../dados.js';
import { MODO } from '../config.js';
import { mensagemDe } from '../erros.js';
import { html, anunciar } from '../util.js';
import { campoTexto } from '../campos/campo.js';
import { normEmail, digitos, conferirSenha } from '../regras.js';
import { AJUDAS } from '../telas/ajudas.js';
import { Ajuda } from './ajuda.js';
import { campoSenhaNova, ocupado, livre } from './senha.js';

const ENVIADO = 'Se este e-mail tiver conta, o código chega em alguns minutos.';
const SEM_ENVIO = new Set(['email_nao_configurado', 'funcao_ausente']);

// aoGravar(email, senha): a senha nova já vale. aoVoltar: volta ao formulário de entrar.
export function formSenhaCodigo({ inicial = '', aoGravar, aoVoltar }) {
  const form = html('<form class="cartao form-entrar" novalidate data-senha-codigo><div class="titulo-ajuda"><h1>Esqueci a senha</h1></div></form>');
  form.firstElementChild.append(Ajuda('Esqueci a senha', AJUDAS.senhaCodigo));
  const passo = html('<div class="passo"></div>');
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const voltar = html('<button type="button" class="bt link">Voltar para Entrar</button>');
  voltar.addEventListener('click', aoVoltar);
  form.append(passo);
  let enviar = null;
  form.addEventListener('submit', (e) => { e.preventDefault(); erro.textContent = ''; enviar(); });

  // roda a ação com o botão ocupado; a falha aparece no formulário
  async function comBotao(bt, texto, fazer) {
    ocupado(bt, texto);
    try { await fazer(); } catch (ex) {
      erro.textContent = SEM_ENVIO.has(ex.codigo) ? mensagemDe('email_nao_configurado') : ex.message;
    } finally { if (bt.isConnected) livre(bt); }
  }

  const email = campoTexto({ rotulo: 'E-mail', regra: normEmail, tipo: 'email', inputmode: 'email', autocomplete: 'username', mostrarGravado: false });
  email.input.value = inicial;
  function pedirEmail() {
    const ok = html('<button type="submit" class="bt cheio">Enviar código</button>');
    passo.replaceChildren(html('<p class="apoio">Digite o <span class="nw">e-mail</span> do seu login. O código para criar a senha chega nele.</p>'), email.el, erro, ok, voltar);
    enviar = () => {
      const r = email.ler();
      if (r.erro) return email.focar();
      return comBotao(ok, 'Enviando', async () => { await dados.senha_codigo_pedir(r.valor); pedirCodigo(r.valor); });
    };
  }

  function pedirCodigo(destino) {
    const codigo = campoTexto({ rotulo: 'Código de 6 números', inputmode: 'numeric', autocomplete: 'one-time-code', mostrarGravado: false, mascara: (v) => digitos(v).slice(0, 6),
      regra: (v) => (/^\d{6}$/.test(v) ? { valor: v } : { erro: 'Digite os 6 números do código.' }) });
    const nova = campoSenhaNova(destino);
    const ok = html('<button type="submit" class="bt cheio">Gravar a senha nova</button>');
    const outro = html('<button type="button" class="bt link">Enviar outro código</button>');
    const nota = html(`<div class="nota"><p>${ENVIADO}</p>${MODO === 'exemplo' ? '<p data-exemplo>No exemplo, o código é 000000.</p>' : ''}</div>`);
    const saidas = html('<div class="saidas"></div>');
    saidas.append(outro, voltar);
    // o gerenciador de senhas do navegador guarda a senha nova com este e-mail
    const quem = html('<input type="email" autocomplete="username" hidden>');
    quem.value = destino;
    passo.replaceChildren(nota, quem, codigo.el, nova.el, erro, ok, saidas);
    outro.addEventListener('click', () => {
      erro.textContent = '';
      comBotao(outro, 'Enviando', async () => { await dados.senha_codigo_pedir(destino); codigo.input.value = ''; codigo.focar(); anunciar(`${ENVIADO} Vale o último código.`); });
    });
    enviar = () => {
      const c = codigo.ler();
      if (c.erro) return codigo.focar();
      const s = conferirSenha(nova.input.value, destino);
      if (s) { erro.textContent = mensagemDe(s); return nova.input.focus(); }
      return comBotao(ok, 'Gravando', async () => {
        try { await dados.senha_codigo_usar(destino, c.valor, nova.input.value); } catch (ex) { (/^senha_/.test(ex.codigo) ? nova.input : codigo.input).focus(); throw ex; }
        await aoGravar(destino, nova.input.value);
      });
    };
    codigo.focar();
    anunciar(ENVIADO);
  }

  pedirEmail();
  return { el: form, focar: () => email.focar() };
}
