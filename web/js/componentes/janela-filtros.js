/* web/js/componentes/janela-filtros.js
   A janela "Filtros" do celular, para Convites e os assuntos de Gestão: 1 campo por filtro, aplicados de 1 vez.
   A Rede tem a dela em telas/mais-filtros.js, porque as opções vêm do banco.
   campos: [{ campo, nome, todos, opcoes: [[valor, texto]] }]. aplicar(filtros) recebe só os campos com valor. */
import { esc, html } from '../util.js';
import { abrirJanela } from './janela.js';

export const peDosFiltros = () => '<div class="pe-janela"><div class="acoes"><button type="submit" class="bt">Aplicar os filtros</button><button type="button" class="bt sec" data-limpar-estes>Limpar estes</button></div></div>';
// "Todas" para nome no feminino: Situação, Ação, Origem, Força
const todosDe = (nome) => (/(ção|gem|^Força)/.test(nome) ? 'Todas' : 'Todos');
export const campoDeFiltro = ({ campo, nome, todos = todosDe(nome), opcoes }, atual) => `<div class="campo"><label for="mf-${campo}">${esc(nome)}</label><select id="mf-${campo}" name="${campo}"><option value="">${esc(todos)}</option>${opcoes.map(([v, t]) => `<option value="${esc(v)}" ${atual === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;

export function abrirJanelaFiltros({ campos, atuais, aplicar, origem }) {
  const form = html(`<form class="secao" novalidate>${campos.map((c) => campoDeFiltro(c, atuais[c.campo])).join('')}${peDosFiltros()}</form>`);
  const j = abrirJanela({ titulo: 'Filtros', estreita: true, conteudo: form, origem });
  const selects = [...form.querySelectorAll('select')];
  form.querySelector('[data-limpar-estes]').addEventListener('click', () => selects.forEach((s) => { s.value = ''; }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    j.fechar();
    if (selects.some((s) => s.value !== (atuais[s.name] || ''))) aplicar(Object.fromEntries(selects.map((s) => [s.name, s.value])));
  });
  selects[0].focus();
}
