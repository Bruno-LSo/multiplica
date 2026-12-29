/* web/js/telas/mais-filtros.js
   "Mais filtros" da Rede, em janela no centro: Celular, Papel, Rede social, Área de atuação, Autorização de mensagens e Grupo, valendo nas 3 visões. Os grupos somam:
   dá para marcar mais de 1. As opções de rede social, de área, de autorização e de grupo vêm do banco. Aplicar muda tudo de 1 vez. */
import dados from '../dados.js';
import { esc, html } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { Estado } from '../componentes/estado.js';
import { PAPEIS, SITUACOES, AUTORIZACOES } from './filtros.js';
import { nomeDoCampo, normalizar } from './rede-estado.js';
import { metricas } from './rede-dados.js';

const CAMPOS = ['situacao', 'papel', 'rede', 'segmento', 'consentimento'];
// a rede inteira não é filtro; a situação do celular tem o próprio campo
const FORA = ['rede_total', 'pendentes', 'confirmados'];

export function abrirMaisFiltros({ st, nomes, aplicar, origem }) {
  const caixa = html('<div></div>');
  const j = abrirJanela({ titulo: 'Mais filtros', estreita: true, conteudo: caixa, origem });
  const carregar = async () => {
    caixa.replaceChildren(Estado.carregando('lista'));
    try {
      const [listas, numeros] = await Promise.all([dados.listas_cadastro(), metricas()]);
      const grupos = Object.values(numeros).filter((m) => m.lista === 'pessoas' && !FORA.includes(m.chave)).map((m) => [m.chave, m.rotulo]);
      const redes = (listas.redes || []).map((r) => [r.chave, r.nome]);
      Object.assign(nomes.rede, Object.fromEntries(redes));
      // o banco diz se já filtra por área
      const areas = listas.filtra_segmento ? listas.segmentos.map((s) => [s.chave, s.nome]) : [];
      Object.assign(nomes.segmento, Object.fromEntries(areas));
      const autorizacoes = listas.autorizacoes?.map((a) => [a.chave, a.nome]) || AUTORIZACOES.slice(0, 1);
      desenhar({ situacao: SITUACOES, papel: PAPEIS, rede: redes, segmento: areas, consentimento: autorizacoes }, grupos);
    } catch (e) { caixa.replaceChildren(Estado.falha(e, carregar, 'os filtros')); }
  };
  function desenhar(opcoes, grupos) {
    const campos = CAMPOS.filter((c) => opcoes[c].length);
    const form = html(`<form class="secao" novalidate>${campos.map((c) => {
      return `<div class="campo"><label for="mf-${c}">${esc(nomeDoCampo(c))}</label><select id="mf-${c}" name="${c}"><option value="">${['rede', 'segmento'].includes(c) ? 'Todas' : 'Todos'}</option>${opcoes[c].map(([v, t]) => `<option value="${esc(v)}" ${st.filtro[c] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
    }).join('')}<fieldset class="campo"><legend>${esc(nomeDoCampo('chaves'))}</legend><p class="dica">Com 2 ou mais marcados, a lista traz quem está em todos.</p><div class="caixas">${grupos.map(([v, t]) => `<label class="caixa"><input type="checkbox" name="grupo" value="${esc(v)}" ${st.filtro.chaves?.includes(v) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></fieldset><div class="pe-janela"><div class="acoes"><button type="submit" class="bt">Aplicar os filtros</button><button type="button" class="bt sec" data-limpar-estes>Limpar estes</button></div></div></form>`);
    form.querySelector('[data-limpar-estes]').addEventListener('click', () => { form.querySelectorAll('select').forEach((s) => { s.value = ''; }); form.querySelectorAll('[name="grupo"]').forEach((x) => { x.checked = false; }); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = { ...st.filtro };
      for (const c of campos) { const v = form.elements[c].value; if (v) f[c] = v; else delete f[c]; }
      f.chaves = [...form.querySelectorAll('[name="grupo"]:checked')].map((x) => x.value);
      j.fechar();
      const novo = normalizar(f);
      if (JSON.stringify(Object.entries(novo).sort()) !== JSON.stringify(Object.entries(st.filtro).sort())) aplicar(novo);
    });
    caixa.replaceChildren(form);
    form.querySelector('select').focus();
  }
  carregar();
}
