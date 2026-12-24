/* web/js/telas/arvore.js
   Visão Quem trouxe quem da tela Rede: a árvore de rede_abrir, com os mesmos filtros da Lista.
   A pessoa aberta é o filtro "Rede de". Sem ela, a árvore mostra as fontes iniciais; quem só vê a própria rede abre nela.
   O filtro vai inteiro para o banco, em 1 chamada por ramo aberto: ramo sem ninguém do filtro não vem. Nome apagado é de
   quem não está no filtro: só liga os outros e não entra na conta.
   Ramo com muitas pessoas desenha LOTE de cada vez, com "Carregar mais". A faixa compara a rede de cada pessoa com a
   maior da árvore. */
import dados from '../dados.js';
import { fNum, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { encherFaixa } from '../efeitos.js';
import { Estado } from '../componentes/estado.js';
import { icone } from '../componentes/icones.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { abrirFicha } from './ficha.js';
import { avatar } from './lista-pessoas.js';
import { PAPEIS } from './filtros.js';
import { metricas } from './rede-dados.js';

const LOTE = 30;
const nomeOuPessoa = (p) => p.nome || 'Pessoa';

export async function visaoArvore(area, st, tela) {
  const { ctx } = tela;
  let vez = 0;

  async function montar(estado) {
    const meu = ++vez;
    const { sub_rede_de: aberta = null, ...f } = estado.filtro;
    const filtrada = Object.keys(f).length > 0;
    const [r, numeros] = await Promise.all([dados.rede_abrir(ctx.acesso, aberta, f, true), metricas()]);
    if (meu !== vez) return;
    tela.chegou(r.total, estado.filtro);
    // o banco conta quem está no filtro abaixo de cada pessoa; a candidatura aparece na árvore e não entra na conta
    const maior = r.pessoa ? r.total : Math.max(0, ...r.diretas.map((p) => p.rede));
    const caixa = html('<div class="arvore-caixa"></div>');
    if (r.pessoa) {
      const migalhas = caminho(r, aberta, tela);
      if (migalhas) caixa.append(migalhas);
      caixa.append(cartaoDaPessoa(r, f, filtrada, numeros, tela));
    }
    if (r.diretas.length) {
      const nota = html(`<p class="apoio arvore-nota"><span data-soma="${r.total - r.fora}">Nesta árvore: <b>${esc(plural(r.total - r.fora, 'pessoa', 'pessoas'))}</b>.</span> A faixa compara a rede de cada pessoa com a maior rede daqui, de ${esc(plural(maior, 'pessoa', 'pessoas'))}.${filtrada ? ' Nome apagado: a pessoa não está no filtro e não entra na conta.' : ''}</p>`);
      if (r.fora) nota.append(` ${r.fora === 1 ? 'Outra' : 'Outras'} ${plural(r.fora, 'pessoa', 'pessoas')} não ${r.fora === 1 ? 'aparece' : 'aparecem'} aqui: ${r.fora === 1 ? 'veio' : 'vieram'} por alguém de fora da sua área.`);
      caixa.append(nota, lista(r.diretas));
    } else {
      caixa.append(filtrada ? Estado.vazio({ titulo: 'Ninguém desta rede está nos filtros', texto: 'Tire um filtro ou limpe todos para ver a árvore inteira.', acao: { rotulo: 'Limpar filtros', aoClicar: tela.limpar } })
        : Estado.vazio({ titulo: 'Ninguém entrou por esta pessoa ainda', texto: 'Quando alguém entrar pelo link dela, aparece aqui.' }));
    }
    area.replaceChildren(html('<section class="secao" aria-label="Quem trouxe quem"></section>'));
    area.firstChild.append(caixa);
    // 1 fonte inicial só: já abre
    if (!r.pessoa && r.diretas.length === 1) caixa.querySelector('.abrir-ramo')?.click();

    function lista(pessoas) {
      const ul = html('<ul class="arvore" role="list"></ul>');
      const mais = html('<li class="arvore-mais"><button type="button" class="bt sec" data-mais>Carregar mais</button><span class="t-legenda" aria-live="polite"></span></li>');
      let postas = 0;
      const encher = () => {
        const novas = pessoas.slice(postas, postas + LOTE).map(no);
        postas += novas.length;
        ul.append(...novas);
        const faltam = pessoas.length - postas;
        if (faltam) { mais.lastElementChild.textContent = `${faltam === 1 ? 'Falta' : 'Faltam'} ${plural(faltam, 'pessoa direta', 'pessoas diretas')}.`; ul.append(mais); } else mais.remove();
        return novas[0];
      };
      mais.firstElementChild.addEventListener('click', () => encher().querySelector('.descer').focus());
      encher();
      return ul;
    }
    function no(p) {
      const nome = nomeOuPessoa(p);
      // com filtro, as diretas da linha contariam gente de fora dele: o número certo é o do ramo aberto
      const li = html(`<li><div class="no${p.combina || !filtrada ? '' : ' fora'}">
          ${p.rede ? `<button type="button" class="abrir-ramo" aria-expanded="false" aria-label="Abrir quem ${esc(nome)} trouxe">${icone('ramo')}</button>` : '<span class="sem-ramo" aria-hidden="true"></span>'}
          ${avatar(p.id, p.nome)}<span class="no-quem"><button type="button" class="bt link descer">${esc(nome)}</button><span class="t-legenda">${esc(nomeDe(PAPEIS, p.papel))}${p.combina || !filtrada ? '' : ', fora do filtro'}</span></span>
          <span class="meta-barra" aria-hidden="true"><span></span></span>
          <span class="no-numeros">${filtrada ? '' : `<button type="button" class="bt link" data-diretas ${p.diretas ? '' : 'disabled'}><b>${fNum(p.diretas)}</b> ${p.diretas === 1 ? 'direta' : 'diretas'}</button> · `}<button type="button" class="bt link" data-na-rede ${p.rede ? '' : 'disabled'}><b>${fNum(p.rede)}</b> na rede</button></span></div></li>`);
      encherFaixa(li.querySelector('.meta-barra span'), maior ? Math.min(100, (p.rede / maior) * 100) : 0);
      li.querySelector('.descer').addEventListener('click', () => tela.ligar('sub_rede_de', p.id));
      li.querySelector('[data-diretas]')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { indicado_por: p.id }, titulo: `Diretas de ${nome}`, origem: e.currentTarget }));
      li.querySelector('[data-na-rede]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { ...f, sub_rede_de: p.id }, titulo: `Rede de ${nome}`, origem: e.currentTarget }));
      li.querySelector('.abrir-ramo')?.addEventListener('click', (e) => abrirRamo(e.currentTarget, li, p));
      return li;
    }
    async function abrirRamo(botao, li, p) {
      li.querySelector(':scope > ul, :scope > .esqueleto, :scope > .estado')?.remove();
      if (botao.getAttribute('aria-expanded') === 'true') { botao.setAttribute('aria-expanded', 'false'); return; }
      botao.setAttribute('aria-expanded', 'true');
      const espera = Estado.carregando('lista');
      li.append(espera);
      try { espera.replaceWith(lista((await dados.rede_abrir(ctx.acesso, p.id, f)).diretas)); } catch (e) { espera.replaceWith(Estado.erro({ texto: e.message, tentar: () => { botao.setAttribute('aria-expanded', 'false'); abrirRamo(botao, li, p); } })); }
    }
  }

  await montar(st);
  return async (novo) => {
    const meu = vez + 1;
    area.replaceChildren(Estado.carregando('lista'));
    const tentar = () => montar(novo).catch((e) => { if (e.codigo !== 'sessao_invalida' && vez === meu) { tela.semTotal(e); area.replaceChildren(Estado.erro({ texto: e.message, tentar: () => { area.replaceChildren(Estado.carregando('lista')); tentar(); } })); } });
    await tentar();
  };
}

