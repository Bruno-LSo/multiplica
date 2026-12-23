/* web/js/campos/campo.js
   Base dos campos de cadastro: rótulo em cima, campo, e a linha de retorno embaixo.
   A linha mostra como o dado fica gravado ou o erro com o que fazer. Ela tem espaço reservado.
   Todo campo devolve ler(mostrar): { valor, rotulo } pronto para o banco, ou { erro }. */
import { esc, novoId } from '../util.js';

// Ao sair do campo, a linha de retorno pode aparecer e empurrar o que está embaixo. Se a saída veio de um toque, a tela
// espera o toque terminar: sem isso, o botão ou a caixa sai do lugar no meio do toque, e o toque se perde.
let apertado = false;
document.addEventListener('mousedown', () => { apertado = true; }, true);
document.addEventListener('mouseup', () => { apertado = false; }, true);
export function aoSair(input, fazer) {
  input.addEventListener('blur', () => {
    if (apertado) document.addEventListener('mouseup', () => setTimeout(fazer), { once: true, capture: true }); else fazer();
  });
}

export function montarCampo({ rotulo, opcional = false, dica = '', id = novoId('campo') }) {
  const el = document.createElement('div');
  el.className = 'campo';
  el.innerHTML = `<label for="${id}">${esc(rotulo)}${opcional ? ' <span class="opc">(opcional)</span>' : ''}</label>${dica ? `<p class="dica" id="${id}-d">${esc(dica)}</p>` : ''}<p class="retorno" id="${id}-r" aria-live="polite"></p>`;
  const retorno = el.querySelector('.retorno');
  const ligar = (controle) => {
    controle.id = id;
    controle.setAttribute('aria-describedby', [dica ? `${id}-d` : '', `${id}-r`].filter(Boolean).join(' '));
  };
  // mostra o resultado na linha de retorno e marca o campo
  const mostrar = (r, controle, prefixo = 'Fica gravado assim:') => {
    if (!r) { retorno.textContent = ''; retorno.className = 'retorno'; controle?.removeAttribute('aria-invalid'); return; }
    if (r.erro) { retorno.textContent = r.erro; retorno.className = 'retorno erro'; controle?.setAttribute('aria-invalid', 'true'); return; }
    retorno.innerHTML = r.rotulo ? `${esc(prefixo)} <b>${esc(r.rotulo)}</b>` : '';
    retorno.className = 'retorno';
    controle?.removeAttribute('aria-invalid');
  };
  return { el, id, retorno, ligar, mostrar };
}

// Campo de texto com regra de formato e máscara opcional.
export function campoTexto({ rotulo, regra, mascara = null, opcional = false, dica = '', tipo = 'text', inputmode = '', autocomplete = 'off', maxlength = 0, placeholder = '', mostrarGravado = true }) {
  const c = montarCampo({ rotulo, opcional, dica });
  const input = document.createElement('input');
  input.type = tipo;
  if (inputmode) input.inputMode = inputmode;
  input.autocomplete = autocomplete;
  if (maxlength) input.maxLength = maxlength;
  if (placeholder) input.placeholder = placeholder;
  c.ligar(input);
  c.el.querySelector('label').after(input);
  const vazio = () => !input.value.trim();
  const ler = (mostrar = true) => {
    if (opcional && vazio()) { if (mostrar) c.mostrar(null, input); return { valor: null }; }
    const r = regra(input.value);
    if (mostrar) c.mostrar(r.erro || mostrarGravado ? r : null, input);
    return r;
  };
  input.addEventListener('input', () => {
    if (mascara) { const fim = input.selectionEnd === input.value.length; input.value = mascara(input.value); if (fim) input.selectionStart = input.selectionEnd = input.value.length; }
    if (c.retorno.textContent) ler();
  });
  aoSair(input, () => { if (!vazio()) ler(); });
  return { el: c.el, input, ler, focar: () => input.focus() };
}
