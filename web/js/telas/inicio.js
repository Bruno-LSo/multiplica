/* web/js/telas/inicio.js
   Tela Hoje, com a saída de inicio(acesso). O cartão da rede (total, meta, quanto falta e a previsão), o que fazer
   agora (até 3, com o prazo), todos os números que o banco manda, entradas por dia, quem entrou agora e as fontes que
   mais cresceram. Todo número é botão e abre a lista que soma o número, com o mesmo total.
   Liderança: a mesma tela, com o link dela no alto e só a rede dela. */
import dados from '../dados.js';
import { fNum, fPercentual, fData, fDia, fDataHora, plural } from '../formato.js';
import { enderecoDoConvite } from '../config.js';
import { esc, html, linkHtml, iniciais, semMovimento } from '../util.js';
import { parteDaMeta, previsaoDaMeta } from '../regras.js';
import { contar, desenharAnel, encherFaixa, crescerBarras, pulsar } from '../efeitos.js';
import { Numero } from '../componentes/numero.js';
import { Ajuda } from '../componentes/ajuda.js';
import { icone } from '../componentes/icones.js';
import { avisar } from '../componentes/aviso.js';
import { lugarDoToque } from '../componentes/janela.js';
import { acoesDoLink } from '../componentes/acoes-link.js';
import { linhaCandidatura } from '../apresentacao.js';
import { AJUDAS } from './ajudas.js';
import { secao } from '../componentes/secao.js';
import { recarregador } from './recarregar.js';
import { fraseDoRitmo } from './ritmo.js';

// A lista do número e a ficha só servem depois de um toque: carregam 1 segundo depois da tela pronta, ou no próprio toque.
const ADIANTAR_MS = 1000;
const aoTocar = (carregar, nome) => (pedido) => {
  const naTela = lugarDoToque(pedido.origem);
  return carregar().then((m) => { if (naTela()) m[nome](pedido); }).catch((e) => { if (naTela()) avisar(`Não foi possível abrir. ${e.message}`); });
};
const modLista = () => import('./abrir-lista.js');
const modFicha = () => import('./ficha.js');
const abrirListaPessoas = aoTocar(modLista, 'abrirListaPessoas'), abrirNumero = aoTocar(modLista, 'abrirNumero'), abrirFicha = aoTocar(modFicha, 'abrirFicha');

// na tela Hoje, a seção é o próprio cartão
function cartao(...args) { const s = secao(...args); s.classList.add('cartao'); return s; }

function grade(numeros, ctx) {
  const g = html('<div class="numeros"></div>');
  for (const n of numeros) g.append(Numero({ rotulo: n.rotulo, valor: n.valor, medida: n.medida, aoClicar: (b) => abrirNumero({ ctx, numero: n, origem: b }) }));
  return g;
}

/* ---------- a rede e a meta ---------- */
// o anel mostra a parte da meta; o desenho vem de efeitos.js e o número está escrito no meio
function anel(parte) {
  const a = html(`<div class="anel"><svg viewBox="0 0 208 208" aria-hidden="true"><defs><linearGradient id="anel-cor" x1="0" y1="0" x2="1" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs>
    <circle class="trilho" cx="104" cy="104" r="84"/><circle class="arco${parte ? '' : ' zero'}" cx="104" cy="104" r="84"/></svg><div class="anel-meio"><b data-parte="${parte}">${fPercentual(parte)}</b><span>da meta</span></div></div>`);
  desenharAnel(a.querySelector('.arco'), parte);
  return a;
}

function textoDaMeta(total, m) {
  const { pessoas: meta, ate, entradas_7d: entradas7, dias_restantes: dias } = m;
  const falta = meta - total;
  const p = previsaoDaMeta({ total, meta, entradas7 });
  const partes = [`Meta: ${plural(meta, 'pessoa', 'pessoas')}${ate ? ` até ${fData(ate)}` : ''}.`];
  if (p?.atingida) partes.push(falta < 0 ? `A rede passou da meta em ${plural(-falta, 'pessoa', 'pessoas')}.` : 'A rede chegou à meta.');
  else partes.push(`${falta === 1 ? 'Falta' : 'Faltam'} ${plural(falta, 'pessoa', 'pessoas')}.`);
  const ritmo = fraseDoRitmo({ total, meta, entradas7, dias });
  if (ritmo) partes.push(ritmo);
  else if (p?.dias) partes.push(`No ritmo dos últimos 7 dias, a rede chega à meta em ${plural(p.dias, 'dia', 'dias')}.`);
  return partes.join(' ');
}

