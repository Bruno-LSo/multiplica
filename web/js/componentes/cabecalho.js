/* web/js/componentes/cabecalho.js
   O cabeçalho fixo de Convites e dos assuntos de Gestão, igual ao da Rede: nome da tela, contagem ("4 de 11 acessos"),
   busca, filtros de 1 toque e de escolha, com "x", Baixar planilha e a ação principal. Só o miolo rola.
   Painel junta o cabeçalho com o miolo: a tabela da Lista (colunas) ou cartões (cartao).
   toques: [{ campo, valor, nome }]. Os do mesmo campo são 1 campo só na janela "Filtros" do celular. escolhas: [{ campo, nome, opcoes: [[valor, texto]] }]. Filtro ligado vai no endereço.
   visoes: { nome, atual, opcoes: [[chave, nome]], aoEscolher(chave) }: 2 jeitos de ver o mesmo assunto. fixos: o que fica sempre no endereço.
   No celular, todo filtro e as visões ficam na janela "Filtros" (a visão que não é a primeira vira etiqueta com "x").
   busca: o nome do campo, para o leitor de tela. exemploBusca: o texto dentro dele, quando o nome não cabe a partir de 280 px.
   oQue: o que a tela mostra, para o quadro de erro e de falta de permissão ("o Histórico").
   aoContar(resposta, filtros): recebe cada resposta da fonte, para a tela refazer o que segue os filtros (os totais no alto dela).
   emJanela: o Painel dentro de uma janela. O nome já está no título dela: aqui fica só a contagem, e o endereço da tela não muda.
   baixar(filtros, linhas): monta a planilha com o que está à vista. linhas só vem na fonte local. */
import { esc, html, nomeDe } from '../util.js';
import { fNum } from '../formato.js';
import { icone } from './icones.js';
import { Ajuda } from './ajuda.js';
import { Estado, semContagem } from './estado.js';
import { FaixaFiltros } from './faixa-filtros.js';
import { abrirJanelaFiltros } from './janela-filtros.js';
import { Lista, fonteLocal } from './lista.js';
import { escolherNaLista } from './escolha-lista.js';
import { avisar } from './aviso.js';

// o nome, na janela "Filtros", do campo que no computador é uma fila de botões de 1 toque
const NOME_DO_CAMPO = { situacao: 'Situação', tipo: 'Tipo', forca: 'Força do apoio', origem: 'Origem', que: 'O que é' };

// O cabeçalho fica parado e só o miolo rola. Se ele toma mais de 2/5 da altura (tela baixa, muitos filtros ligados, texto
// maior), a tela inteira rola junto, para a lista não ficar sem espaço.
export function seguirAltura(el) {
  const area = document.getElementById('conteudo'), topo = el.querySelector('.rede-topo');
  if (!area) return;
  const o = new ResizeObserver(() => { if (el.isConnected) el.classList.toggle('tudo-rola', topo.offsetHeight > area.offsetHeight * 0.4); else o.disconnect(); });
  o.observe(topo); o.observe(area);
}
export const botaoAcao = (rotulo, acao, aoClicar, classe = 'bt') => {
  const b = html(`<button type="button" class="${classe}"${acao ? ` data-acao="${acao}"` : ''}>${esc(rotulo)}</button>`);
  b.addEventListener('click', () => aoClicar(b));
  return b;
};

