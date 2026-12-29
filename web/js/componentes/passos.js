/* web/js/componentes/passos.js
   Formulário longo em passos: 1 passo por vez, inteiro na tela, com "Passo 1 de 3" e o nome do passo.
   passos: [{ nome, els: [elementos], conferir() }]. conferir devolve null ou [texto do erro, elemento que recebe o foco].
   Continuar confere o passo. O envio confere todos e volta ao passo que tem o erro.
   livre: para mudar o que já existe; o botão de gravar aparece em todos os passos, e os nomes dos passos são botões.
   O erro e os botões ficam no pé da janela. O passo que começa por algo pronto (o link) abre com o foco no nome do passo:
   o foco num campo de baixo rolaria a janela e esconderia o que está pronto.
   Chame antes de ligar o "submit" da tela: aqui o envio só segue quando tudo confere. */
import { esc, html } from '../util.js';
import { PeJanela } from './pe-janela.js';

export function Passos(form, { passos, erro, enviar, livre = false }) {
  let atual = 0;
  const topo = html('<div class="passos-topo" aria-live="polite"></div>');
  const caixas = passos.map((p) => { const c = html('<div class="passo-caixa"></div>'); c.append(...p.els.filter(Boolean)); return c; });
  const voltar = html('<button type="button" class="bt sec" data-voltar-passo>Passo anterior</button>');
  const seguir = html(`<button type="button" class="bt${livre ? ' sec' : ''}" data-continuar>Continuar</button>`);
  const fim = html('<div class="passos-fim"></div>');
  enviar.classList.remove('cheio');
  fim.append(voltar, seguir, enviar);
  form.classList.add('em-passos');
  form.append(topo, ...caixas, PeJanela(erro, fim));

  function mostrar(i, focar = true) {
    atual = i;
    erro.textContent = '';
    caixas.forEach((c, k) => { c.hidden = k !== i; });
    topo.innerHTML = `<p class="t-rotulo">Passo ${i + 1} de ${passos.length}</p>${livre ? `<div class="visoes" role="group" aria-label="Passos">${passos.map((p, k) => `<button type="button" class="visao" data-passo="${k}" aria-pressed="${k === i}">${esc(p.nome)}</button>`).join('')}</div>` : `<h3 tabindex="-1">${esc(passos[i].nome)}</h3>`}`;
    voltar.hidden = i === 0;
    seguir.hidden = i === passos.length - 1;
    enviar.hidden = !livre && i < passos.length - 1;
    form.closest('.janela-corpo')?.scrollTo(0, 0);
    if (!focar) return;
    const campo = [...caixas[i].querySelectorAll('input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea')].find((x) => !x.closest('[hidden]')); // campo recolhido não recebe foco
    (caixas[i].firstElementChild.contains(campo) ? campo : topo.querySelector('h3') || campo)?.focus();
  }
  // o primeiro erro entre os passos pedidos: abre o passo e leva o foco
  function falhou(quais) {
    for (const i of quais) {
      const r = passos[i].conferir?.();
      if (!r) continue;
      if (i !== atual) mostrar(i, false);
      erro.textContent = r[0];
      r[1]?.focus();
      return true;
    }
    return false;
  }
  const avancar = () => { if (!falhou([atual])) mostrar(atual + 1); };
  seguir.addEventListener('click', avancar);
  voltar.addEventListener('click', () => mostrar(atual - 1));
  topo.addEventListener('click', (e) => { const b = e.target.closest('[data-passo]'); if (b) { mostrar(+b.dataset.passo, false); topo.querySelector(`[data-passo="${atual}"]`).focus(); } });
  form.addEventListener('submit', (e) => {
    // Enter no meio do caminho continua, em vez de enviar
    const cedo = !livre && atual < passos.length - 1;
    if (cedo) avancar();
    if (cedo || falhou(passos.keys())) { e.preventDefault(); e.stopImmediatePropagation(); }
  });
  mostrar(0, false);
  return { mostrar, focar: () => mostrar(atual) };
}
