/* web/js/entrar.js
   Entrada com o login próprio (PROJETO.md, 8.4, item 1): e-mail e senha, "Manter neste aparelho",
   troca obrigatória da senha inicial com a regra à vista, "Esqueci a senha" e a mensagem de sessão terminada.
   Com mais de um acesso, a pessoa escolhe em cartões. "Perfis para testar" só existe no modo exemplo. */
import dados from './dados.js';
import { PERFIS_TESTE, SENHA_TESTE } from './config.js';
import { mensagemDe } from './erros.js';
import { $, esc, html, anunciar } from './util.js';
import { marcaHtml, botaoTema } from './componentes/tema.js';
import { campoTexto } from './campos/campo.js';
import { normEmail } from './regras.js';

export const CHAVE_ACESSO = 'multiplica.acesso';
const raiz = $('#entrar');
const pedido = new URLSearchParams(location.search);

// regra da senha nova, igual à do banco: 10 a 72 caracteres, com letra e número
export const REGRA_SENHA = 'De 10 a 72 caracteres, com letra e número.';
export function conferirSenha(s, email = '') {
  if (s.length < 10) return 'senha_curta';
  if (s.length > 72) return 'senha_longa';
  if (!/\p{L}/u.test(s)) return 'senha_sem_letra';
  if (!/\d/.test(s)) return 'senha_sem_numero';
  if (email && s.toLowerCase() === email.toLowerCase()) return 'senha_igual_email';
  return '';
}

function topo() {
  const t = html(`<header class="entrar-topo">${marcaHtml()}</header>`);
  t.append(botaoTema());
  return t;
}

// campo de senha com "Mostrar"; o retorno só ocupa espaço quando tem texto
function campoSenha({ id, rotulo, autocomplete, dica = '' }) {
  const el = html(`<div class="campo"><label for="${id}">${esc(rotulo)}</label>${dica ? `<p class="dica" id="${id}-d">${esc(dica)}</p>` : ''}<div class="senha-linha"><input id="${id}" type="password" autocomplete="${autocomplete}" maxlength="72" aria-describedby="${dica ? `${id}-d ` : ''}${id}-r"><button type="button" class="bt sec" aria-controls="${id}">Mostrar</button></div><p class="retorno" id="${id}-r" aria-live="polite"></p></div>`);
  const input = el.querySelector('input');
  el.querySelector('button').addEventListener('click', (e) => {
    const ver = input.type === 'password';
    input.type = ver ? 'text' : 'password';
    e.currentTarget.textContent = ver ? 'Esconder' : 'Mostrar';
  });
  return { el, input, retorno: el.querySelector('.retorno') };
}