// caminho clicável: da rede inteira até a pessoa aberta
function caminho(r, aberta, tela) {
  const nav = html('<nav class="caminho" aria-label="Caminho na rede"><ol></ol></nav>');
  const passo = (texto, id, atual = false) => {
    const li = html(atual ? `<li aria-current="page"><b>${esc(texto)}</b></li>` : `<li><button type="button" class="bt link">${esc(texto)}</button></li>`);
    li.querySelector('button')?.addEventListener('click', () => tela.ligar('sub_rede_de', id));
    nav.firstChild.append(li);
  };
  const lider = tela.ctx.tipo === 'lideranca';
  if (aberta && !lider) passo('Toda a rede', '');
  // para a Liderança, o primeiro passo é ela mesma: a rede sem pessoa aberta
  (r.trilha || []).forEach((a, i) => passo(a.nome || `Nível ${a.nivel}`, lider && i === 0 ? '' : a.id));
  passo(nomeOuPessoa(r.pessoa), null, true);
  // só o nome da pessoa aberta repetiria o título do cartão logo abaixo
  return nav.firstChild.children.length > 1 ? nav : null;
}

// a pessoa aberta, com os números da rede dela; cada um abre a lista que soma o mesmo valor
function cartaoDaPessoa(r, f, filtrada, numeros, tela) {
  const { ctx } = tela, p = r.pessoa, nome = nomeOuPessoa(p);
  const numero = (rotulo, valor, filtro, titulo) => {
    const d = html(`<div><dt>${esc(rotulo)}</dt><dd>${filtro && valor ? `<button type="button" class="bt link">${fNum(valor)}</button>` : fNum(valor ?? 0)}</dd></div>`);
    d.querySelector('button')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro, titulo, origem: e.currentTarget }));
    return d;
  };
  const cartao = html(`<div class="cartao no-aberto"><div class="cab">${avatar(p.id, p.nome)}<span><b>${esc(nome)}</b><span class="apoio">${esc(nomeDe(PAPEIS, p.papel))}${p.municipio ? `. ${esc(p.municipio)} - ${esc(p.uf)}` : ''}</span></span></div><dl class="mini-numeros"></dl><div class="acoes"></div></div>`);
  // numeros vem sempre sem o filtro: com filtro, as diretas são as da lista que combinam, e os outros 2 ficam fora
  const n = r.numeros, nome7 = numeros.novos_7d.rotulo;
  cartao.querySelector('dl').append(numero('Pessoas diretas', filtrada ? r.diretas.filter((d) => d.combina).length : n.diretas, { ...f, indicado_por: p.id }, `Diretas de ${nome}`),
    numero(numeros.rede_total.rotulo, r.total, { ...f, sub_rede_de: p.id }, `Rede de ${nome}`),
    ...(filtrada ? [] : [numero(nome7, n.novos_7d, { sub_rede_de: p.id, chave: 'novos_7d' }, `Rede de ${nome}: ${nome7}`), numero(numeros.cidades.rotulo, n.cidades)]));
  const ficha = html('<button type="button" class="bt sec">Abrir a ficha</button>');
  ficha.addEventListener('click', () => abrirFicha({ ctx, id: p.id, origem: ficha, aoMudar: tela.mudou }));
  cartao.lastElementChild.append(ficha);
  if (tela.verNoMapa) {
    const mapa = html('<button type="button" class="bt sec" data-no-mapa>Ver no Mapa</button>');
    mapa.addEventListener('click', () => tela.verNoMapa(p.id));
    cartao.lastElementChild.append(mapa);
  }
  return cartao;
}
