/* web/js/telas/arvore.js
   Visão Quem trouxe quem da tela Rede: a árvore de rede_abrir, com os mesmos filtros da Lista.
   A pessoa aberta é o filtro "Rede de". Sem ela, a árvore mostra a rede inteira; para a Liderança, a rede dela.
   rede_abrir não aceita filtro. Com outro filtro ligado, os ramos vêm de rede_abrir e cada número vem de pessoas_listar,
   com o mesmo filtro: na rede (sub_rede_de) e diretas (indicado_por). Ramo sem ninguém do filtro não aparece. Nome
   apagado é de quem não está no filtro: só liga os outros e não entra na conta.
   A faixa compara a rede de cada pessoa com a maior da árvore. */
import dados from '../dados.js';
import { esc, html, fNum, plural } from '../util.js';
import { encherFaixa } from '../efeitos.js';
import { Estado } from '../componentes/estado.js';
import { icone } from '../componentes/icones.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { abrirFicha } from './ficha.js';
import { avatar } from './lista-pessoas.js';
import { PAPEIS, textoDe } from './filtros.js';
import { contar, emLotes } from './rede-dados.js';

const diaBr = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const nomeDe = (p) => p.nome || 'Pessoa';

// ids de quem entra no filtro entre as diretas de uma pessoa
async function idsDoFiltro(ctx, filtro) {
  const primeira = await dados.pessoas_listar(ctx.acesso, filtro, 1);
  const ids = new Set(primeira.linhas.map((l) => l.id));
  const paginas = Math.ceil(primeira.total / (primeira.por_pagina || 50));
  await emLotes(Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => i + 2), async (n) => { for (const l of (await dados.pessoas_listar(ctx.acesso, filtro, n)).linhas) ids.add(l.id); });
  return ids;
}
// A própria pessoa do alto está no filtro? O banco não filtra por id: o filtro ganha a cidade, o papel, a situação e o
// dia de entrada dela, e a resposta curta diz se ela está lá.
async function estaNoFiltro(ctx, f, p) {
  const dia = diaBr(p.entrada_em);
  if ((f.municipio && f.municipio !== p.municipio_cod) || (f.papel && f.papel !== p.papel) || (f.situacao && f.situacao !== p.situacao)) return false;
  if ((f.entrada_de && dia < f.entrada_de) || (f.entrada_ate && dia > f.entrada_ate)) return false;
  return (await idsDoFiltro(ctx, { ...f, municipio: p.municipio_cod, papel: p.papel, situacao: p.situacao, entrada_de: dia, entrada_ate: dia })).has(p.id);
}

