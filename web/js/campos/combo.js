/* web/js/campos/combo.js
   Lista com busca, presa a um campo de texto (padrão combobox da ARIA).
   buscar(texto) devolve [{ valor, texto, extra? }]. A busca ignora acento quando a fonte ignora.
   Setas escolhem, Enter confirma, Esc fecha. */
import dados from '../dados.js';
import { esc } from '../util.js';

const ESPERA = 200; // a busca começa quando a pessoa para de digitar

export function ligarCombo({ input, buscar, aoEscolher, minimo = 2 }) {
  const caixa = document.createElement('div');
  caixa.className = 'opcoes';
  input.replaceWith(caixa);
  caixa.append(input);
  const ul = document.createElement('ul');
  ul.id = input.id + '-lista';
  ul.setAttribute('role', 'listbox');
  ul.hidden = true;
  caixa.append(ul);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', ul.id);
  input.autocomplete = 'off';

  let itens = [], ativo = -1, pedido = 0, espera;
  const fechar = () => { ul.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const marcar = () => {
    ul.querySelectorAll('[role="option"]').forEach((li, i) => li.setAttribute('aria-selected', String(i === ativo)));
    if (ativo >= 0) { input.setAttribute('aria-activedescendant', `${ul.id}-${ativo}`); ul.children[ativo]?.scrollIntoView({ block: 'nearest' }); }
  };
  async function mostrar() {
    const q = input.value.trim();
    const meu = ++pedido;
    if (q.length < minimo) { fechar(); return; }
    let r;
    try { r = await buscar(q); } catch { r = null; }
    if (meu !== pedido) return;
    itens = r || [];
    ativo = itens.length ? 0 : -1;
    ul.innerHTML = r === null ? '<li class="nada">Não foi possível buscar agora. Tente de novo.</li>'
      : itens.length ? itens.map((it, i) => `<li role="option" id="${ul.id}-${i}" data-i="${i}"><span>${esc(it.texto)}</span>${it.extra ? `<span class="uf">${esc(it.extra)}</span>` : ''}</li>`).join('')
        : '<li class="nada">Nada encontrado com este nome.</li>';
    ul.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    marcar();
  }
  const escolher = (it) => { clearTimeout(espera); pedido += 1; input.value = it.texto + (it.extra ? ` - ${it.extra}` : ''); fechar(); aoEscolher(it); };
  input.addEventListener('input', () => { aoEscolher(null); clearTimeout(espera); espera = setTimeout(mostrar, ESPERA); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !ul.hidden) { e.preventDefault(); e.stopPropagation(); fechar(); return; }
    if (ul.hidden || !itens.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ativo = (ativo + (e.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length; marcar(); }
    if (e.key === 'Enter') { e.preventDefault(); escolher(itens[ativo]); }
  });
  ul.addEventListener('pointerdown', (e) => { const li = e.target.closest('[data-i]'); if (li) { e.preventDefault(); escolher(itens[+li.dataset.i]); } });
  input.addEventListener('blur', () => setTimeout(fechar, 150));
  return { escolher, caixa };
}

// as 2 buscas que os formulários usam: pessoa da rede e cidade (uf: só as do estado)
export const buscarPessoa = (ctx) => async (texto) => (await dados.pessoas_listar(ctx.acesso, { texto }, 1)).linhas.slice(0, 8).map((p) => ({ valor: p.id, texto: p.nome, extra: p.municipio }));
export const buscarCidade = (uf = () => null) => async (texto) => (await dados.municipios_buscar(texto, uf())).municipios.map((m) => ({ valor: m.cod, texto: m.nome, extra: m.uf }));
