/* web/js/entrar.js
   Entrada com o login próprio (PROJETO.md, 8.4, item 1): e-mail e senha, "Manter neste aparelho",
   troca obrigatória da senha inicial com a regra à vista, "Esqueci a senha" por código, no mesmo cartão, e a mensagem de sessão terminada.
   Com mais de um acesso, a pessoa escolhe numa janela no centro; quem administra a plataforma vê a Plataforma.
   Depois de vários erros, o banco pede espera (espere_segundos): a tela conta e libera o botão no fim.
   ?ligar=<slug>: veio do convite de candidatura; o endereço vai junto até a tela Frente.
   Toda etapa é 1 cartão só, no centro exato da tela e sem rolar: marca, título, campos, botão e links no mesmo eixo.
   "Perfis para testar" só existe no modo exemplo: abre no mesmo cartão, e o perfil escolhido volta com o formulário preenchido. */
import dados from './dados.js';
import { CHAVE_ACESSO, CHAVE_LIGAR, CHAVE_ORIGEM, NOME_PRODUTO, PERFIS_TESTE, SENHA_TESTE } from './config.js';
import { mensagemDe } from './erros.js';
import { $, esc, html, anunciar } from './util.js';
import { marcaHtml, botaoTema } from './componentes/tema.js';
import { campoTexto } from './campos/campo.js';
import { normEmail } from './regras.js';
import { campoSenha, formSenha, ocupado, livre } from './componentes/senha.js';
import { fundoVivo, luzDoPonteiro, entrarSecoes } from './efeitos.js';
import { ligarServico, limparAparelho } from './servico.js';
import { botaoInstalar, voltarFechaJanela } from './componentes/instalar.js';
import { acessosDaConta, escolherAcesso } from './componentes/escolha-acesso.js';

const raiz = $('#entrar');
const pedido = new URLSearchParams(location.search);

// a marca no alto do cartão e, no pé, os links de apoio com a troca de tema
function moldura(cartao, ...links) {
  const pe = html('<div class="entrar-pe"></div>');
  pe.append(...links.filter(Boolean), botaoTema('bt link'));
  cartao.prepend(html(`<header class="entrar-topo">${marcaHtml()}</header>`));
  cartao.append(pe);
  return cartao;
}

// inicial e nota: a volta do "Esqueci a senha", com a senha nova já gravada
function telaLogin({ inicial = '', nota = '' } = {}) {
  const form = html(`<form class="cartao form-entrar" novalidate>
      <h1>Entrar</h1><p class="apoio">Use o <span class="nw">e-mail</span> e a senha do seu login na ${NOME_PRODUTO}.</p></form>`);
  if (pedido.get('sessao') === 'terminou') form.append(html('<p class="nota" role="status">A sua sessão terminou. Entre de novo.</p>'));
  if (nota) form.append(html(`<p class="nota" role="status">${esc(nota)}</p>`));
  const email = campoTexto({ rotulo: 'E-mail', regra: normEmail, tipo: 'email', inputmode: 'email', autocomplete: 'username', mostrarGravado: false });
  email.input.value = inicial;
  const senha = campoSenha({ id: 'senha', rotulo: 'Senha', autocomplete: 'current-password' });
  const manter = html('<label class="caixa"><input type="checkbox" id="manter"><span>Manter neste aparelho</span></label>');
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio" id="entrar-ok">Entrar</button>');
  const esqueci = html('<button type="button" class="bt link">Esqueci a senha</button>');
  const espera = html('<p class="nota" role="status" data-espera hidden></p>');
  form.append(email.el, senha.el, manter, erro, espera, ok, esqueci);

  // o cartão troca de conteúdo no mesmo lugar; Voltar devolve o formulário como estava
  esqueci.addEventListener('click', async () => {
    erro.textContent = '';
    let m;
    try { m = await import('./componentes/senha-codigo.js'); } catch { erro.textContent = mensagemDe('rede'); return; }
    if (!form.isConnected) return; // 2 toques: o 1º já trocou
    const codigo = m.formSenhaCodigo({ inicial: email.input.value.trim(),
      aoVoltar: () => { codigo.el.replaceWith(form); esqueci.focus(); },
      aoGravar: async (quem, nova) => {
        try {
          await dados.entrar(quem, nova, manter.querySelector('input').checked);
          await depoisDeEntrar();
        } catch (ex) { telaLogin({ inicial: quem, nota: `Senha nova gravada. ${ex.message}` }); }
      } });
    form.replaceWith(moldura(codigo.el));
    codigo.focar();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const r = email.ler(); if (r.erro) return email.focar();
    if (!senha.input.value) { erro.textContent = 'Digite a senha.'; return senha.input.focus(); }
    ocupado(ok, 'Entrando');
    let esperar = null;
    try {
      const s = await dados.entrar(r.valor, senha.input.value, manter.querySelector('input').checked);
      if (s.trocar_senha) return telaTrocarSenha({ atual: senha.input.value, email: r.valor });
      await depoisDeEntrar();
    } catch (ex) {
      erro.textContent = ex.message || mensagemDe('login_invalido');
      senha.input.focus();
      if (ex.espere_segundos > 0) esperar = await import('./componentes/espera.js').then((m) => () => m.esperar(ok, espera, ex.espere_segundos), () => null);
    } finally { if (ok.isConnected) { livre(ok); esperar?.(); } }
  });

  raiz.replaceChildren(moldura(form, PERFIS_TESTE.length && botaoPerfis(form, email, senha.input, erro, ok), botaoInstalar('bt link')));
  entrarSecoes(raiz);
}