function cartaoDaRede(d, ctx, rede, recarregar) {
  const lider = ctx.tipo === 'lideranca';
  const c = d.candidatura || {};
  const lugar = linhaCandidatura({ cargo: c.cargo, municipio: c.municipio, ufs: c.ufs });
  const titulo = [`${lider ? 'Sua rede na candidatura de' : 'Rede de'} ${c.nome_urna || c.nome || ctx.nome}`, lugar].filter(Boolean).join(' · ');
  const meta = d.meta?.pessoas || null;
  const s = html(`<section class="cartao cartao-rede" aria-label="${lider ? 'Sua rede' : 'A rede'}"><div class="rede-grade${meta ? '' : ' sem-anel'}"><div class="rede-num"><div class="secao-topo"><h2 class="rotulo">${esc(titulo)}</h2></div></div></div></section>`);
  const g = s.firstElementChild, num = g.querySelector('.rede-num');
  num.firstElementChild.append(Ajuda(lider ? 'Sua rede' : 'A rede', lider ? AJUDAS.minhaRede : AJUDAS.rede));
  const parte = parteDaMeta(rede.valor, meta);
  num.append(Numero({ rotulo: rede.rotulo, valor: rede.valor, medida: rede.medida, descricao: meta ? `Meta: ${fNum(meta)}. ${fPercentual(parte)} da meta.` : '', grande: true, aoClicar: (b) => abrirNumero({ ctx, numero: rede, origem: b }) }));
  if (meta) {
    const a = anel(parte);
    contar(a.querySelector('b'), parte, { casas: 1, formatar: fPercentual });
    g.prepend(a);
    g.append(html(`<p class="rede-texto">${esc(textoDaMeta(rede.valor, { entradas_7d: d.numeros.find((n) => n.chave === 'novos_7d')?.valor, ...d.meta }))}</p>`));
  }
  const acoes = html('<div class="acoes"></div>');
  const convida = ctx.casca.barra.includes('convites'), veRede = ctx.casca.barra.includes('rede');
  if (convida) acoes.append(html('<a class="bt" href="#/convites">Convidar pessoas</a>'));
  if (veRede) acoes.append(html('<a class="bt sec" href="#/rede">Ver a rede</a>'));
  // sem meta gravada: quem muda os ajustes grava daqui
  if (d.meta && !meta && ctx.casca.gestao.includes('metas') && ctx.pode.ajustes) {
    const b = html('<button type="button" class="bt sec">Gravar a meta</button>');
    b.addEventListener('click', async () => {
      const naTela = lugarDoToque(b);
      try {
        const [{ janelaMeta }, campanha] = await Promise.all([import('./metas.js'), dados.campanha_abrir(ctx.acesso)]);
        if (naTela()) janelaMeta({ ctx, campanha, alvo: 'campanha', origem: b, depois: recarregar });
      } catch (e) { if (naTela()) avisar(`Não foi possível abrir a meta. ${e.message}`); }
    });
    acoes.append(b);
  }
  if (acoes.children.length) g.append(acoes);
  return s;
}

