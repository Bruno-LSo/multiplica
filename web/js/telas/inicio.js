/* web/js/telas/inicio.js
   Tela Hoje, com a saída de inicio(acesso). O cartão da rede (total, meta, quanto falta e a previsão), o que fazer
   agora (até 3, com o prazo), todos os números que o banco manda, entradas por dia, quem entrou agora e as fontes que
   mais cresceram. Todo número é botão e abre a lista que soma o número, com o mesmo total.
   Liderança: a mesma tela, com o link dela no alto e só a rede dela.
   candidaturas (fim do arquivo): uma linha por candidatura da organização, com os números; nunca nomes de pessoas. */
import dados from '../dados.js';
import { ENDERECO_PUBLICO } from '../config.js';
import { esc, html, linkHtml, fNum, fDia, fDataHora, plural, anunciar, iniciais } from '../util.js';
import { parteDaMeta, fParte, previsaoDaMeta } from '../regras.js';
import { contar, desenharAnel, encherFaixa, crescerBarras, pulsar } from '../efeitos.js';
import { Numero } from '../componentes/numero.js';
import { Ajuda } from '../componentes/ajuda.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { qrSvg } from '../componentes/qr.js';
import { abrirListaPessoas, abrirNumero } from './abrir-lista.js';
import { abrirFicha } from './ficha.js';
import { linhaCandidatura } from '../apresentacao.js';
import { AJUDAS } from './ajudas.js';

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}
// na tela Hoje, a seção é o próprio cartão
function cartao(...args) { const s = secao(...args); s.classList.add('cartao'); return s; }

function grade(numeros, ctx, campanha = null) {
  const g = html('<div class="numeros"></div>');
  for (const n of numeros) g.append(Numero({ rotulo: n.rotulo, valor: n.valor, medida: n.medida, aoClicar: (b) => abrirNumero({ ctx, numero: n, origem: b, campanha }) }));
  return g;
}

/* ---------- a rede e a meta ---------- */
// o anel mostra a parte da meta; o desenho vem de efeitos.js e o número está escrito no meio
function anel(parte) {
  const a = html(`<div class="anel"><svg viewBox="0 0 208 208" aria-hidden="true"><defs><linearGradient id="anel-cor" x1="0" y1="0" x2="1" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs>
    <circle class="trilho" cx="104" cy="104" r="84"/><circle class="arco${parte ? '' : ' zero'}" cx="104" cy="104" r="84"/></svg><div class="anel-meio"><b data-parte="${parte}">${fParte(parte)}</b><span>da meta</span></div></div>`);
  desenharAnel(a.querySelector('.arco'), parte);
  return a;
}

function textoDaMeta(total, meta, entradas7) {
  const falta = meta - total;
  const p = previsaoDaMeta({ total, meta, entradas7 });
  const partes = [`Meta: ${plural(meta, 'pessoa', 'pessoas')}.`];
  if (p?.atingida) partes.push(falta < 0 ? `A rede passou da meta em ${plural(-falta, 'pessoa', 'pessoas')}.` : 'A rede chegou à meta.');
  else partes.push(`${falta === 1 ? 'Falta' : 'Faltam'} ${plural(falta, 'pessoa', 'pessoas')}.`);
  if (p?.dias) partes.push(`No ritmo dos últimos 7 dias, a rede chega à meta em ${plural(p.dias, 'dia', 'dias')}.`);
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
  num.append(Numero({ rotulo: rede.rotulo, valor: rede.valor, medida: rede.medida, descricao: meta ? `Meta: ${fNum.format(meta)}. ${fParte(parte)} da meta.` : '', grande: true, aoClicar: (b) => abrirNumero({ ctx, numero: rede, origem: b }) }));
  if (meta) {
    const a = anel(parte);
    contar(a.querySelector('b'), parte, { casas: 1, formatar: fParte });
    g.prepend(a);
    g.append(html(`<p class="rede-texto">${esc(textoDaMeta(rede.valor, meta, d.numeros.find((n) => n.chave === 'novos_7d')?.valor))}</p>`));
  }
  const acoes = html('<div class="acoes"></div>');
  const convida = ctx.casca.barra.includes('convites'), veRede = ctx.casca.barra.includes('rede');
  if (convida) acoes.append(html('<a class="bt" href="#/convites">Convidar pessoas</a>'));
  if (veRede) acoes.append(html('<a class="bt sec" href="#/rede">Ver a rede</a>'));
  // sem meta gravada: quem muda os ajustes grava daqui
  if (d.meta && !meta && ctx.casca.gestao.includes('ajustes')) {
    const b = html('<button type="button" class="bt sec">Gravar a meta</button>');
    b.addEventListener('click', async () => {
      try {
        const [{ janelaMeta }, campanha] = await Promise.all([import('./ajustes.js'), dados.campanha_abrir(ctx.acesso)]);
        janelaMeta({ ctx, campanha, alvo: 'campanha', origem: b, depois: recarregar });
      } catch (e) { avisar(`Não foi possível abrir a meta. ${e.message}`); }
    });
    acoes.append(b);
  }
  if (acoes.children.length) g.append(acoes);
  return s;
}