function ocupado(bt, texto) {
  bt.disabled = true;
  bt.dataset.texto = bt.textContent;
  bt.innerHTML = `<span class="carrega" aria-hidden="true"></span>${esc(texto)}`;
}
function livre(bt) { bt.disabled = false; bt.textContent = bt.dataset.texto; }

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
  form.append(email.el, senha.el, manter, erro, ok, esqueci, esqueciTexto);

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
    try {
      const s = await dados.entrar(r.valor, senha.input.value, manter.querySelector('input').checked);
      if (s.trocar_senha) return telaTrocarSenha({ atual: senha.input.value, email: r.valor });
      await depoisDeEntrar();
    } catch (ex) {
      erro.textContent = ex.message || mensagemDe('login_invalido');
      senha.input.focus();
    } finally { if (ok.isConnected) livre(ok); }
  });

  const grade = html('<div class="entrar-grade"></div>');
  grade.append(form);
  if (PERFIS_TESTE.length) grade.append(perfisTeste(email, senha.input, erro, ok));
  raiz.replaceChildren(topo(), grade);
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
  const form = html(`<form class="cartao form-entrar" novalidate><h1>Crie a sua senha</h1>
      <p class="apoio">Este é o seu primeiro acesso. Troque a senha inicial por uma senha só sua.</p></form>`);
  const campoAtual = atual ? null : campoSenha({ id: 'senha-atual', rotulo: 'Senha atual', autocomplete: 'current-password' });
  const nova = campoSenha({ id: 'senha-nova', rotulo: 'Senha nova', autocomplete: 'new-password', dica: REGRA_SENHA });
  const repetir = campoSenha({ id: 'senha-repetir', rotulo: 'Repita a senha nova', autocomplete: 'new-password' });
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Trocar a senha</button>');
  const sair = html('<button type="button" class="bt link">Sair</button>');
  if (campoAtual) form.append(campoAtual.el);
  form.append(nova.el, repetir.el, erro, ok, sair);

  // a regra responde enquanto a pessoa digita
  nova.input.addEventListener('input', () => {
    const c = conferirSenha(nova.input.value, email);
    nova.retorno.className = 'retorno' + (c && nova.input.value ? ' erro' : '');
    nova.retorno.textContent = !nova.input.value ? '' : c ? mensagemDe(c) : 'A senha nova segue a regra.';
  });
  sair.addEventListener('click', async () => { await dados.sair(); telaLogin(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const senhaAtual = atual || campoAtual.input.value;
    if (!senhaAtual) { erro.textContent = 'Digite a senha atual.'; return campoAtual.input.focus(); }
    const c = conferirSenha(nova.input.value, email);
    if (c) { erro.textContent = mensagemDe(c); return nova.input.focus(); }
    if (nova.input.value !== repetir.input.value) { erro.textContent = 'As 2 senhas novas não são iguais. Digite de novo.'; return repetir.input.focus(); }
    ocupado(ok, 'Trocando');
    try {
      await dados.senha_trocar(senhaAtual, nova.input.value);
      anunciar('Senha trocada.');
      await depoisDeEntrar();
    } catch (ex) {
      erro.textContent = ex.message;
      (ex.codigo === 'senha_atual_errada' && campoAtual ? campoAtual.input : nova.input).focus();
    } finally { if (ok.isConnected) livre(ok); }
  });
  raiz.replaceChildren(topo(), form);
  form.querySelector('input').focus();
}

async function depoisDeEntrar() {
  const acessos = await dados.meus_acessos();
  if (!acessos.length) {
    await dados.sair();
    throw new Error('Este login ainda não tem acesso a nenhuma candidatura nem organização. Peça o acesso a quem administra a sua equipe.');
  }
  if (acessos.length === 1) return ir(acessos[0]);
  telaEscolha(acessos);
}

function ir(acesso) {
  sessionStorage.setItem(CHAVE_ACESSO, acesso.acesso);
  location.href = 'app.html';
}

function telaEscolha(acessos) {
  const sec = html('<section class="escolha"><h1 class="t-titulo">Onde você quer entrar</h1><p class="apoio">O seu login tem mais de um acesso. Escolha um. Você pode trocar depois, no menu.</p><div class="grade"></div></section>');
  for (const a of acessos) {
    const detalhe = a.tipo === 'organizacao' ? 'Organização' : a.cargo || 'Candidatura';
    const b = html(`<button type="button" class="cartao-acesso"><span class="rotulo">${esc(a.perfil)}</span><b>${esc(a.nome)}</b><span>${esc(detalhe)}</span></button>`);
    b.addEventListener('click', () => ir(a));
    sec.querySelector('.grade').append(b);
  }
  const sair = html('<button type="button" class="bt link">Sair e entrar com outro login</button>');
  sair.addEventListener('click', async () => { await dados.sair(); telaLogin(); });
  sec.append(sair);
  raiz.replaceChildren(topo(), sec);
  sec.querySelector('h1').setAttribute('tabindex', '-1');
  sec.querySelector('h1').focus();
}

async function abrir() {
  if (dados.temSessao() && (pedido.has('trocar') || pedido.has('escolher'))) {
    try {
      // ?trocar=1: o app achou a senha inicial; ?escolher=1: o app pediu a troca de candidatura
      if (pedido.has('trocar')) { const c = await dados.conta_minha(); if (c.trocar_senha) return telaTrocarSenha({ email: c.email }); }
      return telaEscolha(await dados.meus_acessos());
    } catch { /* sessão terminou: volta ao login */ }
  }
  telaLogin();
}
abrir();
