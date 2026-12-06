/* web/js/entrar.js
   Entrada: login real pela camada de dados (e-mail e senha), "Esqueci a senha",
   mensagem própria para senha errada e para login sem acesso.
   "Perfis para testar" só preenche o formulário. Com mais de um acesso, a pessoa escolhe em cartões. */
import dados from './dados.js';
import { PERFIS_TESTE, SENHA_TESTE } from './config.js';
import { $, esc, html, anunciar } from './util.js';
import { marcaHtml, botaoTema } from './componentes/tema.js';
import { abrirJanela } from './componentes/janela.js';
import { campoTexto } from './campos/campo.js';
import { normEmail } from './regras.js';

export const CHAVE_ACESSO = 'multiplica.acesso';
const raiz = $('#entrar');

function telaLogin() {
  const topo = html(`<header class="entrar-topo">${marcaHtml()}</header>`);
  topo.append(botaoTema());
  const form = html(`<form class="cartao form-entrar" novalidate>
      <h1>Entrar</h1><p class="apoio">Use o <span class="nw">e-mail</span> e a senha que a sua campanha cadastrou.</p></form>`);
  const email = campoTexto({ rotulo: 'E-mail', regra: normEmail, tipo: 'email', inputmode: 'email', autocomplete: 'username', mostrarGravado: false });
  const senha = html(`<div class="campo"><label for="senha">Senha</label><div class="senha-linha"><input id="senha" type="password" autocomplete="current-password" aria-describedby="senha-r"><button type="button" class="bt sec" aria-controls="senha">Mostrar</button></div><p class="retorno" id="senha-r" aria-live="polite"></p></div>`);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio" id="entrar-ok">Entrar</button>');
  const esqueci = html('<button type="button" class="bt link">Esqueci a senha</button>');
  form.append(email.el, senha, erro, ok, esqueci);
  const campoSenha = senha.querySelector('input');
  senha.querySelector('button').addEventListener('click', (e) => {
    const ver = campoSenha.type === 'password';
    campoSenha.type = ver ? 'text' : 'password';
    e.currentTarget.textContent = ver ? 'Esconder' : 'Mostrar';
  });

  esqueci.addEventListener('click', () => {
    const c = campoTexto({ rotulo: 'E-mail', regra: normEmail, tipo: 'email', inputmode: 'email', autocomplete: 'username', mostrarGravado: false });
    c.input.value = email.input.value;
    const corpo = html('<form class="secao" novalidate><p class="apoio">Enviamos um link para criar uma senha nova.</p></form>');
    const enviar = html('<button type="submit" class="bt cheio">Enviar o link</button>');
    corpo.append(c.el, enviar);
    abrirJanela({ titulo: 'Esqueci a senha', estreita: true, conteudo: corpo });
    corpo.addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = c.ler(); if (r.erro) return c.focar();
      enviar.disabled = true;
      try {
        await dados.esqueci_senha(r.valor);
        corpo.replaceChildren(html(`<p role="status">Se o e-mail ${esc(r.valor)} tiver cadastro, o link chega em alguns minutos. Confira também a caixa de spam.</p>`));
      } catch (ex) { enviar.disabled = false; c.el.querySelector('.retorno').textContent = ex.message; }
    });
    c.focar();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const r = email.ler(); if (r.erro) return email.focar();
    if (!campoSenha.value) { erro.textContent = 'Digite a senha.'; return campoSenha.focus(); }
    ok.disabled = true;
    ok.innerHTML = '<span class="carrega" aria-hidden="true"></span>Entrando';
    try {
      await dados.entrar(r.valor, campoSenha.value);
      await depoisDeEntrar();
    } catch (ex) {
      erro.textContent = ex.codigo === 'senha_errada' ? 'E-mail ou senha não conferem. Confira e tente de novo.' : ex.message;
      campoSenha.focus();
    } finally { ok.disabled = false; ok.textContent = 'Entrar'; }
  });

  // perfis para testar: só preenchem o formulário
  const perfis = html(`<section class="cartao perfis-teste" aria-labelledby="pt-t"><h2 id="pt-t" class="t-subtitulo">Perfis para testar</h2>
      <p class="apoio">Cada botão preenche o <span class="nw">e-mail</span>${SENHA_TESTE ? ' e a senha' : ''}. Os dados são fictícios.</p><div class="grade"></div></section>`);
  for (const p of PERFIS_TESTE) {
    const b = html(`<button type="button" class="perfil-teste"><b>${esc(p.perfil)}</b><span>${esc(p.texto)}</span></button>`);
    b.addEventListener('click', () => {
      email.input.value = p.email;
      campoSenha.value = SENHA_TESTE;
      erro.textContent = '';
      email.ler();
      (SENHA_TESTE ? ok : campoSenha).focus();
      anunciar(`Formulário preenchido com o perfil ${p.perfil}.`);
    });
    perfis.querySelector('.grade').append(b);
  }
  const grade = html('<div class="entrar-grade"></div>');
  grade.append(form, perfis);
  raiz.replaceChildren(topo, grade);
  return { erro };
}

async function depoisDeEntrar() {
  const acessos = await dados.meus_acessos();
  if (!acessos.length) {
    await dados.sair();
    throw Object.assign(new Error('Este login não tem acesso a nenhuma candidatura nem organização. Peça o acesso a quem coordena a sua campanha.'), { codigo: 'sem_acesso' });
  }
  if (acessos.length === 1) return ir(acessos[0]);
  telaEscolha(acessos);
}

function ir(acesso) {
  sessionStorage.setItem(CHAVE_ACESSO, acesso.membro_id);
  location.href = 'app.html';
}

function telaEscolha(acessos) {
  const topo = html(`<header class="entrar-topo">${marcaHtml()}</header>`);
  topo.append(botaoTema());
  const sec = html('<section class="escolha"><h1 class="t-titulo">Onde você quer entrar</h1><p class="apoio">O seu login tem mais de um acesso. Escolha um. Você pode trocar depois, no menu.</p><div class="grade"></div></section>');
  for (const a of acessos) {
    const b = html(`<button type="button" class="cartao-acesso"><span class="rotulo">${esc(a.perfil)}</span><b>${esc(a.nome)}</b><span>${esc(a.detalhe)}</span></button>`);
    b.addEventListener('click', () => ir(a));
    sec.querySelector('.grade').append(b);
  }
  const sair = html('<button type="button" class="bt link">Sair e entrar com outro login</button>');
  sair.addEventListener('click', async () => { await dados.sair(); telaLogin(); });
  sec.append(sair);
  raiz.replaceChildren(topo, sec);
  sec.querySelector('h1').setAttribute('tabindex', '-1');
  sec.querySelector('h1').focus();
}

async function abrir() {
  // ?escolher=1: o app pediu a troca de candidatura
  if (new URLSearchParams(location.search).has('escolher') && await dados.sessao()) {
    try { return telaEscolha(await dados.meus_acessos()); } catch { /* volta ao login */ }
  }
  telaLogin();
}
abrir();
