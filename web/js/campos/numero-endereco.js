/* web/js/campos/numero-endereco.js
   CampoNumeroEndereco: só dígitos, ou a caixa "Sem número". */
import { montarCampo } from './campo.js';
import { normNumeroEndereco, digitos } from '../regras.js';

export function CampoNumeroEndereco({ opcional = true } = {}) {
  const c = montarCampo({ rotulo: 'Número', opcional });
  const input = document.createElement('input');
  input.inputMode = 'numeric';
  input.maxLength = 6;
  input.autocomplete = 'off';
  c.ligar(input);
  const caixa = document.createElement('label');
  caixa.className = 'caixa';
  caixa.innerHTML = '<input type="checkbox"><span>Sem número</span>';
  const sem = caixa.querySelector('input');
  c.el.querySelector('label').after(input, caixa);
  input.addEventListener('input', () => { input.value = digitos(input.value).slice(0, 6); if (c.retorno.textContent) ler(); });
  sem.addEventListener('change', () => { input.disabled = sem.checked; if (sem.checked) input.value = ''; ler(); });
  const ler = (mostrar = true) => {
    if (opcional && !sem.checked && !input.value.trim()) { if (mostrar) c.mostrar(null, input); return { valor: null, sem_numero: false }; }
    const r = normNumeroEndereco(input.value, sem.checked);
    if (mostrar) c.mostrar(r.erro ? r : null, input);
    return r;
  };
  return { el: c.el, input, ler, focar: () => input.focus() };
}
