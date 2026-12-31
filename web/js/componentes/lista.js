/* web/js/componentes/lista.js
   Lista: tabela que vira lista em tela estreita. Seleção de várias linhas com barra de ação única,
   filtros visíveis e removíveis, "4 de 11" só com filtro ativo, paginação.
   fonte(filtroExtra, pagina) devolve { total, total_sem_filtro, pagina, paginas, linhas, soma? }.
   colunas: [{ campo, nome, num?, data?, principal?, formato?(linha), abrir?(linha) }]. data: dia e hora nunca quebram em 2 linhas. O botão que abre a linha fica na coluna
   principal; abrir(linha) escolhe, linha a linha, outra coluna para ele (a linha sem pessoa abre pelo tipo).
   filtros: [{ campo, nome, opcoes: [[valor, texto]] }] mais a busca por nome (busca: false tira a busca).
   acoes: [{ rotulo, executar(marcadas, limpar) }]. Sem acoes, a lista não tem seleção. marcadas() dá as linhas marcadas agora.
   A seleção vale só para o que está à vista: trocar filtro, busca ou página limpa; recarregar guarda só quem continua na lista.
   medida: [singular, plural]. conta: 'linhas' ou 'soma' (lista de cidades com a soma de pessoas).
   somaTexto(n): texto da soma em outra unidade (reais).
   inicial: filtros que já chegam ligados (do endereço). aoMudar(filtros): avisa a tela para guardar no endereço.
   aoAbrir(linha, botao): o nome vira botão que abre a ficha. rotuloFiltro(campo, valor): texto do filtro ativo.
   Os filtros que não cabem na largura ficam atrás do botão "Filtros", ou "Filtros (2)" com 2 ligados: o mesmo nome e a mesma contagem de faixa-filtros.js.
   topo: false tira a contagem, a busca, os filtros e as etiquetas: a tela Rede tem os dela, valendo para as 3 visões. Ela
   muda os filtros por filtrar(filtros, colunas), recebe cada resposta em aoCarregar(resposta, filtros), a falha em aoFalhar(erro), e limpa em aoLimpar().
   O elemento devolvido tem recarregar(), para depois de gravar uma ação. */
import { esc, html, novoId, anunciar, nomeDe } from '../util.js';
import { fNum } from '../formato.js';
import { paraBusca } from '../regras.js';
import { Estado } from './estado.js';