// o que fazer agora: os pedidos abrem a fila deles (os de acesso à equipe, a janela de aprovar); o resto abre a lista da chave.
// O banco manda 1 texto; a segunda frase (o prazo) vai para a linha de baixo.
// Chamar e dar boas-vindas pedem mensagem: a ação conta só quem autorizou, e a lista abre com o mesmo filtro.
// O banco com menos de 60 migrações conta todos e não manda o filtro: a tela conta de novo. Se a conta falha, a ação sai.
const PEDEM_MENSAGEM = {
  sem_contato: (n) => `Chame ${plural(n, 'pessoa', 'pessoas')} sem contato que ${n === 1 ? 'autorizou' : 'autorizaram'} mensagens.`,
  novos_7d: (n) => `Dê boas-vindas a ${plural(n, 'pessoa que entrou', 'pessoas que entraram')} em 7 dias e ${n === 1 ? 'autorizou' : 'autorizaram'} mensagens.`,
};
async function comAutorizacao(acoes, ctx) {
  const conferidas = await Promise.all(acoes.map(async (a) => {
    if (a.filtro || !PEDEM_MENSAGEM[a.chave]) return a;
    const filtro = { chave: a.chave, consentimento: 'mensagens' };
    try { const { total } = await dados.pessoas_listar(ctx.acesso, filtro, 1); return total && { ...a, filtro, valor: total, texto: PEDEM_MENSAGEM[a.chave](total) }; } catch { return null; }
  }));
  return conferidas.filter(Boolean);
}
const FILA = { pedidos_abertos: '#/rede?visao=lista&pedidos=1', pedidos_acesso: '#/equipe?pedidos=1' };
function fazerAgora(acoes, ctx) {
  const ul = html('<ul class="fazer"></ul>');
  for (const a of acoes.slice(0, 3)) {
    const pedido = a.chave === 'pedidos_abertos', um = a.valor === 1;
    const [, frase, resto] = a.texto.match(/^(.*?\.)\s+(.+)$/) || [null, a.texto, ''];
    const li = html(`<li${pedido ? ' class="urgente"' : ''}><span class="ponto" aria-hidden="true"></span><span class="txt"><b>${esc(frase)}</b>${resto ? `<span class="apoio">${esc(resto)}</span>` : ''}</span><button type="button" class="bt sec">${pedido ? (um ? 'Ver o pedido' : `Ver os ${fNum(a.valor)} pedidos`) : a.chave === 'pedidos_acesso' ? (um ? 'Abrir o pedido' : 'Abrir os pedidos') : `Ver ${um ? 'a pessoa' : `as ${fNum(a.valor)} pessoas`}`}</button></li>`);
    li.querySelector('button').addEventListener('click', (e) => {
      if (FILA[a.chave]) { location.hash = FILA[a.chave]; return; }
      abrirListaPessoas({ ctx, filtro: a.filtro || { chave: a.chave }, titulo: a.texto, origem: e.currentTarget });
    });
    ul.append(li);
  }
  return ul;
}

function ultimas(linhas, ctx) {
  const ul = html('<ul class="linhas-simples recentes"></ul>');
  linhas.forEach((l, i) => {
    const nome = l.nome || 'Pessoa';
    const li = html(`<li><span class="avatar c${(i % 5) + 1}" aria-hidden="true">${esc(iniciais(nome))}</span><button type="button" class="linha-abrir quem-l"><b>${esc(nome)}</b><span>${esc(l.municipio)} - ${esc(l.uf)}${l.indicado_por_nome ? `, por ${esc(l.indicado_por_nome)}` : ''}</span></button><span class="t-legenda">${esc(fDataHora(l.entrada_em))}</span></li>`);
    li.querySelector('button').addEventListener('click', (e) => abrirFicha({ ctx, id: l.id, origem: e.currentTarget }));
    ul.append(li);
  });
  return ul;
}
function quemEntrou(linhas, ctx) {
  const s = cartao('Quem entrou agora', AJUDAS.ultimas, ultimas(linhas, ctx));
  const ponto = html('<span class="ponto vivo" aria-hidden="true"></span>');
  s.querySelector('h2').prepend(ponto);
  pulsar(ponto);
  return s;
}