export function Painel({ ctx, params = new URLSearchParams(), nome, ajuda, medida, busca = null, exemploBusca = busca, toques = [], escolhas = [], botoes = [], baixar = null,
  linhas = null, fonte = null, colunas = null, aoAbrir = null, cartao = null, classe = '', vazio, antes = null, visoes = null, fixos = {}, oQue = undefined, aoContar = null, emJanela = false }) {
  const local = !fonte;
  const buscar = fonte || fonteLocal(linhas, cartao ? Infinity : 20);
  const campos = [...new Set([...(busca ? ['texto'] : []), ...toques.map((t) => t.campo), ...escolhas.map((e) => e.campo)])];
  const noEndereco = (c) => (c === 'texto' ? 'busca' : c);
  let f = Object.fromEntries(campos.map((c) => [c, params.get(noEndereco(c))]).filter(([, v]) => v));

  const topo = html(`<header class="rede-topo" aria-label="${esc(nome)}: contagem e filtros"><div class="rede-linha-1 sem-visoes">${emJanela ? '<p class="nome-conta"><span class="contagem" aria-live="polite"></span></p>' : `<h1><span class="nome-tela">${esc(nome)}</span><span class="so-leitor">: </span><span class="contagem" aria-live="polite"></span></h1>`}
      ${busca ? `<label class="rede-busca">${icone('busca')}<span class="so-leitor">${esc(busca)}</span><input type="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(exemploBusca)}"></label>` : ''}
      <div class="rede-fim">${baixar ? `<button type="button" class="bt sec" data-baixar>${icone('baixar')}<span class="txt">Baixar planilha</span></button>` : ''}</div></div>
    ${visoes ? `<div class="visoes so-mesa" role="group" aria-label="${esc(visoes.nome)}">${visoes.opcoes.map(([k, n]) => `<button type="button" class="visao" data-ver="${esc(k)}" aria-pressed="${k === visoes.atual}">${esc(n)}</button>`).join('')}</div>` : ''}</header>`);
  const $ = (s) => topo.querySelector(s);
  const filtros = FaixaFiltros({ aoAbrir: (b) => abrirJanelaFiltros({ campos: camposDaJanela, atuais: { ...f, visao: visoes?.atual }, origem: b, limpar: Object.keys(f).length ? () => { limpar(); filtros.focar(); } : null, aplicar: ({ visao, ...novo }) => (visao && visao !== visoes.atual ? visoes.aoEscolher(visao, novo) : mudar({ ...f, ...novo })) }) }), campo = $('.rede-busca input'), fim = $('.rede-fim');
  if (ajuda) fim.append(Ajuda(nome, ajuda));
  // a ação principal fica ao lado da busca, com o nome inteiro também no celular
  if (botoes.length) { const g = html('<div class="rede-acoes"></div>'); g.append(...botoes); fim.after(g); }
  topo.querySelectorAll('[data-ver]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.ver !== visoes.atual) visoes.aoEscolher(b.dataset.ver); }));
  const camposDaJanela = [...new Set(toques.map((t) => t.campo))].map((c) => ({ campo: c, nome: NOME_DO_CAMPO[c], opcoes: toques.filter((t) => t.campo === c).map((t) => [t.valor, t.nome]) })).concat(escolhas);
  if (visoes) camposDaJanela.unshift({ campo: 'visao', nome: visoes.nome, todos: '', opcoes: visoes.opcoes, sozinho: visoes.sozinha });
  if (camposDaJanela.length) { topo.append(filtros); (campo ? campo.parentElement : fim).after(filtros.botao); }
  if (campo) campo.value = f.texto || '';

  function desenharFiltros() {
    const foco = filtros.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    const pecas = toques.map((t, i) => {
      const ligado = f[t.campo] === t.valor;
      return html(`<button type="button" class="toque" data-f="t${i}" data-toque="${esc(t.valor)}" aria-pressed="${ligado}">${esc(t.nome)}${ligado ? '<span class="x" aria-hidden="true">×</span>' : ''}</button>`);
    });
    for (const e of escolhas) {
      const v = f[e.campo], texto = v ? `${e.nome}: ${nomeDe(e.opcoes, v)}` : e.nome;
      pecas.push(html(`<span class="toque-duplo${v ? ' ligado' : ''}"><button type="button" class="toque" data-f="e-${e.campo}" data-escolha="${e.campo}" aria-pressed="${!!v}"${v ? ` aria-label="${esc(texto)}"` : ''} aria-haspopup="dialog">${v ? `<span><span class="do-campo">${esc(e.nome)}: </span>${esc(nomeDe(e.opcoes, v))}</span>` : esc(texto)}</button>${v ? `<button type="button" class="tirar" data-f="x-${e.campo}" data-tirar="${e.campo}" aria-label="Tirar o filtro ${esc(texto)}"><span aria-hidden="true">×</span></button>` : ''}</span>`));
    }
    if (visoes) {
      const [[primeira], [, nomeOutra]] = visoes.opcoes, outra = visoes.atual !== primeira;
      const p = html(`<button type="button" class="toque so-celular" data-f="visao" data-visao aria-pressed="${outra}">${esc(nomeOutra)}${outra ? '<span class="x" aria-hidden="true">×</span>' : ''}</button>`);
      p.addEventListener('click', (e) => { e.stopPropagation(); visoes.aoEscolher(primeira); });
      pecas.push(p);
    }
    if (Object.keys(f).length) pecas.push(html('<button type="button" class="bt link" data-f="limpar" data-limpar>Limpar filtros</button>'));
    filtros.arrumar(pecas);
    if (foco) {
      // o "x" que saiu dá lugar ao filtro dele; no celular, ao botão da janela
      const alvo = filtros.querySelector(`[data-f="${foco}"]`) || filtros.querySelector(`[data-f="${foco.replace(/^x-/, 'e-')}"]`);
      if (alvo?.checkVisibility()) alvo.focus(); else filtros.focar();
    }
  }
  function contar(r) {
    const comFiltro = Object.keys(f).length > 0;
    const base = comFiltro ? r.total_sem_filtro : r.total;
    $('.contagem').innerHTML = `<span class="total" data-total="${r.total}">${fNum(r.total)}</span> <small data-base="${base}">${comFiltro ? `de ${fNum(base)} ` : ''}${esc(base === 1 ? medida[0] : medida[1])}</small>`;
    const b = $('[data-baixar]');
    if (b) b.disabled = !r.total;
    aoContar?.(r, f);
  }
  function mudar(novo) {
    f = Object.fromEntries(Object.entries(novo).filter(([, v]) => v));
    const p = new URLSearchParams(fixos);
    for (const [c, v] of Object.entries(f)) p.set(noEndereco(c), v);
    ctx.mudarEndereco?.(p);
    desenharFiltros();
    miolo.filtrar(f);
  }
  const limpar = () => { if (campo) campo.value = ''; mudar({}); };
  filtros.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if ('limpar' in b.dataset) { limpar(); return; }
    if (b.dataset.tirar) { mudar({ ...f, [b.dataset.tirar]: '' }); return; }
    if (b.dataset.escolha) {
      const e = escolhas.find((x) => x.campo === b.dataset.escolha);
      const v = await escolherNaLista({ titulo: `Filtrar por ${e.nome.toLowerCase()}`, rotulo: e.nome, atual: f[e.campo], origem: b, pedir: async () => e.opcoes, vazio: 'Nada para escolher aqui.' });
      if (v && v !== f[e.campo]) mudar({ ...f, [e.campo]: v });
      return;
    }
    const t = toques[+b.dataset.f.slice(1)];
    mudar({ ...f, [t.campo]: f[t.campo] === t.valor ? '' : t.valor });
  });
  let relogio;
  const procurar = () => { clearTimeout(relogio); const texto = campo.value.trim(); if (texto !== (f.texto || '')) mudar({ ...f, texto }); };
  campo?.addEventListener('input', () => { clearTimeout(relogio); relogio = setTimeout(procurar, 250); });
  campo?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); procurar(); } });
  $('[data-baixar]')?.addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try { await baixar(f, local ? (await fonteLocal(linhas, Infinity)(f, 1)).linhas : null); } catch (ex) { avisar(`Não foi possível baixar. ${ex.message}`); } finally { b.disabled = false; }
  });

  // o miolo: cartões ou tabela
  let miolo;
  if (cartao) {
    miolo = html(`<div class="${classe || 'links'}"></div>`);
    miolo.filtrar = async (filtros) => {
      const r = await buscar(filtros, 1);
      contar(r);
      miolo.classList.toggle('sem-linhas', !r.linhas.length);
      miolo.replaceChildren(...(r.linhas.length ? r.linhas.map(cartao) : [linhas.length
        ? Estado.vazio({ titulo: 'Nenhum resultado com estes filtros', texto: 'Tire um filtro ou limpe todos para ver a lista inteira.', acao: { rotulo: 'Limpar filtros', aoClicar: limpar } })
        : Estado.vazio(vazio)]));
    };
    miolo.filtrar(f);
  } else if (local && !linhas.length) {
    contar({ total: 0, total_sem_filtro: 0, achadas: [] });
    miolo = Estado.vazio(vazio);
    miolo.filtrar = () => {};
  } else {
    miolo = Lista({ fonte: buscar, colunas, medida, aoAbrir, topo: false, inicial: f, aoCarregar: contar, aoLimpar: limpar, oQue, aoFalhar: (e) => { $('.contagem').innerHTML = `<small>${semContagem(e)}</small>`; } });
  }
  desenharFiltros();
  const raiz = html(`<div class="rede painel${emJanela ? ' em-janela' : ''}"></div>`);
  const area = html(`<div class="rede-miolo"${emJanela ? '' : ' tabindex="0"'}></div>`);
  area.append(...(antes ? [antes] : []), miolo);
  raiz.append(topo, area);
  if (!emJanela) seguirAltura(raiz);
  raiz.recarregar = () => miolo.recarregar?.();
  return raiz;
}