export function Lista({ fonte, colunas, filtros = [], acoes = [], medida = ['pessoa', 'pessoas'], medidaSoma = null, chaveLinha = 'id',
  inicial = {}, aoMudar = null, aoAbrir = null, rotuloFiltro = null, rotuloBusca = 'Buscar pelo nome', busca: comBusca = true, somaTexto = null,
  topo = true, aoCarregar = null, aoFalhar = null, aoLimpar = null, oQue = `a lista de ${medida[1]}` }) {
  const id = novoId('lista');
  const raiz = html(`<div class="lista" id="${id}"></div>`);
  const st = { extra: topo ? { ...inicial } : inicial, pagina: 1, marcadas: new Map(), resposta: null };
  const nomeMedida = (n) => (n === 1 ? medida[0] : medida[1]);

  const resumo = html('<div class="lista-resumo" aria-live="polite"></div>');
  const caixaFiltros = html(`<form class="filtros" role="search"><div class="campo"><label for="${id}-busca">${esc(rotuloBusca)}</label><input id="${id}-busca" type="search" autocomplete="off"></div></form>`);
  // lista sem busca por texto: o banco não filtra por nome, ou o perfil não vê nomes
  if (!comBusca) caixaFiltros.firstElementChild.hidden = true;
  for (const f of filtros) {
    caixaFiltros.append(html(`<div class="campo"><label for="${id}-${f.campo}">${esc(f.nome)}</label><select id="${id}-${f.campo}" data-campo="${f.campo}"><option value="">${esc(f.todos || 'Todas')}</option>${f.opcoes.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></div>`));
  }
  const maisBt = html(`<button type="button" class="bt sec mais-filtros-bt" aria-expanded="false" aria-controls="${id}-mais" hidden>Filtros</button>`);
  const maisCaixa = html(`<div class="filtros filtros-mais" id="${id}-mais" hidden></div>`);
  caixaFiltros.append(maisBt);
  maisBt.addEventListener('click', () => { const abrir = maisCaixa.hidden; maisCaixa.hidden = !abrir; maisBt.setAttribute('aria-expanded', String(abrir)); });
  // mesmo evento de mudança para os filtros que estão atrás do botão
  maisCaixa.addEventListener('change', (e) => { if (e.target.dataset.campo) mudarFiltro(e.target.dataset.campo, e.target.value); });
  const chips = html('<div class="chips" role="group" aria-label="Filtros ativos"></div>');
  const corpo = html('<div class="lista-corpo"></div>');
  const barra = html('<div class="barra-acao" hidden><span class="quantas" aria-live="polite"></span></div>');
  const paginas = html(`<nav class="paginas" aria-label="Páginas"><button type="button" class="bt sec" data-p="-1">Anterior</button><span class="t-legenda"></span><button type="button" class="bt sec" data-p="1">Próxima</button></nav>`);
  raiz.append(...(topo ? [resumo, caixaFiltros, maisCaixa, chips] : []), corpo, barra, paginas);

  // põe na linha os filtros que cabem; o resto vai para trás do botão "Filtros"
  const camposSelect = () => [...caixaFiltros.querySelectorAll('.campo:has(select)'), ...maisCaixa.querySelectorAll('.campo')];
  // conta todo filtro ligado, na linha ou atrás do botão. A busca por texto não conta
  const contarMais = () => {
    const n = camposSelect().filter((c) => c.querySelector('select').value).length;
    maisBt.textContent = n ? `Filtros (${n})` : 'Filtros';
  };
  function arrumar() {
    if (!raiz.isConnected || !raiz.offsetWidth) return;
    const todos = camposSelect();
    for (const c of todos) caixaFiltros.insertBefore(c, maisBt);
    maisBt.hidden = true;
    const primeiro = [...caixaFiltros.children].find((e) => !e.hidden);
    // na mesma linha, todos terminam na mesma altura (align-items: end): o botão não tem rótulo em cima
    const base = (el) => el.offsetTop + el.offsetHeight;
    const quebrou = (el) => base(el) > base(primeiro) + 4;
    if (todos.some(quebrou)) {
      maisBt.hidden = false;
      const naLinha = [...todos];
      while (naLinha.length && (quebrou(maisBt) || naLinha.some(quebrou))) maisCaixa.prepend(naLinha.pop());
    }
    if (!maisCaixa.children.length) { maisCaixa.hidden = true; maisBt.setAttribute('aria-expanded', 'false'); }
    contarMais();
  }
  let largura = 0;
  if (topo && filtros.length && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== largura) { largura = w; requestAnimationFrame(arrumar); } }).observe(raiz);
  }

  for (const a of acoes) {
    const b = html(`<button type="button" class="bt">${esc(a.rotulo)}</button>`);
    b.addEventListener('click', () => a.executar(() => [...st.marcadas.values()], limparSelecao));
    barra.append(b);
  }
  if (acoes.length) {
    const limpar = html('<button type="button" class="bt limpar">Limpar seleção</button>');
    limpar.addEventListener('click', limparSelecao);
    barra.append(limpar);
  }

  const busca = caixaFiltros.querySelector('input');
  busca.value = st.extra.texto || '';
  caixaFiltros.querySelectorAll('select').forEach((s) => { s.value = st.extra[s.dataset.campo] || ''; });
  let espera;
  busca.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(() => mudarFiltro('texto', busca.value.trim()), 250); });
  caixaFiltros.addEventListener('submit', (e) => { e.preventDefault(); mudarFiltro('texto', busca.value.trim()); });
  caixaFiltros.addEventListener('change', (e) => { if (e.target.dataset.campo) mudarFiltro(e.target.dataset.campo, e.target.value); });
  paginas.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { st.pagina += +b.dataset.p; carregar(); } });

  // sem linhas à vista (carregando, vazia ou com erro), não há tabela para redesenhar
  function limparSelecao() {
    st.marcadas.clear();
    if (corpo.querySelector('table')) desenharTabela(); else barra.hidden = true;
  }
  function mudarFiltro(campo, valor) {
    if (valor) st.extra[campo] = valor; else delete st.extra[campo];
    st.pagina = 1;
    contarMais();
    aoMudar?.({ ...st.extra });
    carregar();
  }
  function limparFiltros() {
    if (aoLimpar) { aoLimpar(); return; }
    st.extra = {};
    busca.value = '';
    raiz.querySelectorAll('.filtros select').forEach((s) => { s.value = ''; });
    st.pagina = 1;
    contarMais();
    aoMudar?.({});
    carregar();
  }
  const ativos = () => Object.entries(st.extra);
  const textoFiltro = (campo, valor) => {
    const f = filtros.find((x) => x.campo === campo);
    if (f) return `${f.nome}: ${nomeDe(f.opcoes, valor)}`;
    if (rotuloFiltro) return rotuloFiltro(campo, valor);
    return campo === 'texto' ? `Nome: ${valor}` : `${campo}: ${valor}`;
  };

  function desenharResumo(r) {
    const n = r.total;
    const total = ativos().length
      ? `<span class="total" data-total="${n}">${fNum(n)}</span><span>de ${fNum(r.total_sem_filtro)} ${nomeMedida(r.total_sem_filtro)}</span>`
      : `<span class="total" data-total="${n}">${fNum(n)}</span><span>${nomeMedida(n)}</span>`;
    const soma = somaTexto && r.soma != null ? `<span class="apoio" data-soma="${r.soma}">${esc(somaTexto(r.soma))}</span>`
      : medidaSoma && r.soma != null ? `<span class="apoio" data-soma="${r.soma}">${fNum(r.soma)} ${r.soma === 1 ? medidaSoma[0] : medidaSoma[1]} no total</span>` : '';
    resumo.innerHTML = total + soma;
    chips.innerHTML = '';
    for (const [campo, valor] of ativos()) {
      const c = html(`<span class="chip">${esc(textoFiltro(campo, valor))}<button type="button" aria-label="Tirar o filtro ${esc(textoFiltro(campo, valor))}">×</button></span>`);
      c.querySelector('button').addEventListener('click', () => {
        if (campo === 'texto') busca.value = '';
        const sel = raiz.querySelector(`.filtros [data-campo="${campo}"]`);
        if (sel) sel.value = '';
        mudarFiltro(campo, '');
      });
      chips.append(c);
    }
  }

  // a barra de seleção tem linha própria no pé da página ou da janela, fora do que rola: não cobre linha
  function mostrarBarra() {
    barra.hidden = st.marcadas.size === 0;
    if (barra.hidden || !raiz.isConnected || barra.parentElement !== raiz) return;
    const janela = raiz.closest('.janela-pagina');
    if (janela) janela.append(barra); else document.getElementById('conteudo')?.after(barra);
  }
  function desenharTabela() {
    const r = st.resposta;
    const comSel = acoes.length > 0;
    const todasMarcadas = r.linhas.length > 0 && r.linhas.every((l) => st.marcadas.has(l[chaveLinha]));
    const cab = `${comSel ? `<th class="sel"><label><input type="checkbox" data-todas ${todasMarcadas ? 'checked' : ''}><span class="so-leitor">Marcar todas desta página</span></label></th>` : ''}${colunas.map((c) => `<th class="${c.num ? 'num' : ''}" scope="col">${esc(c.nome)}</th>`).join('')}`;
    const linhas = r.linhas.map((l) => {
      const k = l[chaveLinha];
      const marcada = st.marcadas.has(k);
      return `<tr class="${marcada ? 'marcada' : ''}" data-k="${esc(k)}">${comSel ? `<td class="sel"><label><input type="checkbox" data-k="${esc(k)}" ${marcada ? 'checked' : ''}><span class="so-leitor">Marcar ${esc(l.nome || 'esta linha')}</span></label></td>` : ''}${colunas.map((c) => { const v = c.formato ? c.formato(l) : esc(l[c.campo] ?? ''); return `<td class="${c.num ? 'num ' : ''}${c.data ? 'data ' : ''}${c.principal ? 'principal' : ''}" data-rotulo="${esc(c.nome)}">${aoAbrir && (c.abrir ? c.abrir(l) : c.principal) ? `<button type="button" class="linha-abrir" data-abrir="${esc(k)}">${v}</button>` : v}</td>`; }).join('')}</tr>`;
    }).join('');
    corpo.innerHTML = `<table class="tabela"><thead><tr>${cab}</tr></thead><tbody>${linhas}</tbody></table>`;
    mostrarBarra();
    barra.querySelector('.quantas').textContent = st.marcadas.size === 1 ? '1 selecionada' : `${fNum(st.marcadas.size)} selecionadas`;
  }

  corpo.addEventListener('click', (e) => {
    const b = e.target.closest('[data-abrir]');
    if (b) aoAbrir(st.resposta.linhas.find((x) => String(x[chaveLinha]) === b.dataset.abrir), b);
  });
  corpo.addEventListener('change', (e) => {
    const r = st.resposta;
    if (e.target.matches('[data-todas]')) {
      for (const l of r.linhas) { if (e.target.checked) st.marcadas.set(l[chaveLinha], l); else st.marcadas.delete(l[chaveLinha]); }
    } else if (e.target.dataset.k) {
      const l = r.linhas.find((x) => String(x[chaveLinha]) === e.target.dataset.k);
      if (e.target.checked) st.marcadas.set(l[chaveLinha], l); else st.marcadas.delete(l[chaveLinha]);
    } else return;
    desenharTabela();
    anunciar(barra.querySelector('.quantas').textContent);
  });

  let pedido = 0;
  async function carregar(manter = false) {
    const meu = ++pedido;
    if (manter !== true) st.marcadas.clear();
    barra.hidden = true;
    corpo.replaceChildren(Estado.carregando('lista'));
    paginas.hidden = true;
    try {
      const r = await fonte({ ...st.extra }, st.pagina);
      if (meu !== pedido) return; // chegou depois de outro filtro
      st.resposta = r;
      st.marcadas = new Map(r.linhas.filter((l) => st.marcadas.has(l[chaveLinha])).map((l) => [l[chaveLinha], l]));
      st.pagina = r.pagina;
      aoCarregar?.(r, st.extra);
      desenharResumo(r);
      if (!r.linhas.length) {
        corpo.replaceChildren(ativos().length
          ? Estado.vazio({ titulo: 'Nenhum resultado com estes filtros', texto: 'Tire um filtro ou limpe todos para ver a lista inteira.', acao: { rotulo: 'Limpar filtros', aoClicar: limparFiltros } })
          : Estado.vazio({ titulo: 'Lista vazia', texto: `Ainda não há ${medida[1]} aqui.` }));
        barra.hidden = true;
        return;
      }
      desenharTabela();
      paginas.hidden = r.paginas <= 1;
      paginas.querySelector('span').textContent = `Página ${r.pagina} de ${r.paginas}`;
      paginas.querySelector('[data-p="-1"]').disabled = r.pagina <= 1;
      paginas.querySelector('[data-p="1"]').disabled = r.pagina >= r.paginas;
    } catch (e) {
      if (meu !== pedido) return;
      aoFalhar?.(e);
      corpo.replaceChildren(Estado.falha(e, carregar, oQue));
    }
  }
  carregar();
  raiz.recarregar = () => carregar(true);
  raiz.filtrar = (extra, novas = colunas) => { st.extra = extra; colunas = novas; st.pagina = 1; carregar(); };
  return raiz;
}

// Fonte local para listas que chegam inteiras (municípios de mapa_dados, equipe): busca por nome, filtro por campo e páginas de 20.
// achadas: todas as linhas do filtro, de todas as páginas.
export function fonteLocal(linhas, porPagina = 20) {
  return async (extra, pagina) => {
    const q = paraBusca(extra.texto);
    let achadas = q ? linhas.filter((l) => paraBusca(l.nome).includes(q)) : linhas;
    // os outros filtros comparam o valor do campo da linha
    for (const [k, v] of Object.entries(extra)) if (k !== 'texto' && v !== '') achadas = achadas.filter((l) => String(l[k]) === String(v));
    const paginas = Math.max(1, Math.ceil(achadas.length / porPagina));
    const p = Math.min(Math.max(1, pagina), paginas);
    return { total: achadas.length, total_sem_filtro: linhas.length, pagina: p, paginas, soma: achadas.reduce((s, l) => s + (l.valor || 0), 0),
      achadas, linhas: achadas.slice((p - 1) * porPagina, p * porPagina) };
  };
}