// entradas em 30 dias: figura com a soma e o dia com mais entradas. Cada dia abre a lista de quem entrou nele.
// A barra responde ao ponteiro (o dia em foco) e ao clique; o teclado e o leitor de tela usam "Ver os dias".
function crescimento(dias, ctx) {
  const maior = Math.max(1, ...dias.map((x) => x.entradas));
  const total = dias.reduce((s, x) => s + x.entradas, 0);
  const pico = dias.reduce((a, x) => (x.entradas > a.entradas ? x : a), dias[0] || { entradas: 0 });
  const comEntrada = dias.filter((x) => x.entradas).reverse();
  const texto = (x) => `${fDia(x.dia)}: ${plural(x.entradas, 'entrada', 'entradas')}`;
  const f = html(`<figure class="crescimento"><p class="dia-foco" aria-hidden="true"></p><div class="dias" aria-hidden="true">${dias.map((x, i) => `<span class="barra-dia${x.entradas ? '' : ' zero'}" data-i="${i}" style="--f:${Math.round((x.entradas / maior) * 1000) / 1000}" title="${esc(texto(x))}"></span>`).join('')}</div>
    <div class="eixo" aria-hidden="true"><span>${esc(dias.length ? fDia(dias[0].dia) : '')}</span><span>${esc(dias.length ? fDia(dias.at(-1).dia) : '')}</span></div>
    <figcaption>${total ? `<button type="button" class="bt link num-bt" data-soma-dias aria-label="Ver ${esc(plural(total, 'entrada', 'entradas'))} em ${dias.length} dias">${esc(plural(total, 'entrada', 'entradas'))}</button>` : '0 entradas'} em ${dias.length} dias.${pico.entradas ? ` Dia com mais entradas: ${esc(fDia(pico.dia))}, com ${esc(plural(pico.entradas, 'entrada', 'entradas'))}.` : ''}</figcaption>
    ${comEntrada.length ? `<details class="dias-link"><summary>Ver os dias</summary><ul class="linhas-simples">${comEntrada.map((x) => `<li><span>${esc(fDia(x.dia))}</span><button type="button" class="bt link num-bt" data-dia="${esc(x.dia)}" aria-label="Ver ${esc(plural(x.entradas, 'entrada', 'entradas'))} em ${esc(fDia(x.dia))}">${esc(plural(x.entradas, 'entrada', 'entradas'))}</button></li>`).join('')}</ul></details>` : ''}</figure>`);
  const barras = f.querySelectorAll('.barra-dia');
  const focar = (i) => { barras.forEach((b, k) => b.classList.toggle('foco', k === i)); f.querySelector('.dia-foco').textContent = dias[i] ? texto(dias[i]) : ''; };
  focar(dias.length - 1);
  const abrir = (dia, origem) => abrirListaPessoas({ ctx, filtro: { entrada_de: dia, entrada_ate: dia }, titulo: `Entradas em ${fDia(dia)}`, origem });
  const caixa = f.querySelector('.dias');
  caixa.addEventListener('pointerover', (e) => { const b = e.target.closest('.barra-dia'); if (b) focar(+b.dataset.i); });
  caixa.addEventListener('click', (e) => {
    const b = e.target.closest('.barra-dia');
    const x = b && dias[+b.dataset.i];
    if (x?.entradas) abrir(x.dia, b);
  });
  f.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.dia, b)));
  f.querySelector('[data-soma-dias]')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { entrada_de: dias[0].dia, entrada_ate: dias.at(-1).dia }, titulo: `Entradas em ${dias.length} dias`, origem: e.currentTarget }));
  crescerBarras(f, barras);
  return f;
}

// a faixa compara cada fonte com a que mais cresceu
function fontes(linhas, ctx) {
  const ul = html('<ul class="linhas-simples fontes"></ul>');
  const maior = Math.max(1, ...linhas.map((f) => f.novos_14d));
  linhas.forEach((f, i) => {
    const li = html(`<li><span class="quem-l"><b>${esc(f.nome || 'Fonte inicial')}</b><span>Fonte inicial</span></span><button type="button" class="bt sec">+${esc(plural(f.novos_14d, 'pessoa', 'pessoas'))} em 14 dias</button><span class="meta-barra" aria-hidden="true"><span></span></span></li>`);
    li.querySelector('button').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: f.filtro, titulo: `Rede de ${f.nome || 'fonte inicial'}: entradas em 14 dias`, origem: e.currentTarget }));
    encherFaixa(li.querySelector('.meta-barra > span'), (f.novos_14d / maior) * 100, i * 80);
    ul.append(li);
  });
  return ul;
}

// cartão do link pessoal, com WhatsApp, copiar e QR: o alto da tela Hoje da Liderança
function cartaoLink(slug) {
  const url = enderecoDoConvite(slug);
  const c = html(`<div class="cartao link-lider"><p class="link-caixa">${linkHtml(url)}</p><div class="acoes"></div></div>`);
  c.querySelector('.acoes').append(...acoesDoLink(url, { mensagem: 'Entre na rede pelo meu link:' }));
  return c;
}

