/* web/js/entrar.js
   Entrada com o login próprio (PROJETO.md, 8.4, item 1): e-mail e senha, "Manter neste aparelho",
   troca obrigatória da senha inicial com a regra à vista, "Esqueci a senha" e a mensagem de sessão terminada.
   Com mais de um acesso, a pessoa escolhe numa janela no centro; quem administra a plataforma vê a Plataforma.
   Depois de vários erros, o banco pede espera (espere_segundos): a tela conta e libera o botão no fim.
   ?ligar=<slug>: veio do convite de candidatura; o endereço vai junto até a tela Frente.
   "Perfis para testar" só existe no modo exemplo. */
import dados from './dados.js';
import { CHAVE_ACESSO, CHAVE_LIGAR, CHAVE_ORIGEM, PERFIS_TESTE, SENHA_TESTE } from './config.js';
import { mensagemDe } from './erros.js';
import { plural } from './formato.js';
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

function topo() {
  const t = html(`<header class="entrar-topo">${marcaHtml()}</header>`);
  t.append(botaoTema());
  return t;
}

// a contagem à vista; o leitor de tela ouve só o começo e o fim (o texto da contagem fica fora da fala)
function esperar(ok, nota, segundos) {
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

function telaLogin() {
  const form = html(`<form class="cartao form-entrar" novalidate>
      <h1>Entrar</h1><p class="apoio">Use o <span class="nw">e-mail</span> e a senha do seu login na Multiplica.</p></form>`);
  if (pedido.get('sessao') === 'terminou') form.append(html('<p class="nota" role="status">A sua sessão terminou. Entre de novo.</p>'));
  const email = campoTexto({ rotulo: 'E-mail', regra: normEmail, tipo: 'email', inputmode: 'email', autocomplete: 'username', mostrarGravado: false });
  const senha = campoSenha({ id: 'senha', rotulo: 'Senha', autocomplete: 'current-password' });
  const manter = html('<label class="caixa"><input type="checkbox" id="manter"><span>Manter neste aparelho</span></label>');
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio" id="entrar-ok">Entrar</button>');
  const esqueci = html('<button type="button" class="bt link" aria-expanded="false" aria-controls="esqueci-t">Esqueci a senha</button>');
  const esqueciTexto = html('<p class="nota" id="esqueci-t" hidden>Peça uma senha nova a quem administra a sua equipe.</p>');
  const espera = html('<p class="nota" role="status" data-espera hidden></p>');
  form.append(email.el, senha.el, manter, erro, espera, ok, esqueci, esqueciTexto, botaoInstalar());

  esqueci.addEventListener('click', () => {
    const abrir = esqueciTexto.hidden;
    esqueciTexto.hidden = !abrir;
    esqueci.setAttribute('aria-expanded', String(abrir));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const r = email.ler(); if (r.erro) return email.focar();
    if (!senha.input.value) { erro.textContent = 'Digite a senha.'; return senha.input.focus(); }
    ocupado(ok, 'Entrando');
    let segundos = 0;
    try {
      const s = await dados.entrar(r.valor, senha.input.value, manter.querySelector('input').checked);
      if (s.trocar_senha) return telaTrocarSenha({ atual: senha.input.value, email: r.valor });
      await depoisDeEntrar();
    } catch (ex) {
      erro.textContent = ex.message || mensagemDe('login_invalido');
      senha.input.focus();
      if (ex.espere_segundos > 0) segundos = ex.espere_segundos;
    } finally { if (ok.isConnected) { livre(ok); if (segundos) esperar(ok, espera, segundos); } }
  });

  const grade = html('<div class="entrar-grade"></div>');
  grade.append(form);
  if (PERFIS_TESTE.length) grade.append(perfisTeste(email, senha.input, erro, ok));
  raiz.replaceChildren(topo(), grade);
  entrarSecoes(grade);
}

// perfis para testar (modo exemplo): só preenchem o formulário
function perfisTeste(email, senha, erro, ok) {
  const sec = html(`<section class="cartao perfis-teste" aria-labelledby="pt-t"><h2 id="pt-t" class="t-subtitulo">Perfis para testar</h2>
      <p class="apoio">Cada botão preenche o <span class="nw">e-mail</span> e a senha. Os dados são fictícios.</p><div class="grade"></div></section>`);
  for (const p of PERFIS_TESTE) {
    const b = html(`<button type="button" class="perfil-teste"><b>${esc(p.perfil)}</b><span>${esc(p.texto)}</span></button>`);
    b.addEventListener('click', () => {
      email.input.value = p.email;
      senha.value = SENHA_TESTE;
      erro.textContent = '';
      email.ler();
      ok.focus();
      anunciar(`Formulário preenchido com o perfil ${p.perfil}.`);
    });
    sec.querySelector('.grade').append(b);
  }
  return sec;
}

// troca obrigatória da senha inicial. atual: a senha que a pessoa acabou de digitar (vazio pede de novo)
function telaTrocarSenha({ atual = '', email = '' } = {}) {
  const form = formSenha({ atual, email, classe: 'cartao form-entrar', aoTrocar: async () => { anunciar('Senha trocada.'); await depoisDeEntrar(); } });
  form.prepend(html('<h1>Crie a sua senha</h1>'), html('<p class="apoio">Este é o seu primeiro acesso. Troque a senha inicial por uma senha só sua.</p>'));
  const sair = html('<button type="button" class="bt link">Sair</button>');
  sair.addEventListener('click', async () => { await dados.sair(); await limparAparelho(); telaLogin(); });
  form.append(sair);
  raiz.replaceChildren(topo(), form);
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
  const sec = html('<section class="escolha cartao"><h1 class="t-titulo">Você tem mais de um acesso</h1><p class="apoio">Escolha um acesso para entrar.</p></section>');
  const escolher = html('<button type="button" class="bt cheio">Escolher o acesso</button>');
  const abrirEscolha = () => escolherAcesso({ acessos, origem: escolher, aoEscolher: ir });
  escolher.addEventListener('click', abrirEscolha);
  const sair = html('<button type="button" class="bt link">Sair e entrar com outro login</button>');
  sair.addEventListener('click', async () => { await dados.sair(); await limparAparelho(); telaLogin(); });
  sec.append(escolher, sair);
  raiz.replaceChildren(topo(), sec);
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
fundoVivo();
luzDoPonteiro();
voltarFechaJanela();
ligarServico();
abrir();
