/* web/js/telas/mais-filtros.js
   "Mais filtros" da Rede, em janela no centro: Celular, Papel, Rede social e Grupo, os mesmos campos que pessoas_listar
   aceita. As opções de rede social e de grupo vêm do banco só quando a janela abre. Aplicar muda tudo de 1 vez.
   O campo que a visão aberta não aceita fica desligado, com o motivo no rótulo. */
import dados from '../dados.js';
import { esc, html } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { Estado } from '../componentes/estado.js';
import { PAPEIS, SITUACOES } from './filtros.js';
import { GRUPOS, motivo, nomeDoCampo, normalizar } from './rede-estado.js';

const CAMPOS = ['situacao', 'papel', 'rede', 'chave'];

export function abrirMaisFiltros({ st, nomes, aplicar, origem }) {
  const caixa = html('<div></div>');
  const j = abrirJanela({ titulo: 'Mais filtros', estreita: true, conteudo: caixa, origem });
  const carregar = async () => {
    caixa.replaceChildren(Estado.carregando('lista'));
    try {
      const [listas, metricas] = await Promise.all([dados.listas_cadastro(), dados.metricas()]);
      const grupos = metricas.filter((m) => m.lista === 'pessoas' && m.chave !== 'rede_total').map((m) => [m.chave, m.rotulo]);
      const redes = (listas.redes || []).map((r) => [r.chave, r.nome]);
      Object.assign(nomes.rede, Object.fromEntries(redes));
      Object.assign(nomes.chave, Object.fromEntries(grupos), GRUPOS);
      desenhar({ situacao: SITUACOES, papel: PAPEIS, rede: redes, chave: grupos });
    } catch (e) { caixa.replaceChildren(Estado.erro({ texto: e.message, tentar: carregar })); }
  };
  function desenhar(opcoes) {
    const form = html(`<form class="secao" novalidate>${CAMPOS.map((c) => {
      const porque = st.filtro[c] ? '' : motivo(st.visao, c, { ...st.filtro, [c]: undefined });
      return `<div class="campo"><label for="mf-${c}">${esc(nomeDoCampo(c))}${porque ? ` <span class="opc">(${esc(porque)})</span>` : ''}</label><select id="mf-${c}" name="${c}" ${porque ? 'disabled' : ''}><option value="">${c === 'rede' ? 'Todas' : c === 'chave' ? 'Todas as pessoas' : 'Todos'}</option>${opcoes[c].map(([v, t]) => `<option value="${esc(v)}" ${st.filtro[c] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
    }).join('')}<div class="acoes"><button type="submit" class="bt">Aplicar os filtros</button><button type="button" class="bt sec" data-limpar-estes>Limpar estes</button></div></form>`);
    form.querySelector('[data-limpar-estes]').addEventListener('click', () => form.querySelectorAll('select').forEach((s) => { s.value = ''; }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = { ...st.filtro };
      for (const c of CAMPOS) { const v = form.elements[c].value; if (v) f[c] = v; else delete f[c]; }
      j.fechar();
      const novo = normalizar(f);
      if (JSON.stringify(Object.entries(novo).sort()) !== JSON.stringify(Object.entries(st.filtro).sort())) aplicar(novo);
    });
    caixa.replaceChildren(form);
    form.querySelector('select:not([disabled])')?.focus();
  }
  carregar();
}