// o que fazer agora: o pedido de exclusão abre a visão Pedidos; o resto abre a lista da chave.
// O banco manda 1 texto; a segunda frase (o prazo) vai para a linha de baixo.
function fazerAgora(acoes, ctx) {
  const ul = html('<ul class="fazer"></ul>');
  for (const a of acoes.slice(0, 3)) {
    const pedido = a.chave === 'pedidos_abertos';
    const [, frase, resto] = a.texto.match(/^(.*?\.)\s+(.+)$/) || [null, a.texto, ''];
    const li = html(`<li${pedido ? ' class="urgente"' : ''}><span class="ponto" aria-hidden="true"></span><span class="txt"><b>${esc(frase)}</b>${resto ? `<span class="apoio">${esc(resto)}</span>` : ''}</span><button type="button" class="bt sec">${pedido ? 'Ver o pedido' : `Ver ${a.valor === 1 ? 'a pessoa' : `as ${fNum.format(a.valor)} pessoas`}`}</button></li>`);
    li.querySelector('button').addEventListener('click', (e) => {
      if (pedido) { location.hash = '#/rede?visao=lista&pedidos=1'; return; }
      abrirListaPessoas({ ctx, filtro: { chave: a.chave }, titulo: a.texto, origem: e.currentTarget });
    });
    ul.append(li);
  }
  return ul;
}

function ultimas(linhas, ctx) {
  const ul = html('<ul class="linhas-simples recentes"></ul>');
  linhas.forEach((l, i) => {
    const nome = l.nome || 'Pessoa';
    const li = html(`<li><span class="avatar c${(i % 5) + 1}" aria-hidden="true">${esc(iniciais(nome))}</span><span class="quem-l"><button type="button" class="linha-abrir">${esc(nome)}</button><span>${esc(l.municipio)} - ${esc(l.uf)}${l.indicado_por_nome ? `, por ${esc(l.indicado_por_nome)}` : ''}</span></span><span class="t-legenda">${esc(fDataHora.format(new Date(l.entrada_em)))}</span></li>`);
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
  const f = html(`<figure class="crescimento"><p class="dia-foco" aria-hidden="true"></p><div class="dias" aria-hidden="true">${dias.map((x, i) => `<span class="barra-dia${x.entradas ? '' : ' zero'}" data-i="${i}" style="--f:${(x.entradas / maior).toFixed(3)}" title="${esc(texto(x))}"></span>`).join('')}</div>
    <div class="eixo" aria-hidden="true"><span>${esc(dias.length ? fDia(dias[0].dia) : '')}</span><span>${esc(dias.length ? fDia(dias.at(-1).dia) : '')}</span></div>
    <figcaption>${esc(plural(total, 'entrada', 'entradas'))} em ${dias.length} dias.${pico.entradas ? ` Dia com mais entradas: ${esc(fDia(pico.dia))}, com ${fNum.format(pico.entradas)}.` : ''}</figcaption>
    ${comEntrada.length ? `<details class="dias-link"><summary>Ver os dias</summary><ul class="linhas-simples">${comEntrada.map((x) => `<li><span>${esc(fDia(x.dia))}</span><button type="button" class="bt link num-bt" data-dia="${esc(x.dia)}" aria-label="Ver ${esc(plural(x.entradas, 'pessoa que entrou', 'pessoas que entraram'))} em ${esc(fDia(x.dia))}">${esc(plural(x.entradas, 'entrada', 'entradas'))}</button></li>`).join('')}</ul></details>` : ''}</figure>`);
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
  crescerBarras(f, barras);
  return f;
}

// a faixa compara cada fonte com a que mais cresceu
function fontes(linhas, ctx) {
  const ul = html('<ul class="linhas-simples fontes"></ul>');
  const maior = Math.max(1, ...linhas.map((f) => f.novos_14d));
  linhas.forEach((f, i) => {
    const li = html(`<li><span class="quem-l"><b>${esc(f.nome || 'Fonte inicial')}</b><span>Fonte inicial</span></span><button type="button" class="bt sec">+${fNum.format(f.novos_14d)} em 14 dias</button><span class="meta-barra" aria-hidden="true"><span></span></span></li>`);
    li.querySelector('button').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: f.filtro, titulo: `Rede de ${f.nome || 'fonte inicial'}: entradas em 14 dias`, origem: e.currentTarget }));
    encherFaixa(li.querySelector('.meta-barra > span'), (f.novos_14d / maior) * 100, i * 80);
    ul.append(li);
  });
  return ul;
}

