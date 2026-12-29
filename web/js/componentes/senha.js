/* web/js/componentes/senha.js
   Campo de senha com "Mostrar" e o formulário de troca de senha, com a regra à vista enquanto a pessoa digita.
   Um só formulário para a troca obrigatória da senha inicial (entrar.js) e para a troca em Minha conta (app.js).
   A senha nova com a regra serve também ao "Esqueci a senha" (senha-codigo.js).
   Também os estados de botão ocupado e livre, usados nas 2 telas. */
import dados from '../dados.js';
import { mensagemDe } from '../erros.js';
import { esc, html } from '../util.js';
import { REGRA_SENHA, conferirSenha } from '../regras.js';
import { PeJanela } from './pe-janela.js';

// campo de senha com "Mostrar"; o retorno só ocupa espaço quando tem texto
export function campoSenha({ id, rotulo, autocomplete, dica = '' }) {
  const el = html(`<div class="campo"><label for="${id}">${esc(rotulo)}</label>${dica ? `<p class="dica" id="${id}-d">${esc(dica)}</p>` : ''}<div class="senha-linha"><input id="${id}" type="password" autocomplete="${autocomplete}" maxlength="72" aria-describedby="${dica ? `${id}-d ` : ''}${id}-r"><button type="button" class="bt sec" aria-controls="${id}">Mostrar</button></div><p class="retorno" id="${id}-r" aria-live="polite"></p></div>`);
  const input = el.querySelector('input');
  el.querySelector('button').addEventListener('click', (e) => {
    const ver = input.type === 'password';
    input.type = ver ? 'text' : 'password';
    e.currentTarget.textContent = ver ? 'Esconder' : 'Mostrar';
  });
  return { el, input, retorno: el.querySelector('.retorno') };
}

// senha nova com a regra à vista, conferida enquanto a pessoa digita
export function campoSenhaNova(email = '') {
  const nova = campoSenha({ id: 'senha-nova', rotulo: 'Senha nova', autocomplete: 'new-password', dica: REGRA_SENHA });
  nova.input.addEventListener('input', () => {
    const c = conferirSenha(nova.input.value, email);
    nova.retorno.className = 'retorno' + (c && nova.input.value ? ' erro' : '');
    nova.retorno.textContent = !nova.input.value ? '' : c ? mensagemDe(c) : 'A senha nova segue a regra.';
  });
  return nova;
}

export function ocupado(bt, texto) {
  bt.disabled = true;
  bt.dataset.texto = bt.textContent;
  bt.innerHTML = `<span class="carrega" aria-hidden="true"></span>${esc(texto)}`;
}
export function livre(bt) { bt.disabled = false; bt.textContent = bt.dataset.texto; }

// Formulário de troca de senha. atual: a senha que a pessoa acabou de digitar (vazio pede a senha atual).
// aoTrocar roda depois que o banco grava; erro dele aparece no formulário.
export function formSenha({ atual = '', email = '', classe = '', aoTrocar }) {
  const form = html(`<form class="${esc(classe)}" novalidate></form>`);
  const campoAtual = atual ? null : campoSenha({ id: 'senha-atual', rotulo: 'Senha atual', autocomplete: 'current-password' });
  const nova = campoSenhaNova(email);
  const repetir = campoSenha({ id: 'senha-repetir', rotulo: 'Repita a senha nova', autocomplete: 'new-password' });
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Trocar a senha</button>');
  if (campoAtual) form.append(campoAtual.el);
  form.append(nova.el, repetir.el, PeJanela(erro, ok));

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
      await aoTrocar();
    } catch (ex) {
      erro.textContent = ex.message;
      (ex.codigo === 'senha_atual_errada' && campoAtual ? campoAtual.input : nova.input).focus();
    } finally { if (ok.isConnected) livre(ok); }
  });
  return form;
}
