/* web/js/telas/arvore.js
   Visão Quem trouxe quem da tela Rede: a árvore de rede_abrir, com os mesmos filtros da Lista.
   A pessoa aberta é o filtro "Rede de". Sem ela, a árvore mostra as fontes iniciais; quem só vê a própria rede abre nela.
   O filtro vai inteiro para o banco, em 1 chamada por ramo aberto: ramo sem ninguém do filtro não vem. Nome apagado é de
   quem não está no filtro: só liga os outros e não entra na conta.
   Quem veio por pessoa de fora da área, ou por quem saiu da rede, não tem quem o trouxe à vista: fica num grupo no alto do
   ramo (rede_de_fora), sem dizer quem está fora. Ramos + grupo = total. O banco com menos de 66 migrações não tem a função:
   a árvore diz quantas pessoas são e que a Lista mostra todas.
   Ramo com muitas pessoas desenha LOTE de cada vez, com "Carregar mais". A faixa compara a rede de cada pessoa com a
   maior da árvore. */
import dados from '../dados.js';
import { fNum, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { encherFaixa } from '../efeitos.js';
import { avisar } from '../componentes/aviso.js';
import { Estado } from '../componentes/estado.js';
import { icone } from '../componentes/icones.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { abrirFicha } from './ficha.js';
import { avatar } from './lista-pessoas.js';
import { PAPEIS } from './filtros.js';
import { metricas } from './rede-dados.js';

const LOTE = 30;
const nomeOuPessoa = (p) => p.nome || 'Pessoa';
// o nome do grupo sai do que o banco contou: total de pessoas e, delas, quantas vieram por quem saiu da rede
function nomeDoGrupo({ total, sairam }) {
  const uma = total === 1, trazidas = uma ? 'Trazida' : 'Trazidas', fora = uma ? 'pessoa de fora da sua área' : 'pessoas de fora da sua área';
  return `${trazidas} por ${sairam === total ? 'quem saiu da rede' : sairam ? `${fora} ou por quem saiu da rede` : fora}`;
}
const avisoDeFora = (n) => `${n === 1 ? 'Outra' : 'Outras'} ${plural(n, 'pessoa', 'pessoas')} não ${n === 1 ? 'aparece' : 'aparecem'} aqui: ${n === 1 ? 'veio' : 'vieram'} por alguém de fora da sua área. A Lista mostra todas.`;

export async function visaoArvore(area, st, tela) {
  const { ctx } = tela;
  let vez = 0;

  // { de, r: a 1ª página, maior }, ou null quando ninguém veio por pessoa de fora ou o banco ainda não tem a função
  async function grupoDeFora(ramo, de, f) {
    if (!ramo.fora) return null;
    try { const r = await dados.rede_de_fora(ctx.acesso, de, f); return { de, r, maior: r.maior }; } catch (e) { if (e.codigo === 'funcao_ausente') return null; throw e; }
  }

  async function montar(estado) {
    const meu = ++vez;
    const { sub_rede_de: aberta = null, ...f } = estado.filtro;
    const filtrada = Object.keys(f).length > 0;
    const [r, numeros] = await Promise.all([dados.rede_abrir(ctx.acesso, aberta, f, true), metricas()]);
    const grupo = await grupoDeFora(r, aberta, f);
    if (meu !== vez) return;
    tela.chegou(r.total, estado.filtro);
    // o banco conta quem está no filtro abaixo de cada pessoa; a candidatura aparece na árvore e não entra na conta
    const maior = r.pessoa ? r.total : Math.max(0, grupo?.maior || 0, ...r.diretas.map((p) => p.rede));
    const aqui = grupo ? r.total : r.total - r.fora;
    const caixa = html('<div class="arvore-caixa"></div>');
    if (r.pessoa) {
      const migalhas = caminho(r, aberta, tela);
      if (migalhas) caixa.append(migalhas);
      caixa.append(cartaoDaPessoa(r, f, filtrada, numeros, tela));
    }
    if (r.diretas.length || grupo) {
      const nota = html(`<p class="apoio arvore-nota"><span data-soma="${aqui}">Nesta árvore: <b>${esc(plural(aqui, 'pessoa', 'pessoas'))}</b>.</span> A faixa compara a rede de cada pessoa com a maior rede daqui, de ${esc(plural(maior, 'pessoa', 'pessoas'))}.${filtrada ? ' Nome apagado: a pessoa não está no filtro e não entra na conta.' : ''}</p>`);
      if (r.fora && !grupo) nota.append(` ${avisoDeFora(r.fora)}`);
      caixa.append(nota, lista(r.diretas, grupo));
    } else if (r.fora) {
      caixa.append(Estado.vazio({ titulo: `${plural(r.fora, 'pessoa', 'pessoas')} fora da árvore`, texto: `${r.fora === 1 ? 'Veio' : 'Vieram'} por alguém de fora da sua área. A Lista mostra todas.` }));
    } else {
      caixa.append(filtrada ? Estado.vazio({ titulo: 'Ninguém desta rede está nos filtros', texto: 'Tire um filtro ou limpe todos para ver a árvore inteira.', acao: { rotulo: 'Limpar filtros', aoClicar: tela.limpar } })
        : Estado.vazio({ titulo: 'Ninguém entrou por esta pessoa ainda', texto: 'Quando alguém entrar pelo link dela, aparece aqui.' }));
    }
    area.replaceChildren(html('<section class="secao" aria-label="Quem trouxe quem"></section>'));
    area.firstChild.append(caixa);
    // 1 fonte inicial só, ou só o grupo: já abre
    if (r.diretas.length ? !r.pessoa && r.diretas.length === 1 : grupo) caixa.querySelector(r.diretas.length ? '.no:not(.grupo) .abrir-ramo' : '.abrir-ramo')?.click();

    // grupo: quem veio por pessoa de fora, no alto. pedirMais: a próxima página do banco, quando a lista não veio inteira
    function lista(pessoas, grupo = null, { total = pessoas.length, pedirMais = null } = {}) {
      const ul = html('<ul class="arvore" role="list"></ul>');
      if (grupo) ul.append(noDoGrupo(grupo));
      const mais = html('<li class="arvore-mais"><button type="button" class="bt sec" data-mais>Carregar mais</button><span class="t-legenda" aria-live="polite"></span></li>');
      let postas = 0;
      const encher = () => {
        const novas = pessoas.slice(postas, postas + LOTE).map(no);
        postas += novas.length;
        ul.append(...novas);
        const faltam = total - postas;
        if (faltam) { mais.lastElementChild.textContent = `${faltam === 1 ? 'Falta' : 'Faltam'} ${pedirMais ? plural(faltam, 'pessoa', 'pessoas') : plural(faltam, 'pessoa direta', 'pessoas diretas')}.`; ul.append(mais); } else mais.remove();
        return novas[0];
      };
      mais.firstElementChild.addEventListener('click', async ({ currentTarget: b }) => {
        if (pedirMais && postas + LOTE > pessoas.length && pessoas.length < total) {
          b.disabled = true;
          try { pessoas = [...pessoas, ...await pedirMais()]; } catch (e) { avisar(`Não foi possível carregar. ${e.message}`, { tempo: 20000, acao: { rotulo: 'Tentar de novo', aoClicar: () => b.click() } }); return; } finally { b.disabled = false; }
        }
        encher().querySelector('.descer').focus();
      });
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
    function noDoGrupo({ de, r: g }) {
      const nome = nomeDoGrupo(g);
      const li = html(`<li><div class="no grupo"><button type="button" class="abrir-ramo" aria-expanded="false" aria-label="Abrir: ${esc(nome)}">${icone('ramo')}</button>
          <span class="no-quem"><b>${esc(nome)}</b></span><span class="no-numeros" data-grupo="${g.total}"><b>${fNum(g.total)}</b> ${g.total === 1 ? 'pessoa' : 'pessoas'}</span></div></li>`);
      li.querySelector('.abrir-ramo').addEventListener('click', ({ currentTarget: b }) => {
        const abrir = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', String(abrir));
        if (!abrir) { li.lastElementChild.remove(); return; }
        let pagina = 1;
        li.append(lista(g.linhas, null, { total: g.ramos, pedirMais: async () => { const l = (await dados.rede_de_fora(ctx.acesso, de, f, pagina + 1)).linhas; pagina++; return l; } }));
      });
      return li;
    }
    async function abrirRamo(botao, li, p) {
      li.querySelector(':scope > ul, :scope > .esqueleto, :scope > .estado')?.remove();
      if (botao.getAttribute('aria-expanded') === 'true') { botao.setAttribute('aria-expanded', 'false'); return; }
      botao.setAttribute('aria-expanded', 'true');
      const espera = Estado.carregando('lista');
      li.append(espera);
      try {
        const ramo = await dados.rede_abrir(ctx.acesso, p.id, f), doRamo = await grupoDeFora(ramo, p.id, f), ul = lista(ramo.diretas, doRamo);
        if (ramo.fora && !doRamo) ul.prepend(html(`<li class="apoio">${esc(avisoDeFora(ramo.fora))}</li>`));
        espera.replaceWith(ul);
        if (doRamo && !ramo.diretas.length) ul.querySelector('.abrir-ramo').click();
      } catch (e) { espera.replaceWith(Estado.falha(e, () => { botao.setAttribute('aria-expanded', 'false'); abrirRamo(botao, li, p); }, 'quem trouxe quem')); }
    }
  }

  await montar(st);
  return async (novo) => {
    const meu = vez + 1;
    area.replaceChildren(Estado.carregando('lista'));
    const tentar = () => montar(novo).catch((e) => { if (e.codigo !== 'sessao_invalida' && vez === meu) { tela.semTotal(e); area.replaceChildren(Estado.falha(e, () => { area.replaceChildren(Estado.carregando('lista')); tentar(); }, 'quem trouxe quem')); } });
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
