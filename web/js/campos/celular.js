/* web/js/campos/celular.js
   CampoCelular: país (nome e DDI, como "Brasil +55"; Brasil já escolhido) e número.
   Brasil: máscara (19) 9 9999-9999, DDD conferido na lista de 67, exige o 9. Mostra o erro na hora.
   Grava em E.164: +5519991234567. */
import { montarCampo, aoSair } from './campo.js';
import { normCelular, mascaraCelular, digitos } from '../regras.js';
import { esc } from '../util.js';

export function CampoCelular({ listas, rotulo = 'Celular com WhatsApp' }) {
  const c = montarCampo({ rotulo });
  const linha = document.createElement('div');
  linha.className = 'linha-campos celular';
  const paises = listas.paises; // já vêm na ordem do banco, Brasil primeiro
  linha.innerHTML = `<select class="estreito" aria-label="País do celular">${paises.map((p) => `<option value="${esc(p.iso2)}" ${p.iso2 === 'BR' ? 'selected' : ''}>${esc(p.nome)} +${esc(p.ddi)}</option>`).join('')}</select><input class="cresce" type="tel" inputmode="tel" autocomplete="tel-national">`;
  const pais = linha.querySelector('select'), input = linha.querySelector('input');
  c.ligar(input);
  c.el.querySelector('label').after(linha);
  const ajustar = () => { input.placeholder = pais.value === 'BR' ? '(19) 9 9999-9999' : 'Só números'; };
  ajustar();

  // erro na hora: DDD que não existe, falta do 9. O resto só quando o número fica completo ou no envio.
  const avisarNaHora = () => {
    const d = digitos(input.value);
    if (!d) return c.mostrar(null, input);
    const r = normCelular(pais.value, input.value, listas);
    const completo = pais.value === 'BR' ? d.length >= 11 : false;
    if (r.erro && (completo || /DDD|começa com 9/.test(r.erro))) c.mostrar(r, input);
    else if (!r.erro) c.mostrar(r, input);
    else c.mostrar(null, input);
  };
  input.addEventListener('input', () => {
    const fim = input.selectionEnd === input.value.length;
    input.value = mascaraCelular(pais.value, input.value);
    if (fim) input.selectionStart = input.selectionEnd = input.value.length;
    avisarNaHora();
  });
  aoSair(input, () => { if (digitos(input.value)) ler(); });
  pais.addEventListener('change', () => { ajustar(); input.value = mascaraCelular(pais.value, input.value); avisarNaHora(); });

  const ler = (mostrar = true) => {
    const r = normCelular(pais.value, input.value, listas);
    if (mostrar) c.mostrar(r, input);
    return { ...r, pais: pais.value };
  };
  return { el: c.el, input, pais, ler, focar: () => input.focus() };
}
