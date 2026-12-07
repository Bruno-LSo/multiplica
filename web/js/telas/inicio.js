/* web/js/telas/inicio.js
   Tela Início de cada perfil, com a saída de inicio(acesso) e organizacao_resumo(acesso).
   O que fazer agora primeiro (até 3, com o pedido de exclusão e o prazo). Todo número é botão e abre a lista
   que soma o número, com o mesmo total. Acesso total: rede e meta, números, entradas em 30 dias, quem entrou
   agora, fontes que mais cresceram. Liderança: o link no alto, números da rede dela, quem entrou agora.
   Organização (Partido ou Frente): uma linha por candidatura, com os números; nunca nomes de pessoas. */
import dados from '../dados.js';
import { ENDERECO_PUBLICO } from '../config.js';
import { esc, html, linkHtml, fNum, fDia, fDataHora, plural, anunciar, semMovimento } from '../util.js';
import { Numero } from '../componentes/numero.js';
import { Ajuda } from '../componentes/ajuda.js';
import { abrirJanela } from '../componentes/janela.js';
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

function grade(numeros, ctx, campanha = null) {
  const g = html('<div class="numeros"></div>');
  for (const n of numeros) g.append(Numero({ rotulo: n.rotulo, valor: n.valor, medida: n.medida, aoClicar: (b) => abrirNumero({ ctx, numero: n, origem: b, campanha }) }));
  return g;
}

// o que fazer agora: o pedido de exclusão abre a visão Pedidos; o resto abre a lista da chave
function fazerAgora(acoes, ctx) {
  const ul = html('<ul class="fazer"></ul>');
  for (const a of acoes.slice(0, 3)) {
    const pedido = a.chave === 'pedidos_abertos';
    const li = html(`<li${pedido ? ' class="urgente"' : ''}><span class="txt"><b>${esc(a.texto)}</b></span><button type="button" class="bt${pedido ? '' : ' sec'}">${pedido ? 'Ver o pedido' : `Ver ${a.valor === 1 ? 'a pessoa' : `as ${fNum.format(a.valor)} pessoas`}`}</button></li>`);
    li.querySelector('button').addEventListener('click', (e) => {
      if (pedido) { location.hash = '#/pessoas?visao=pedidos'; return; }
      abrirListaPessoas({ ctx, filtro: { chave: a.chave }, titulo: a.texto, origem: e.currentTarget });
    });
    ul.append(li);
  }
  return ul;
}

function ultimas(linhas, ctx) {
  const ul = html('<ul class="linhas-simples cartao"></ul>');
  for (const l of linhas) {
    const li = html(`<li><span class="quem-l"><button type="button" class="linha-abrir">${esc(l.nome || 'Pessoa')}</button><span>${esc(l.municipio)} - ${esc(l.uf)}${l.indicado_por_nome ? `, por ${esc(l.indicado_por_nome)}` : ''}</span></span><span class="t-legenda">${esc(fDataHora.format(new Date(l.entrada_em)))}</span></li>`);
    li.querySelector('button').addEventListener('click', (e) => abrirFicha({ ctx, id: l.id, origem: e.currentTarget }));
    ul.append(li);
  }
  return ul;
}

// entradas em 30 dias: figura com a soma e o dia com mais entradas. Cada dia abre a lista de quem entrou nele.
// A barra responde ao clique; o teclado e o leitor de tela usam a lista "Ver os dias", com os mesmos dias.
function crescimento(dias, ctx) {
  const maior = Math.max(1, ...dias.map((x) => x.entradas));
  const total = dias.reduce((s, x) => s + x.entradas, 0);
  const pico = dias.reduce((a, x) => (x.entradas > a.entradas ? x : a), dias[0] || { entradas: 0 });
  const comEntrada = dias.filter((x) => x.entradas).reverse();
  const f = html(`<figure class="crescimento cartao"><div class="dias" aria-hidden="true">${dias.map((x, i) => `<span class="barra-dia${x.entradas ? '' : ' zero'}" data-i="${i}" style="--f:${(x.entradas / maior).toFixed(3)}" title="${esc(fDia(x.dia))}: ${esc(plural(x.entradas, 'entrada', 'entradas'))}"></span>`).join('')}</div>
    <div class="eixo" aria-hidden="true"><span>${esc(dias.length ? fDia(dias[0].dia) : '')}</span><span>${esc(dias.length ? fDia(dias.at(-1).dia) : '')}</span></div>
    <figcaption>${esc(plural(total, 'entrada', 'entradas'))} em ${dias.length} dias.${pico.entradas ? ` Dia com mais entradas: ${esc(fDia(pico.dia))}, com ${fNum.format(pico.entradas)}.` : ''}</figcaption>
    ${comEntrada.length ? `<details class="dias-link"><summary>Ver os dias</summary><ul class="linhas-simples">${comEntrada.map((x) => `<li><span>${esc(fDia(x.dia))}</span><button type="button" class="bt link num-bt" data-dia="${esc(x.dia)}" aria-label="Ver ${esc(plural(x.entradas, 'pessoa que entrou', 'pessoas que entraram'))} em ${esc(fDia(x.dia))}">${esc(plural(x.entradas, 'entrada', 'entradas'))}</button></li>`).join('')}</ul></details>` : ''}</figure>`);
  const abrir = (dia, origem) => abrirListaPessoas({ ctx, filtro: { entrada_de: dia, entrada_ate: dia }, titulo: `Entradas em ${fDia(dia)}`, origem });
  f.querySelector('.dias').addEventListener('click', (e) => {
    const b = e.target.closest('.barra-dia');
    const x = b && dias[+b.dataset.i];
    if (x?.entradas) abrir(x.dia, b);
  });
  f.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.dia, b)));
  return f;
}