// De 1366 px de largura para cima, o único lugar que escolhe o desenho da Hoje. Vale o 1º que cabe inteiro na altura do miolo:
// "quadro" (só a partir de 1920 px) ou "faixas". Se nenhum cabe, "partes": cartões inteiros em 2 alturas, com "Mais abaixo".
// Janela com menos de 600 px de altura rola, sem partes. O desenho de cada um está em app.css, em data-hoje.
function desenhoDaHoje(tela) {
  const miolo = tela.closest('.conteudo'), computador = matchMedia('(min-width: 1366px)'), larga = matchMedia('(min-width: 1920px)'), baixa = matchMedia('(max-height: 599.98px)');
  if (!miolo) return;
  const cabe = (desenho) => {
    if (tela.dataset.hoje !== desenho) tela.dataset.hoje = desenho;
    const s = getComputedStyle(miolo);
    return tela.offsetHeight <= miolo.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) + 1;
  };
  let largura = 0, altura = 0;
  // ao abrir, 1 medida só: outra no mesmo quadro atrasaria a entrada do anel e dos números
  const escolher = (abrindo) => {
    largura = miolo.clientWidth; altura = miolo.clientHeight;
    if (!computador.matches) { delete tela.dataset.hoje; return; }
    const z = miolo.style.getPropertyValue('--z'); // mede no tamanho normal; encher.js aumenta no quadro seguinte
    if (z !== '1') miolo.style.setProperty('--z', '1');
    const desenhos = larga.matches ? ['quadro', 'faixas'] : ['faixas'];
    if (!desenhos.some(cabe)) tela.dataset.hoje = baixa.matches ? desenhos[0] : 'faixas partes';
    // o aumento que já valia nesta tela só volta se ainda cabe: senão ela passaria da altura até o quadro seguinte
    if (abrindo || !(z > 1)) return;
    miolo.style.setProperty('--z', z);
    if (!cabe(tela.dataset.hoje)) miolo.style.setProperty('--z', '1');
  };
  tela.vigia?.disconnect(); // a tela desenhada de novo depois de gravar
  tela.vigia = new ResizeObserver(() => { if (!tela.isConnected) tela.vigia.disconnect(); else if (miolo.clientWidth !== largura || miolo.clientHeight !== altura) escolher(); });
  tela.vigia.observe(miolo);
  if (document.fonts?.status === 'loading') document.fonts.ready.then(() => { if (tela.isConnected) escolher(); });
  escolher(true);
}

// os cartões de baixo ficam inteiros na 2ª altura, e este botão diz o que há lá. Só aparece no desenho "partes"
function maisAbaixo(base) {
  const nomes = [...base.querySelectorAll('h2')].map((h) => h.textContent.trim().toLowerCase());
  const b = html(`<button type="button" class="bt sec hoje-mais">${icone('ramo')}<span>Mais abaixo: ${esc(nomes.join(', ').replace(/, ([^,]*)$/, ' e $1'))}</span></button>`);
  b.addEventListener('click', () => {
    const primeiro = base.firstElementChild;
    primeiro.tabIndex = -1;
    primeiro.focus({ preventScroll: true });
    primeiro.scrollIntoView({ block: 'start', behavior: semMovimento() ? 'auto' : 'smooth' });
  });
  return b;
}

/* ---------- Hoje ---------- */
export async function telaHoje(alvo, ctx) {
  const d = await dados.inicio(ctx.acesso);
  const lider = ctx.tipo === 'lideranca';
  const acoes = await comAutorizacao(d.acoes || [], ctx);
  const recarregar = recarregador(telaHoje, alvo, ctx);
  const partes = [html('<h1 class="so-leitor">Hoje</h1>')];
  if (lider && d.meu_link) partes.push(secao('Seu link de convite', AJUDAS.link, cartaoLink(d.meu_link)));

  const rede = d.numeros.find((n) => n.chave === 'rede_total');
  const topo = html('<div class="hoje-topo"></div>');
  if (rede) topo.append(cartaoDaRede(d, ctx, rede, recarregar));
  if (acoes.length) { const c = cartao('Fazer agora', AJUDAS.fazer, fazerAgora(acoes, ctx)); c.classList.add('da-acao'); topo.append(c); }
  if (topo.children.length) partes.push(topo);
  // os números secundários ficam num quadro só, todos à vista
  const outros = grade(d.numeros.filter((n) => n !== rede), ctx);
  outros.classList.add('faixa-numeros');
  outros.setAttribute('role', 'group');
  outros.setAttribute('aria-label', 'Mais números');
  if (outros.children.length) partes.push(outros);

  const base = html('<div class="hoje-base"></div>');
  if (d.crescimento?.length) { const c = cartao('Entradas por dia', AJUDAS.crescimento, crescimento(d.crescimento, ctx)); c.classList.add('larga'); base.append(c); }
  if (d.ultimas?.length) { const c = quemEntrou(d.ultimas, ctx); c.classList.add('de-quem'); base.append(c); }
  if (d.fontes?.length) { const c = cartao('Fontes que mais cresceram', AJUDAS.fontes, fontes(d.fontes, ctx)); c.classList.add('das-fontes'); base.append(c); }
  if (base.children.length) partes.push(maisAbaixo(base), base);
  alvo.replaceChildren(...partes);
  desenhoDaHoje(alvo);
  // sem rede agora: o toque tenta de novo e avisa
  setTimeout(() => Promise.all([modLista(), modFicha(), import('./rede-dados.js').then((m) => m.metricas())]).catch(() => {}), ADIANTAR_MS);
}

