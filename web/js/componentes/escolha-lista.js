/* web/js/componentes/escolha-lista.js
   Escolha de 1 item numa lista com busca, em janela no centro (padrão combobox da ARIA). Serve a Cidade e a Região.
   pedir(): promessa com os itens [[valor, texto]]. Setas andam, Enter escolhe, Esc fecha.
   Devolve o valor escolhido, ou null para quem fechou. */
import { esc, html } from '../util.js';
import { abrirJanela } from './janela.js';
import { Estado } from './estado.js';
import { casa } from '../rotas-app.js';

export function escolherNaLista({ titulo, rotulo, pedir, atual = null, vazio, origem = null }) {
  return new Promise((resolver) => {
    const corpo = html(`<div class="busca"><div class="campo"><label for="escolha-campo">${esc(rotulo)}</label>
      <input id="escolha-campo" type="text" enterkeyhint="go" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="escolha-itens"></div>
      <p class="retorno" role="status"></p><div class="escolha-itens" id="escolha-itens" role="listbox" aria-label="${esc(titulo)}"></div></div>`);
    const campo = corpo.querySelector('input'), lista = corpo.querySelector('.escolha-itens'), retorno = corpo.querySelector('.retorno');
    let itens = null, visiveis = [], ativo = 0, escolhido = null;
    const j = abrirJanela({ titulo, estreita: true, conteudo: corpo, origem, aoFechar: () => resolver(escolhido) });

    const marcar = () => lista.querySelectorAll('[role="option"]').forEach((el, i) => {
      el.setAttribute('aria-selected', String(i === ativo));
      if (i === ativo) { campo.setAttribute('aria-activedescendant', el.id); el.scrollIntoView({ block: 'nearest' }); }
    });
    function desenhar() {
      if (!itens) return;
      visiveis = itens.filter(([, texto]) => casa(texto, campo.value));
      ativo = Math.max(0, campo.value ? 0 : visiveis.findIndex(([v]) => v === atual));
      campo.removeAttribute('aria-activedescendant');
      lista.innerHTML = visiveis.map(([v, texto], i) => `<div class="busca-item" role="option" id="escolha-${i}" data-i="${i}"><span class="txt"><b>${esc(texto)}</b>${v === atual ? '<span>Filtro de agora</span>' : ''}</span></div>`).join('');
      retorno.textContent = !itens.length ? vazio : visiveis.length ? '' : 'Nada com este nome. Confira a escrita.';
      marcar();
    }
    const abrir = (i) => { if (!visiveis[i]) return; escolhido = visiveis[i][0]; j.fechar(); };
    const carregar = async () => {
      lista.replaceChildren(Estado.carregando('lista'));
      try { itens = await pedir(); desenhar(); } catch (e) { lista.replaceChildren(Estado.erro({ texto: e.message, tentar: carregar })); }
    };
    campo.addEventListener('input', desenhar);
    campo.addEventListener('keydown', (e) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && visiveis.length) { e.preventDefault(); ativo = (ativo + (e.key === 'ArrowDown' ? 1 : -1) + visiveis.length) % visiveis.length; marcar(); }
      else if (e.key === 'Enter') { e.preventDefault(); abrir(ativo); }
    });
    lista.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-i]')) e.preventDefault(); });
    lista.addEventListener('click', (e) => { const el = e.target.closest('[data-i]'); if (el) abrir(+el.dataset.i); });
    carregar();
    campo.focus();
  });
}