// perfis para testar (modo exemplo): a lista toma o lugar do formulário, e o perfil escolhido só preenche
function botaoPerfis(form, email, senha, erro, ok) {
  const abre = html('<button type="button" class="bt link" data-perfis>Perfis para testar</button>');
  const sec = html(`<section class="cartao form-entrar perfis-teste" aria-labelledby="pt-t"><h1 id="pt-t" tabindex="-1">Perfis para testar</h1>
      <p class="apoio">Cada botão preenche o <span class="nw">e-mail</span> e a senha. Os dados são fictícios.</p><div class="grade"></div></section>`);
  const voltar = html('<button type="button" class="bt link">Voltar para Entrar</button>');
  voltar.addEventListener('click', () => { sec.replaceWith(form); abre.focus(); });
  abre.addEventListener('click', () => { form.replaceWith(sec); sec.querySelector('h1').focus(); });
  for (const p of PERFIS_TESTE) {
    const b = html(`<button type="button" class="perfil-teste"><b>${esc(p.perfil)}</b><span>${esc(p.texto)}</span></button>`);
    b.addEventListener('click', () => {
      email.input.value = p.email;
      senha.value = SENHA_TESTE;
      erro.textContent = '';
      email.ler();
      sec.replaceWith(form);
      ok.focus();
      anunciar(`Formulário preenchido com o perfil ${p.perfil}.`);
    });
    sec.querySelector('.grade').append(b);
  }
  moldura(sec, voltar);
  return abre;
}

// troca obrigatória da senha inicial. atual: a senha que a pessoa acabou de digitar (vazio pede de novo)
function telaTrocarSenha({ atual = '', email = '' } = {}) {
  const form = formSenha({ atual, email, classe: 'cartao form-entrar', aoTrocar: async () => { anunciar('Senha trocada.'); await depoisDeEntrar(); } });
  form.prepend(html('<h1>Crie a sua senha</h1>'), html('<p class="apoio">Este é o seu primeiro acesso. Troque a senha inicial por uma senha só sua.</p>'));
  const sair = html('<button type="button" class="bt link">Sair</button>');
  sair.addEventListener('click', async () => { await dados.sair(); await limparAparelho(); telaLogin(); });
  raiz.replaceChildren(moldura(form, sair));
  form.querySelector('input').focus();
}

async function depoisDeEntrar() {
  const [conta, todos] = await Promise.all([dados.conta_minha(), dados.meus_acessos()]);
  const acessos = acessosDaConta(conta, todos);
  if (!acessos.length) {
    await dados.sair();
    await limparAparelho();
    throw new Error('Este login ainda não tem acesso a nenhuma candidatura nem organização. Peça o acesso a quem administra a sua equipe.');
  }
  if (acessos.length === 1) return ir(acessos[0]);
  telaEscolha(acessos);
}

function ir(acesso) {
  sessionStorage.setItem(CHAVE_ACESSO, acesso.acesso);
  sessionStorage.removeItem(CHAVE_ORIGEM);
  location.href = 'app.html';
}

// mais de um acesso: a escolha abre numa janela; fechada, o botão abre de novo
function telaEscolha(acessos) {
  const sec = html('<section class="escolha cartao form-entrar"><h1>Você tem mais de um acesso</h1><p class="apoio">Escolha um acesso para entrar.</p></section>');
  const escolher = html('<button type="button" class="bt cheio">Escolher o acesso</button>');
  const abrirEscolha = () => escolherAcesso({ acessos, origem: escolher, aoEscolher: ir });
  escolher.addEventListener('click', abrirEscolha);
  const sair = html('<button type="button" class="bt link">Sair e entrar com outro login</button>');
  sair.addEventListener('click', async () => { await dados.sair(); await limparAparelho(); telaLogin(); });
  sec.append(escolher);
  raiz.replaceChildren(moldura(sec, sair));
  abrirEscolha();
}

async function abrir() {
  const ligar = pedido.get('ligar');
  if (ligar) {
    sessionStorage.setItem(CHAVE_LIGAR, ligar);
    // quem já entrou segue direto
    if (dados.temSessao()) { try { return await depoisDeEntrar(); } catch { /* sessão terminou: volta ao login */ } }
  }
  if (dados.temSessao() && (pedido.has('trocar') || pedido.has('escolher'))) {
    try {
      // ?trocar=1: o app achou a senha inicial; ?escolher=1: o app pediu a troca de candidatura
      const [c, todos] = await Promise.all([dados.conta_minha(), pedido.has('trocar') ? null : dados.meus_acessos()]);
      if (pedido.has('trocar') && c.trocar_senha) return telaTrocarSenha({ email: c.email });
      return telaEscolha(acessosDaConta(c, todos || await dados.meus_acessos()));
    } catch { /* sessão terminou: volta ao login */ }
  }
  telaLogin();
}
// teclado virtual no iPhone: ele cobre a página sem avisar o CSS. A página fica só com a parte à vista, e o cartão se
// arruma nela (@container, em telas.css). No Android, interactive-widget, no <head>, já faz isso
const vista = globalThis.visualViewport;
function caberNaVista() {
  const coberto = vista.scale === 1 && innerHeight - vista.height > 80;
  document.body.style.height = coberto ? `${vista.height}px` : '';
  document.body.style.top = coberto ? `${vista.offsetTop}px` : '';
}
vista?.addEventListener('resize', caberNaVista);
vista?.addEventListener('scroll', caberNaVista);
fundoVivo();
luzDoPonteiro();
voltarFechaJanela();
ligarServico();
abrir();