export function urlDoLink(slug) {
  return `${(ENDERECO_PUBLICO || location.origin + location.pathname.replace(/[^/]*$/, '')).replace(/\/$/, '')}/${slug}`;
}

// cartão do link pessoal: copiar, WhatsApp e QR. Usado no Início da Liderança e em Convites.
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

/* ---------- Acesso total ---------- */
export async function inicioTotal(alvo, ctx) {
  const d = await dados.inicio(ctx.acesso);
  const partes = [html('<h1>Início</h1>')];
  if (d.acoes?.length) partes.push(secao('O que fazer agora', AJUDAS.fazer, fazerAgora(d.acoes, ctx)));

  const rede = d.numeros.find((n) => n.chave === 'rede_total');
  const outros = d.numeros.filter((n) => n !== rede);
  const blocos = [];
  if (rede && d.meta?.pessoas) {
    const meta = d.meta.pessoas;
    const parte = Math.min(100, Math.round((rede.valor / meta) * 100));
    const barra = html(`<span class="meta-barra${rede.valor >= meta ? ' batida' : ''}" aria-hidden="true"><span></span></span>`);
    const linha = html(`<span class="meta-linha"><span>Meta: ${esc(plural(meta, 'pessoa', 'pessoas'))}</span><span>${parte}% da meta</span></span>`);
    const cartao = Numero({ rotulo: rede.rotulo, valor: rede.valor, medida: rede.medida, descricao: `Meta: ${fNum.format(meta)}. ${parte}% da meta.`, grande: true, extra: linha,
      aoClicar: (b) => abrirNumero({ ctx, numero: rede, origem: b }) });
    cartao.append(barra);
    requestAnimationFrame(() => requestAnimationFrame(() => barra.firstElementChild.style.setProperty('--parte', `${parte}%`)));
    if (semMovimento()) barra.firstElementChild.style.setProperty('--parte', `${parte}%`);
    blocos.push(cartao, grade(outros, ctx));
  } else blocos.push(grade(d.numeros, ctx));
  partes.push(secao('A rede', AJUDAS.rede, ...blocos));

  if (d.crescimento?.length) partes.push(secao('Entradas por dia', AJUDAS.crescimento, crescimento(d.crescimento, ctx)));

  const duas = html('<div class="grade-inicio duas"></div>');
  if (d.ultimas?.length) duas.append(secao('Quem entrou agora', AJUDAS.ultimas, ultimas(d.ultimas, ctx)));
  if (d.fontes?.length) {
    const fontes = html('<ul class="linhas-simples cartao"></ul>');
    for (const f of d.fontes) {
      const li = html(`<li><span class="quem-l"><b>${esc(f.nome || 'Fonte inicial')}</b><span>Fonte inicial</span></span><button type="button" class="bt sec">+${fNum.format(f.novos_14d)} em 14 dias</button></li>`);
      li.querySelector('button').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: f.filtro, titulo: `Rede de ${f.nome || 'fonte inicial'}: entradas em 14 dias`, origem: e.currentTarget }));
      fontes.append(li);
    }
    duas.append(secao('Fontes que mais cresceram', AJUDAS.fontes, fontes));
  }
  if (duas.children.length) partes.push(duas);
  alvo.replaceChildren(...partes);
}

/* ---------- Liderança ---------- */
export async function inicioLideranca(alvo, ctx) {
  const d = await dados.inicio(ctx.acesso);
  const partes = [html('<h1>Início</h1>')];
  if (d.meu_link) partes.push(secao('Seu link de convite', AJUDAS.link, cartaoLink(d.meu_link)));
  if (d.acoes?.length) partes.push(secao('O que fazer agora', AJUDAS.fazer, fazerAgora(d.acoes, ctx)));
  partes.push(secao('Sua rede', AJUDAS.minhaRede, grade(d.numeros, ctx)));
  if (d.ultimas?.length) partes.push(secao('Quem entrou agora', AJUDAS.ultimas, ultimas(d.ultimas, ctx)));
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
