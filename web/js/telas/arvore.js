/* web/js/telas/arvore.js
   Visão Quem trouxe quem da tela Rede: a árvore de rede_abrir, com os mesmos filtros da Lista.
   A pessoa aberta é o filtro "Rede de". Sem ela, a árvore mostra a rede inteira; para a Liderança, a rede dela.
   rede_abrir não aceita filtro. Com outro filtro ligado, os ramos vêm de rede_abrir e cada número vem de pessoas_listar,
   com o mesmo filtro: na rede (sub_rede_de) e diretas (indicado_por). Ramo sem ninguém do filtro não aparece. Nome
   apagado é de quem não está no filtro: só liga os outros e não entra na conta.
   Custo: só o ramo aberto pede dados, em lotes de até LOTE pessoas e TETO chamadas, 4 ao mesmo tempo. O resto vem em
   "Carregar mais".
   A faixa compara a rede de cada pessoa com a maior da árvore. */
import dados from '../dados.js';
import { fNum, diaDe, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { encherFaixa } from '../efeitos.js';
import { Estado } from '../componentes/estado.js';
import { icone } from '../componentes/icones.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { abrirFicha } from './ficha.js';
import { avatar } from './lista-pessoas.js';
import { PAPEIS } from './filtros.js';
import { contar, emLotes } from './rede-dados.js';

const LOTE = 30, TETO = 40;
// foraDaConta: a pessoa que é a própria candidatura, quando o banco não a conta na rede
export const somaDe = (nos) => nos.reduce((s, p) => s + p.n.rede + (p.dentro && !p.foraDaConta ? 1 : 0), 0);
const maiorDe = (nos) => Math.max(0, ...nos.map((p) => p.n.rede));
const nomeOuPessoa = (p) => p.nome || 'Pessoa';

// ids de quem entra no filtro, com o total. Acima de limite páginas, só o total: quem chama confere pessoa a pessoa
async function idsDoFiltro(ctx, filtro, limite = Infinity) {
  const primeira = await dados.pessoas_listar(ctx.acesso, filtro, 1);
  const ids = new Set(primeira.linhas.map((l) => l.id));
  ids.total = primeira.total;
  const paginas = Math.ceil(primeira.total / (primeira.por_pagina || 50));
  ids.completo = paginas <= limite;
  if (!ids.completo) return ids;
  await emLotes(Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => i + 2), async (n) => { for (const l of (await dados.pessoas_listar(ctx.acesso, filtro, n)).linhas) ids.add(l.id); });
  return ids;
}
// A própria pessoa do alto está no filtro? O banco não filtra por id: o filtro ganha a cidade, o papel, a situação e o
// dia de entrada dela, e a resposta curta diz se ela está lá.
async function estaNoFiltro(ctx, f, p) {
  const dia = diaDe(p.entrada_em);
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
      // rede só de diretas: a mesma conta, sem outra chamada
      return { rede, diretas: p.rede === p.diretas ? rede : rede && p.diretas ? await contar(ctx, { ...f, indicado_por: p.id }) : 0 };
    };
    /* os ramos de uma pessoa, em lotes. total: quantas do filtro há abaixo dela. A soma dos ramos chega ao total: quando
       chega, os que faltam têm 0 e não gastam chamada. proximo() devolve o lote; faltam() diz quantas diretas faltam conferir. */
    async function ramos(diretas, pai, total) {
      let fila = [...diretas], soma = 0, ids = null;
      if (filtrada && pai) { ids = await idsDoFiltro(ctx, { ...f, indicado_por: pai }, TETO / 4); soma = ids.total; }
      const conhece = !filtrada || !!ids?.completo;
      const acabou = () => soma >= total && (conhece || !pai);
      const tirarVazias = () => { // sem chamada: quem não está no filtro e não tem rede, ou não tem mais o que somar
        if (filtrada && conhece) fila = fila.filter((p) => ids.has(p.id) || (p.rede && soma < total));
        else if (filtrada && acabou()) fila = [];
      };
      async function proximo() {
        const lote = [];
        let gastas = 0;
        tirarVazias();
        while (fila.length && lote.length < LOTE && gastas < TETO && meu === vez) {
          const parte = fila.splice(0, LOTE - lote.length);
          if (filtrada) {
            const feitas = new Map();
            await emLotes(parte, async (p) => {
              const dentro = conhece ? ids.has(p.id) : (gastas++, await estaNoFiltro(ctx, pai ? { ...f, indicado_por: pai } : f, p));
              if (dentro && !pai) soma++;
              let n = { rede: 0, diretas: 0 };
              if (p.rede && soma < total) { gastas += p.rede === p.diretas ? 1 : 2; n = await contarRamo(p); soma += n.rede; }
              feitas.set(p.id, { ...p, dentro, n });
            }, { parar: () => gastas >= TETO || meu !== vez });
            fila.unshift(...parte.filter((p) => !feitas.has(p.id)));
            lote.push(...parte.map((p) => feitas.get(p.id)).filter((p) => p && (p.dentro || p.n.rede)));
          } else lote.push(...parte.map((p) => ({ ...p, dentro: true, n: { rede: p.rede ?? 0, diretas: p.diretas ?? 0 } })));
          tirarVazias();
        }
        return lote;
      }
      return { nos: await proximo(), proximo, faltam: () => fila.length };
    }

    // a candidatura aparece na árvore, mas o banco pode não contá-la: 1 pergunta, só quando ela está à vista
    const marcarCandidatura = async (nos) => {
      const dela = filtrada ? [] : nos.filter((p) => p.papel === 'candidato');
      if (dela.length && !(await contar(ctx, { papel: 'candidato' }))) dela.forEach((p) => { p.foraDaConta = true; });
    };
    const contagem = contar(ctx, estado.filtro);
    contagem.catch(() => {}); // quem espera por ela mostra o erro
    const caixa = html('<div class="arvore-caixa"></div>');
    let ramo, total, maior, unica = null;
    const faixas = [];
    if (inteira) {
      // as fontes iniciais; com pessoa ligada ao acesso, só a dela vem do banco
      const raizes = r.pessoa ? [{ ...r.pessoa, rede: r.numeros.rede, diretas: r.numeros.diretas }] : r.diretas || [];
      ramo = await ramos(raizes, null, await contagem);
      await marcarCandidatura(ramo.nos);
      total = somaDe(ramo.nos);
      maior = maiorDe(ramo.nos);
      if (ramo.nos.length === 1 && !ramo.faltam()) unica = ramo.nos[0].id;
    } else {
      const n = filtrada ? await contarRamo({ ...r.pessoa, rede: r.numeros.rede, diretas: r.numeros.diretas }) : r.numeros;
      total = maior = n.rede;
      ramo = await ramos(r.diretas || [], r.pessoa.id, n.rede);
      const migalhas = caminho(r, ctx, tela);
      if (migalhas) caixa.append(migalhas);
      caixa.append(cartaoDaPessoa(r, n, f, filtrada, tela));
    }
    const doTopo = await contagem;
    if (meu !== vez) return;

    if (ramo.nos.length || ramo.faltam()) {
      const nota = html('<p class="apoio arvore-nota"></p>');
      const escrever = () => {
        const parcial = inteira && ramo.faltam() > 0;
        nota.innerHTML = `<span data-soma="${total}">Nesta árvore${parcial ? ', até aqui' : ''}: <b>${esc(plural(total, 'pessoa', 'pessoas'))}</b>.</span> A faixa compara a rede de cada pessoa com a maior rede daqui, de ${esc(plural(maior, 'pessoa', 'pessoas'))}.${filtrada ? ' Nome apagado: a pessoa não está no filtro e não entra na conta.' : ''}`;
        if (doTopo > total && !parcial) nota.append(` Outras ${plural(doTopo - total, 'pessoa', 'pessoas')} não aparecem aqui: ${doTopo - total === 1 ? 'veio' : 'vieram'} de outra fonte inicial ou de fora da sua região.`);
      };
      escrever();
      caixa.append(nota, lista(ramo, async (novos) => {
        if (!inteira) return;
        await marcarCandidatura(novos);
        total += somaDe(novos);
        maior = Math.max(maior, maiorDe(novos));
        faixas.forEach(([el, n]) => encherFaixa(el, maior ? (n / maior) * 100 : 0));
        escrever();
      }));
    } else {
      caixa.append(filtrada ? Estado.vazio({ titulo: 'Ninguém desta rede está nos filtros', texto: 'Tire um filtro ou limpe todos para ver a árvore inteira.', acao: { rotulo: 'Limpar filtros', aoClicar: tela.limpar } })
        : Estado.vazio({ titulo: 'Ninguém entrou por esta pessoa ainda', texto: 'Quando alguém entrar pelo link dela, aparece aqui.' }));
    }
    area.replaceChildren(html('<section class="secao" aria-label="Quem trouxe quem"></section>'));
    area.firstChild.append(caixa);
    if (unica) caixa.querySelector('.abrir-ramo')?.click();

    // a lista de um ramo, com "Carregar mais" quando o lote não trouxe todas. aoCrescer(novos): o alto da árvore refaz a conta
    function lista(ramo, aoCrescer = null) {
      const ul = html('<ul class="arvore" role="list"></ul>');
      encher(ul, ramo.nos);
      const mais = html('<li class="arvore-mais"><button type="button" class="bt sec" data-mais>Carregar mais</button><span class="t-legenda" aria-live="polite"></span></li>');
      const botao = mais.firstElementChild, aviso = mais.lastElementChild;
      const dizer = () => { aviso.textContent = `${ramo.faltam() === 1 ? 'Falta' : 'Faltam'} conferir ${plural(ramo.faltam(), 'pessoa direta', 'pessoas diretas')}.`; };
      if (ramo.faltam()) { dizer(); ul.append(mais); }
      botao.addEventListener('click', async () => {
        botao.disabled = true;
        aviso.textContent = 'Carregando.';
        try {
          const novos = await ramo.proximo();
          if (meu !== vez) return;
          const primeiro = encher(ul, novos, mais);
          aoCrescer?.(novos);
          if (ramo.faltam()) dizer(); else { mais.remove(); (primeiro?.querySelector('.descer') || ul.querySelector('.descer'))?.focus(); }
        } catch (e) { aviso.textContent = `Não foi possível carregar. ${e.message}`; }
        botao.disabled = false;
      });
      return ul;
    }
    function encher(ul, pessoas, antesDe = null) {
      let primeiro = null;
      for (const p of pessoas) {
        const nome = nomeOuPessoa(p);
        const li = html(`<li><div class="no${p.dentro ? '' : ' fora'}">
          ${p.n.rede ? `<button type="button" class="abrir-ramo" aria-expanded="false" aria-label="Abrir quem ${esc(nome)} trouxe">${icone('ramo')}</button>` : '<span class="sem-ramo" aria-hidden="true"></span>'}
          ${avatar(p.id, p.nome)}<span class="no-quem"><button type="button" class="bt link descer">${esc(nome)}</button><span class="t-legenda">${esc(nomeDe(PAPEIS, p.papel))}${p.dentro ? '' : ', fora do filtro'}</span></span>
          <span class="meta-barra" aria-hidden="true"><span></span></span>
          <span class="no-numeros"><button type="button" class="bt link" data-diretas ${p.n.diretas ? '' : 'disabled'}><b>${fNum(p.n.diretas)}</b> ${p.n.diretas === 1 ? 'direta' : 'diretas'}</button> · <button type="button" class="bt link" data-na-rede ${p.n.rede ? '' : 'disabled'}><b>${fNum(p.n.rede)}</b> na rede</button></span></div></li>`);
        const faixa = li.querySelector('.meta-barra span');
        faixas.push([faixa, p.n.rede]);
        encherFaixa(faixa, maior ? (p.n.rede / maior) * 100 : 0);
        li.querySelector('.descer').addEventListener('click', () => tela.ligar('sub_rede_de', p.id));
        li.querySelector('[data-diretas]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { ...f, indicado_por: p.id }, titulo: `Diretas de ${nome}`, origem: e.currentTarget }));
        li.querySelector('[data-na-rede]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { ...f, sub_rede_de: p.id }, titulo: `Rede de ${nome}`, origem: e.currentTarget }));
        li.querySelector('.abrir-ramo')?.addEventListener('click', (e) => abrirRamo(e.currentTarget, li, p));
        ul.insertBefore(li, antesDe);
        primeiro ??= li;
      }
      return primeiro;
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
  passo(nomeOuPessoa(r.pessoa), null, true);
  // só o nome da pessoa aberta repetiria o título do cartão logo abaixo
  return nav.firstChild.children.length > 1 ? nav : null;
}

// a pessoa aberta, com os números da rede dela; cada um abre a lista que soma o mesmo valor
function cartaoDaPessoa(r, n, f, filtrada, tela) {
  const { ctx } = tela, p = r.pessoa, nome = nomeOuPessoa(p);
  const numero = (rotulo, valor, filtro, titulo) => {
    const d = html(`<div><dt>${esc(rotulo)}</dt><dd>${filtro && valor ? `<button type="button" class="bt link">${fNum(valor)}</button>` : fNum(valor ?? 0)}</dd></div>`);
    d.querySelector('button')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro, titulo, origem: e.currentTarget }));
    return d;
  };
  const cartao = html(`<div class="cartao no-aberto"><div class="cab">${avatar(p.id, p.nome)}<span><b>${esc(nome)}</b><span class="apoio">${esc(nomeDe(PAPEIS, p.papel))}${p.municipio ? `. ${esc(p.municipio)} - ${esc(p.uf)}` : ''}</span></span></div><dl class="mini-numeros"></dl></div>`);
  cartao.querySelector('dl').append(numero('Pessoas diretas', n.diretas, { ...f, indicado_por: p.id }, `Diretas de ${nome}`), numero('Pessoas na rede', n.rede, { ...f, sub_rede_de: p.id }, `Rede de ${nome}`),
    // com filtro, o banco não dá estes 2 dentro dele: ficam fora, em vez de mostrar outra conta
    ...(filtrada ? [] : [numero('Pessoas que entraram em 7 dias', n.novos_7d, { sub_rede_de: p.id, chave: 'novos_7d' }, `Rede de ${nome}: entradas em 7 dias`), numero('Municípios da rede', n.cidades)]));
  const ficha = html('<button type="button" class="bt sec">Abrir a ficha</button>');
  ficha.addEventListener('click', () => abrirFicha({ ctx, id: p.id, origem: ficha, aoMudar: tela.mudou }));
  cartao.append(ficha);
  return cartao;
}