export function urlDoLink(slug) {
  return `${(ENDERECO_PUBLICO || location.origin + location.pathname.replace(/[^/]*$/, '')).replace(/\/$/, '')}/${slug}`;
}

// cartão do link pessoal: copiar, WhatsApp e QR. Usado na tela Hoje da Liderança e em Convites.
export function cartaoLink(slug) {
  const url = urlDoLink(slug);
  const c = html(`<div class="cartao link-lider"><p class="link-caixa">${linkHtml(url)}</p>
      <div class="acoes"><a class="bt" href="https://wa.me/?text=${encodeURIComponent(`Entre na rede pelo meu link: ${url}`)}" target="_blank" rel="noopener noreferrer">Mandar no WhatsApp</a>
      <button type="button" class="bt sec" data-copiar>Copiar link</button><button type="button" class="bt sec" data-qr>Mostrar QR</button></div></div>`);
  c.querySelector('[data-copiar]').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = 'Link copiado'; anunciar('Link copiado.'); } catch { b.textContent = 'Copie o link acima'; }
  });
  c.querySelector('[data-qr]').addEventListener('click', async (e) => {
    const j = abrirJanela({ titulo: 'QR do seu link', estreita: true, conteudo: '<div class="qr" aria-busy="true"></div>', origem: e.currentTarget });
    const q = j.corpo.querySelector('.qr');
    q.innerHTML = `${await qrSvg(url, `QR do link ${url}`)}<p class="t-legenda">Mostre o QR para quem está perto.</p>`;
    q.removeAttribute('aria-busy');
  });
  return c;
}

/* ---------- Hoje ---------- */
export async function telaHoje(alvo, ctx) {
  const d = await dados.inicio(ctx.acesso);
  const lider = ctx.tipo === 'lideranca';
  const recarregar = () => telaHoje(alvo, ctx).catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
  const partes = [html('<h1 class="so-leitor">Hoje</h1>')];
  if (lider && d.meu_link) partes.push(secao('Seu link de convite', AJUDAS.link, cartaoLink(d.meu_link)));

  const rede = d.numeros.find((n) => n.chave === 'rede_total');
  const topo = html('<div class="hoje-topo"></div>');
  if (rede) topo.append(cartaoDaRede(d, ctx, rede, recarregar));
  if (d.acoes?.length) topo.append(cartao('Fazer agora', AJUDAS.fazer, fazerAgora(d.acoes, ctx)));
  if (topo.children.length) partes.push(topo);
  partes.push(grade(d.numeros.filter((n) => n !== rede), ctx));

  const base = html('<div class="hoje-base"></div>');
  if (d.crescimento?.length) { const c = cartao('Entradas por dia', AJUDAS.crescimento, crescimento(d.crescimento, ctx)); c.classList.add('larga'); base.append(c); }
  if (d.ultimas?.length) base.append(quemEntrou(d.ultimas, ctx));
  if (d.fontes?.length) base.append(cartao('Fontes que mais cresceram', AJUDAS.fontes, fontes(d.fontes, ctx)));
  if (base.children.length) partes.push(base);
  alvo.replaceChildren(...partes);
}

/* ---------- Organização ---------- */
export async function candidaturas(alvo, ctx) {
  const d = await dados.organizacao_resumo(ctx.acesso);
  const nomeOrg = d.organizacao?.organizacao?.nome || ctx.nome;
  const lista = html('<div class="candidaturas"></div>');
  for (const c of d.candidaturas || []) {
    const a = c.apresentacao || {};
    const card = html(`<article class="cartao candidatura-linha"><div class="cab"><b>${esc(a.nome_urna || a.nome || 'Candidatura')}</b><span class="apoio">${esc(linhaCandidatura(a))}</span></div></article>`);
    card.append(grade(c.numeros || [], ctx, c.campanha_id));
    lista.append(card);
  }
  const corpo = (d.candidaturas || []).length ? lista : html('<p class="apoio">Nenhuma candidatura ligada a esta organização ainda.</p>');
  alvo.replaceChildren(html('<h1>Candidaturas</h1>'), html(`<p class="t-abertura">${esc(nomeOrg)}. Números de cada candidatura, sem nomes de pessoas.</p>`), secao('Números por candidatura', AJUDAS.candidaturas, corpo));
}