export async function visaoArvore(area, st, tela) {
  const { ctx } = tela;
  let vez = 0;

  async function montar(estado) {
    const meu = ++vez;
    const { sub_rede_de: aberta = null, ...f } = estado.filtro;
    const filtrada = Object.keys(f).length > 0;
    let r = await dados.rede_abrir(ctx.acesso, aberta);
    // rede inteira com pessoa ligada ao acesso: o banco abre nela; a árvore sobe até a fonte inicial dela
    const inteira = !aberta && ctx.tipo === 'total';
    if (inteira && r.pessoa && r.trilha?.length) { try { r = await dados.rede_abrir(ctx.acesso, r.trilha[0].id); } catch (e) { if (e.codigo !== 'fora_do_escopo') throw e; } }

    const contarRamo = async (p) => { // { rede, diretas } dentro do filtro
      if (!filtrada) return { rede: p.rede ?? 0, diretas: p.diretas ?? 0 };
      const rede = p.rede ? await contar(ctx, { ...f, sub_rede_de: p.id }) : 0;
      return { rede, diretas: rede && p.diretas ? await contar(ctx, { ...f, indicado_por: p.id }) : 0 };
    };
    /* os ramos de uma pessoa. total: quantas do filtro há abaixo dela. A soma dos ramos chega ao total: quando chega,
       os que faltam têm 0 e não gastam chamada. */
    async function ramos(diretas, pai, total) {
      if (!filtrada) return diretas.map((p) => ({ ...p, dentro: true, n: { rede: p.rede ?? 0, diretas: p.diretas ?? 0 } }));
      const dentro = pai ? await idsDoFiltro(ctx, { ...f, indicado_por: pai }) : new Set();
      if (!pai) await emLotes(diretas, async (p) => { if (await estaNoFiltro(ctx, f, p)) dentro.add(p.id); });
      let soma = diretas.filter((p) => dentro.has(p.id)).length;
      const n = new Map();
      await emLotes([...diretas].filter((p) => p.rede).sort((a, b) => b.rede - a.rede), async (p) => { const c = await contarRamo(p); n.set(p.id, c); soma += c.rede; }, { parar: () => soma >= total || meu !== vez });
      return diretas.map((p) => ({ ...p, dentro: dentro.has(p.id), n: n.get(p.id) || { rede: 0, diretas: 0 } })).filter((p) => p.dentro || p.n.rede);
    }

    const contagem = contar(ctx, estado.filtro);
    contagem.catch(() => {}); // quem espera por ela mostra o erro
    const caixa = html('<div class="arvore-caixa"></div>');
    let nos, total, maior, unica = null;
    if (inteira) {
      // as fontes iniciais; com pessoa ligada ao acesso, só a dela vem do banco
      const raizes = r.pessoa ? [{ ...r.pessoa, rede: r.numeros.rede, diretas: r.numeros.diretas }] : r.diretas || [];
      nos = await ramos(raizes, null, await contagem);
      total = nos.reduce((s, p) => s + p.n.rede + (p.dentro ? 1 : 0), 0);
      maior = Math.max(0, ...nos.map((p) => p.n.rede));
      if (nos.length === 1) unica = nos[0].id;
    } else {
      const n = filtrada ? await contarRamo({ ...r.pessoa, rede: r.numeros.rede, diretas: r.numeros.diretas }) : r.numeros;
      total = maior = n.rede;
      nos = await ramos(r.diretas || [], r.pessoa.id, n.rede);
      const migalhas = caminho(r, ctx, tela);
      if (migalhas) caixa.append(migalhas);
      caixa.append(cartaoDaPessoa(r, n, f, filtrada, tela));
    }
    const doTopo = await contagem;
    if (meu !== vez) return;

    if (nos.length) {
      const nota = html(`<p class="apoio arvore-nota"><span data-soma="${total}">Nesta árvore: <b>${esc(plural(total, 'pessoa', 'pessoas'))}</b>.</span> A faixa compara a rede de cada pessoa com a maior rede daqui, de ${esc(plural(maior, 'pessoa', 'pessoas'))}.${filtrada ? ' Nome apagado: a pessoa não está no filtro e não entra na conta.' : ''}</p>`);
      if (doTopo > total) nota.append(` Outras ${plural(doTopo - total, 'pessoa', 'pessoas')} não aparecem aqui: ${doTopo - total === 1 ? 'veio' : 'vieram'} de outra fonte inicial ou de fora da sua região.`);
      caixa.append(nota, lista(nos));
    } else {
      caixa.append(filtrada ? Estado.vazio({ titulo: 'Ninguém desta rede está nos filtros', texto: 'Tire um filtro ou limpe todos para ver a árvore inteira.', acao: { rotulo: 'Limpar filtros', aoClicar: tela.limpar } })
        : Estado.vazio({ titulo: 'Ninguém entrou por esta pessoa ainda', texto: 'Quando alguém entrar pelo link dela, aparece aqui.' }));
    }
    area.replaceChildren(html('<section class="secao" aria-label="Quem trouxe quem"></section>'));
    area.firstChild.append(caixa);
    if (unica) caixa.querySelector('.abrir-ramo')?.click();

    function lista(pessoas) {
      const ul = html('<ul class="arvore" role="list"></ul>');
      for (const p of pessoas) {
        const nome = nomeDe(p);
        const li = html(`<li><div class="no${p.dentro ? '' : ' fora'}">
          ${p.n.rede ? `<button type="button" class="abrir-ramo" aria-expanded="false" aria-label="Abrir quem ${esc(nome)} trouxe">${icone('ramo')}</button>` : '<span class="sem-ramo" aria-hidden="true"></span>'}
          ${avatar(p.id, p.nome)}<span class="no-quem"><button type="button" class="bt link descer">${esc(nome)}</button><span class="t-legenda">${esc(textoDe(PAPEIS, p.papel))}${p.dentro ? '' : ', fora do filtro'}</span></span>
          <span class="meta-barra" aria-hidden="true"><span></span></span>
          <span class="no-numeros"><button type="button" class="bt link" data-diretas ${p.n.diretas ? '' : 'disabled'}><b>${fNum.format(p.n.diretas)}</b> ${p.n.diretas === 1 ? 'direta' : 'diretas'}</button> · <button type="button" class="bt link" data-na-rede ${p.n.rede ? '' : 'disabled'}><b>${fNum.format(p.n.rede)}</b> na rede</button></span></div></li>`);
        encherFaixa(li.querySelector('.meta-barra span'), maior ? (p.n.rede / maior) * 100 : 0);
        li.querySelector('.descer').addEventListener('click', () => tela.ligar('sub_rede_de', p.id));
        li.querySelector('[data-diretas]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { ...f, indicado_por: p.id }, titulo: `Diretas de ${nome}`, origem: e.currentTarget }));
        li.querySelector('[data-na-rede]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { ...f, sub_rede_de: p.id }, titulo: `Rede de ${nome}`, origem: e.currentTarget }));
        li.querySelector('.abrir-ramo')?.addEventListener('click', (e) => abrirRamo(e.currentTarget, li, p));
        ul.append(li);
      }
      return ul;
    }
    async function abrirRamo(botao, li, p) {
      li.querySelector(':scope > ul, :scope > .esqueleto, :scope > .estado')?.remove();
      if (botao.getAttribute('aria-expanded') === 'true') { botao.setAttribute('aria-expanded', 'false'); return; }
      botao.setAttribute('aria-expanded', 'true');
      const espera = Estado.carregando('lista');
      li.append(espera);
      const abrir = async () => { espera.replaceWith(lista(await ramos((await dados.rede_abrir(ctx.acesso, p.id)).diretas || [], p.id, p.n.rede))); };
      try { await abrir(); } catch (e) { espera.replaceWith(Estado.erro({ texto: e.message, tentar: () => { botao.setAttribute('aria-expanded', 'false'); abrirRamo(botao, li, p); } })); }
    }
  }

  await montar(st);
  return async (novo) => {
    const meu = vez + 1;
    area.replaceChildren(Estado.carregando('lista'));
    const tentar = () => montar(novo).catch((e) => { if (e.codigo !== 'sessao_invalida' && vez === meu) area.replaceChildren(Estado.erro({ texto: e.message, tentar: () => { area.replaceChildren(Estado.carregando('lista')); tentar(); } })); });
    await tentar();
  };
}

// caminho clicável: da rede inteira até a pessoa aberta
function caminho(r, ctx, tela) {
  const nav = html('<nav class="caminho" aria-label="Caminho na rede"><ol></ol></nav>');
  const passo = (texto, id, atual = false) => {
    const li = html(atual ? `<li aria-current="page"><b>${esc(texto)}</b></li>` : `<li><button type="button" class="bt link">${esc(texto)}</button></li>`);
    li.querySelector('button')?.addEventListener('click', () => tela.ligar('sub_rede_de', id));
    nav.firstChild.append(li);
  };
  if (ctx.tipo === 'total') passo('Toda a rede', '');
  // para a Liderança, o primeiro passo é ela mesma: a rede sem pessoa aberta
  (r.trilha || []).forEach((a, i) => passo(a.nome || `Nível ${a.nivel}`, ctx.tipo === 'lideranca' && i === 0 ? '' : a.id));
  passo(nomeDe(r.pessoa), null, true);
  // só o nome da pessoa aberta repetiria o título do cartão logo abaixo
  return nav.firstChild.children.length > 1 ? nav : null;
}

// a pessoa aberta, com os números da rede dela; cada um abre a lista que soma o mesmo valor
function cartaoDaPessoa(r, n, f, filtrada, tela) {
  const { ctx } = tela, p = r.pessoa, nome = nomeDe(p);
  const numero = (rotulo, valor, filtro, titulo) => {
    const d = html(`<div><dt>${esc(rotulo)}</dt><dd>${filtro && valor ? `<button type="button" class="bt link">${fNum.format(valor)}</button>` : fNum.format(valor ?? 0)}</dd></div>`);
    d.querySelector('button')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro, titulo, origem: e.currentTarget }));
    return d;
  };
  const cartao = html(`<div class="cartao no-aberto"><div class="cab">${avatar(p.id, p.nome)}<span><b>${esc(nome)}</b><span class="apoio">${esc(textoDe(PAPEIS, p.papel))}${p.municipio ? `. ${esc(p.municipio)} - ${esc(p.uf)}` : ''}</span></span></div><dl class="mini-numeros"></dl></div>`);
  cartao.querySelector('dl').append(numero('Pessoas diretas', n.diretas, { ...f, indicado_por: p.id }, `Diretas de ${nome}`), numero('Pessoas na rede', n.rede, { ...f, sub_rede_de: p.id }, `Rede de ${nome}`),
    // com filtro, o banco não dá estes 2 dentro dele: ficam fora, em vez de mostrar outra conta
    ...(filtrada ? [] : [numero('Pessoas que entraram em 7 dias', n.novos_7d, { sub_rede_de: p.id, chave: 'novos_7d' }, `Rede de ${nome}: entradas em 7 dias`), numero('Municípios da rede', n.cidades)]));
  const ficha = html('<button type="button" class="bt sec">Abrir a ficha</button>');
  ficha.addEventListener('click', () => abrirFicha({ ctx, id: p.id, origem: ficha, aoMudar: tela.mudou }));
  cartao.append(ficha);
  return cartao;
}
