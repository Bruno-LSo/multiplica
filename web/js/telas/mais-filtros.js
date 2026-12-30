/* web/js/telas/mais-filtros.js
   "Mais filtros" da Rede, em janela no centro: Celular, Papel, Rede social, Área de atuação, Autorização de mensagens e Grupo, valendo nas 3 visões. Os grupos somam:
   dá para marcar mais de 1. As opções de rede social, de área, de autorização e de grupo vêm do banco. Aplicar muda tudo de 1 vez.
   No celular a janela é "Filtros" e traz também o que o computador mostra no cabeçalho. todos: { lugares: Cidade e Região,
   outros: [[campo, texto]] dos ligados que não têm campo aqui (link, quem indicou, período), com "x"; limpar(): tira todos, ou nulo sem filtro;
   escolherLugar(campo, atual, origem), minha: 'sempre', o id da pessoa do login ou nulo, verPedidos(): abre a fila de exclusão }. */
import dados from '../dados.js';
import { esc, html } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { campoDeFiltro, peDosFiltros } from '../componentes/janela-filtros.js';
import { Estado } from '../componentes/estado.js';
import { PAPEIS, SITUACOES, AUTORIZACOES } from './filtros.js';
import { nomeDoCampo, normalizar } from './rede-estado.js';
import { metricas } from './rede-dados.js';

export const CAMPOS = ['situacao', 'papel', 'rede', 'segmento', 'consentimento'];
// a rede inteira não é filtro; a situação do celular tem o próprio campo
const FORA = ['rede_total', 'pendentes', 'confirmados'];

export function abrirMaisFiltros({ st, nomes, aplicar, origem, todos = null }) {
  const caixa = html('<div></div>');
  const j = abrirJanela({ titulo: todos ? 'Filtros' : 'Mais filtros', estreita: true, conteudo: caixa, origem });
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
    const caixaDeMarcar = (nome, valor, texto, marcada) => `<label class="caixa"><input type="checkbox" name="${nome}" value="${esc(valor)}" ${marcada ? 'checked' : ''}><span>${esc(texto)}</span></label>`;
    const form = html(`<form class="secao" novalidate>${campos.map((c) => campoDeFiltro({ campo: c, nome: nomeDoCampo(c), todos: ['rede', 'segmento'].includes(c) ? 'Todas' : 'Todos', opcoes: opcoes[c] }, st.filtro[c])).join('')}<fieldset class="campo"><legend>${esc(nomeDoCampo('chaves'))}</legend><p class="dica">Com 2 ou mais marcados, a lista traz quem está em todos.</p><div class="caixas">${grupos.map(([v, t]) => caixaDeMarcar('grupo', v, t, st.filtro.chaves?.includes(v))).join('')}</div></fieldset>${peDosFiltros(todos?.limpar)}</form>`);
    const lugares = {}; // o que a pessoa escolheu nesta janela, ainda sem aplicar
    const pintarLugar = (campo) => {
      const b = form.querySelector(`[data-lugar="${campo}"]`), v = lugares[campo];
      b.querySelector('.escolhido').textContent = v ? nomes[campo][v] || v : 'Todas';
      b.nextElementSibling.hidden = !v;
    };
    const tirados = new Set();
    if (todos) {
      const partes = todos.lugares.map((c) => html(`<div class="campo"><label for="mf-${c}">${esc(nomeDoCampo(c))}</label><div class="lugar-linha"><button type="button" class="entrada" id="mf-${c}" data-lugar="${c}" aria-haspopup="dialog"><span class="so-leitor">${esc(nomeDoCampo(c))}: </span><span class="escolhido"></span></button><button type="button" class="tirar" data-sem-lugar="${c}" aria-label="Tirar ${esc(nomeDoCampo(c))}"><span aria-hidden="true">×</span></button></div></div>`));
      if (todos.minha === 'sempre') partes.push(html('<p class="nota">Minha rede: sempre ligado no seu perfil.</p>'));
      else if (todos.minha) partes.push(html(`<div>${caixaDeMarcar('minha', todos.minha, 'Minha rede', st.filtro.sub_rede_de === todos.minha)}</div>`));
      if (todos.outros.length) {
        const g = html(`<div class="campo"><span class="rotulo-campo" id="mf-outros">Também ligados</span><div class="chips" role="group" aria-labelledby="mf-outros">${todos.outros.map(([c, t]) => `<span class="chip">${esc(t)}<button type="button" data-sem-outro="${c}" aria-label="Tirar o filtro ${esc(t)}">×</button></span>`).join('')}</div></div>`);
        g.addEventListener('click', (e) => { const x = e.target.closest('[data-sem-outro]'); if (!x) return; tirados.add(x.dataset.semOutro); x.parentElement.remove(); if (!g.querySelector('.chip')) g.remove(); form.querySelector('select, [data-lugar]').focus(); });
        partes.unshift(g);
      }
      form.prepend(...partes);
      if (todos.verPedidos) {
        const b = html('<button type="button" class="bt sec" data-ver-pedidos>Ver os pedidos de exclusão</button>');
        b.addEventListener('click', () => { j.fechar(); todos.verPedidos(); });
        form.querySelector('.pe-janela').before(b);
      }
      for (const c of todos.lugares) { lugares[c] = st.filtro[c] || ''; pintarLugar(c); }
      form.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-lugar], [data-sem-lugar]');
        if (!b) return;
        const c = b.dataset.lugar || b.dataset.semLugar;
        if (b.dataset.semLugar) { lugares[c] = ''; form.querySelector(`[data-lugar="${c}"]`).focus(); } else lugares[c] = await todos.escolherLugar(c, lugares[c], b) || lugares[c];
        pintarLugar(c);
      });
    }
    form.querySelector('[data-limpar-tudo]')?.addEventListener('click', () => { j.fechar(); todos.limpar(); });
    form.querySelector('[data-limpar-estes]')?.addEventListener('click', () => {
      form.querySelectorAll('select').forEach((s) => { s.value = ''; }); form.querySelectorAll('[type="checkbox"]').forEach((x) => { x.checked = false; });
      for (const c of Object.keys(lugares)) { lugares[c] = ''; pintarLugar(c); }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = { ...st.filtro, ...lugares };
      for (const c of tirados) delete f[c];
      for (const c of campos) { const v = form.elements[c].value; if (v) f[c] = v; else delete f[c]; }
      f.chaves = [...form.querySelectorAll('[name="grupo"]:checked')].map((x) => x.value);
      const minha = form.elements.minha;
      if (minha?.checked) f.sub_rede_de = minha.value; else if (minha && f.sub_rede_de === minha.value) delete f.sub_rede_de;
      j.fechar();
      const novo = normalizar(f);
      if (st.pedidos || JSON.stringify(Object.entries(novo).sort()) !== JSON.stringify(Object.entries(st.filtro).sort())) aplicar(novo);
    });
    caixa.replaceChildren(form);
    form.querySelector('select, [data-lugar]').focus();
  }
  carregar();
}
