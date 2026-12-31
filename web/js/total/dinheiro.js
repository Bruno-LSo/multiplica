/* web/js/total/dinheiro.js
   CampoDinheiro: valor em reais com máscara. A pessoa digita só números; o campo mostra 1.250,50 depois de "R$".
   Grava o número (1250.5). zero: aceita 0 (apoio político sem valor). */
import { campoTexto } from '../campos/campo.js';
import { mascaraReais, normReais } from '../formato.js';

export function CampoDinheiro({ rotulo, opcional = false, zero = false, dica = '' }) {
  const c = campoTexto({ rotulo, opcional, dica, regra: (v) => normReais(v, { zero }), mascara: mascaraReais, inputmode: 'numeric', placeholder: '0,00', maxlength: 16 });
  const linha = document.createElement('div');
  linha.className = 'linha-campos com-prefixo';
  c.input.replaceWith(linha);
  linha.innerHTML = '<span class="prefixo" aria-hidden="true">R$</span>';
  linha.append(c.input);
  c.input.classList.add('cresce');
  // valor que já existe (corrigir um gasto)
  c.preencher = (n) => { c.input.value = n ? mascaraReais(Math.round(n * 100).toString()) : ''; };
  return c;
}
