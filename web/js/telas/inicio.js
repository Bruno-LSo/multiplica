/* web/js/telas/inicio.js
   Tela Início de cada perfil, com os dados de inicio(contexto) e organizacao_resumo(organizacao).
   Próxima ação primeiro. Todo número é botão e abre a lista que soma o número.
   Acesso total: o que fazer agora, rede e meta, 4 números, crescimento, quem entrou agora, fontes que mais cresceram.
   Liderança: o link de convite no alto, falta chamar, 4 números, quem entrou agora.
   Organização (Partido ou Frente): Candidaturas, uma por linha, com os números; nunca nomes de pessoas. */
import dados from '../dados.js';
import { ENDERECO_PUBLICO } from '../config.js';
import { esc, html, linkHtml, fNum, fDia, fDataHora, plural, anunciar, semMovimento } from '../util.js';
import { Numero, textoMedida } from '../componentes/numero.js';
import { Ajuda } from '../componentes/ajuda.js';
import { abrirJanela } from '../componentes/janela.js';
import { qrSvg } from '../componentes/qr.js';
import { abrirListaPessoas, abrirListaCidades } from './abrir-lista.js';

const GRAVIDADE = { alerta: 'Atenção', info: 'Informação' };

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// abre a lista do número: pessoas ou cidades
function abridor(ctx, perfil) {
  return (n, origem) => (n.abre.lista === 'municipios'
    ? abrirListaCidades({ ctx: n.abre.campanha_id ? { ...ctx, campanha_id: n.abre.campanha_id } : ctx, indicador: n.abre.indicador, conta: n.abre.conta, titulo: n.rotulo, origem })
    : abrirListaPessoas({ ctx, perfil, chave: n.abre.filtro.chave, titulo: n.rotulo, origem }));
}

function grade(numeros, abrir) {
  const g = html('<div class="numeros"></div>');
  for (const n of numeros) g.append(Numero({ rotulo: n.rotulo, valor: n.valor, medida: n.medida, aoClicar: (b) => abrir(n, b) }));
  return g;
}

function ultimas(linhas) {
  const ul = html('<ul class="linhas-simples cartao"></ul>');
  for (const l of linhas) ul.append(html(`<li><span class="quem-l"><b>${esc(l.nome)}</b><span>${esc(l.municipio)} - ${esc(l.uf)}${l.indicado_por ? `, por ${esc(l.indicado_por)}` : ''}</span></span><span class="t-legenda">${esc(fDataHora.format(new Date(l.entrada_em)))}</span></li>`));
  return ul;
}

function linkConvite(slug) {
  const url = `${(ENDERECO_PUBLICO || location.origin).replace(/\/$/, '')}/${slug}`;
  const c = html(`<div class="cartao link-lider"><p class="link-caixa">${linkHtml(url)}</p>
      <div class="acoes"><a class="bt marca-bt" href="https://wa.me/?text=${encodeURIComponent(`Entre na rede pelo meu link: ${url}`)}" target="_blank" rel="noopener noreferrer">Multiplique aí</a>
      <button type="button" class="bt sec" data-copiar>Copiar link</button><button type="button" class="bt sec" data-qr>Mostrar QR</button></div></div>`);
  c.querySelector('[data-copiar]').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(url); e.currentTarget.textContent = 'Link copiado'; anunciar('Link copiado.'); } catch { e.currentTarget.textContent = 'Copie o link acima'; }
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
  const d = await dados.inicio(ctx);
  const abrir = abridor(ctx, 'total');
  const partes = [html('<h1>Início</h1>')];

  if (d.proximas?.length) {
    const ul = html('<ul class="fazer"></ul>');
    for (const p of d.proximas.slice(0, 3)) {
      const li = html(`<li><span class="txt"><span class="gravidade ${esc(p.gravidade)}">${esc(GRAVIDADE[p.gravidade] || p.gravidade)}</span><b>${esc(p.titulo)}</b><span class="apoio">${esc(p.texto)}</span></span><button type="button" class="bt sec">${esc(p.acao.rotulo)}</button></li>`);
      li.querySelector('button').addEventListener('click', (e) => abrirListaPessoas({ ctx, perfil: 'total', chave: p.acao.filtro.chave, titulo: p.titulo, origem: e.currentTarget }));
      ul.append(li);
    }
    partes.push(secao('O que fazer agora', ['Até 3 ações, da mais urgente para a menos urgente.', 'Cada botão abre a lista de pessoas que a ação pede.'], ul));
  }

  const m = d.meta;
  const parte = Math.min(100, Math.round((m.valor / m.meta) * 100));
  const barra = html(`<span class="meta-barra${m.valor >= m.meta ? ' batida' : ''}" aria-hidden="true"><span></span></span>`);
  const metaTexto = html(`<span class="meta-linha"><span>Meta: ${fNum.format(m.meta)} ${textoMedida(m.medida, m.meta)}</span><span>${parte}% da meta</span></span>`);
  const meta = Numero({ rotulo: m.rotulo, valor: m.valor, medida: m.medida, descricao: `Meta: ${fNum.format(m.meta)}. ${parte}% da meta.`, grande: true, aoClicar: (b) => abrir({ ...m, chave: 'rede' }, b), extra: metaTexto });
  meta.append(barra);
  requestAnimationFrame(() => requestAnimationFrame(() => barra.firstElementChild.style.setProperty('--parte', `${parte}%`)));
  if (semMovimento()) barra.firstElementChild.style.setProperty('--parte', `${parte}%`);
  partes.push(secao('A rede', ['Pessoas na rede: todas as pessoas que entraram na campanha.', 'Lideranças: pessoas com 3 indicações diretas ou mais, ou marcadas pela coordenação.', 'Toque em um número para ver a lista que soma o número.'], meta, grade(d.numeros, abrir)));

  const maior = Math.max(1, ...d.crescimento.map((x) => x.entradas));
  const cresc = html('<div class="crescimento cartao"></div>');
  d.crescimento.forEach((x, i) => {
    const b = html(`<button type="button" aria-label="${esc(fDia(x.dia))}: ${plural(x.entradas, 'entrada', 'entradas')}. Abrir a lista."><span class="n${i % 3 === 1 || i === 13 ? ' mostra' : ''}">${fNum.format(x.entradas)}</span><span class="barra-dia" style="height:${Math.round((x.entradas / maior) * 100)}%"></span><span class="d${i % 3 === 1 || i === 13 ? ' mostra' : ''}">${esc(fDia(x.dia))}</span></button>`);
    b.addEventListener('click', () => abrirListaPessoas({ ctx, perfil: 'total', chave: x.chave, titulo: `Entradas em ${fDia(x.dia)}`, origem: b }));
    cresc.append(b);
  });
  partes.push(secao('Entradas por dia', ['Pessoas que entraram em cada um dos últimos 14 dias.', 'Toque em um dia para ver quem entrou.'], cresc));

  const fontes = html('<ul class="linhas-simples cartao"></ul>');
  for (const f of d.fontes) {
    const li = html(`<li><span class="quem-l"><b>${esc(f.nome)}</b><span>Fonte inicial</span></span><button type="button" class="bt sec">+${fNum.format(f.novos_7d)} em 7 dias</button></li>`);
    li.querySelector('button').addEventListener('click', (e) => abrirListaPessoas({ ctx, perfil: 'total', chave: f.chave, titulo: `Rede de ${f.nome}: entradas em 7 dias`, origem: e.currentTarget }));
    fontes.append(li);
  }
  const duas = html('<div class="grade-inicio duas"></div>');
  duas.append(secao('Quem entrou agora', null, ultimas(d.ultimas)),
    secao('Fontes que mais cresceram', ['Fonte inicial: a pessoa do 1º nível da rede, de onde veio o convite.', 'O número soma as pessoas que entraram pela rede dela em 7 dias.'], fontes));
  partes.push(duas);
  alvo.replaceChildren(...partes);
}

/* ---------- Liderança ---------- */
export async function inicioLideranca(alvo, ctx) {
  const d = await dados.inicio(ctx);
  const abrir = abridor(ctx, 'lideranca');
  const partes = [html('<h1>Início</h1>')];
  partes.push(secao('Seu link de convite', ['Mande o link para quem você conhece.', 'Quem entrar por ele fica na sua rede.'], linkConvite(d.link.slug)));

  const f = d.falta_chamar;
  if (f && f.total > 0) {
    const card = html(`<div class="cartao secao"><p class="apoio">Pessoas da sua rede ainda sem contato feito. Comece por estas:</p>
        <p class="nomes">${f.nomes.map((n) => `<span>${esc(n)}</span>`).join('')}</p></div>`);
    const b = html(`<button type="button" class="bt">Ver as ${plural(f.total, 'pessoa', 'pessoas')}</button>`);
    b.addEventListener('click', () => abrirListaPessoas({ ctx, perfil: 'lideranca', chave: f.abre.filtro.chave, titulo: 'Falta chamar', origem: b }));
    card.append(b);
    partes.push(secao('Falta chamar', ['Pessoas da sua rede que ainda não receberam contato.', 'Depois de falar com a pessoa, marque "Registrar contato" na lista.'], card));
  }
  partes.push(secao('Sua rede', ['Os números contam só a sua rede: quem entrou pelo seu link e quem essas pessoas chamaram.', 'Toque em um número para ver a lista.'], grade(d.numeros, abrir)));
  partes.push(secao('Quem entrou agora', null, ultimas(d.ultimas)));
  alvo.replaceChildren(...partes);
}

/* ---------- Organização ---------- */
export async function candidaturas(alvo, ctx) {
  const d = await dados.organizacao_resumo(ctx.organizacao_id);
  const abrir = abridor(ctx, 'organizacao');
  const ajuda = ['Uma linha por candidatura ligada à organização.', 'Os números abrem a soma por cidade. Nomes de pessoas não aparecem aqui.'];
  const lista = html('<div class="candidaturas"></div>');
  for (const c of d.campanhas) {
    const cargo = [c.cargo, c.numero, c.partido_sigla].filter(Boolean).join(' · ');
    const card = html(`<article class="cartao candidatura-linha"><div class="cab"><b>${esc(c.nome)}</b><span class="apoio">${esc(cargo)}</span></div></article>`);
    card.append(grade(c.numeros, abrir));
    lista.append(card);
  }
  alvo.replaceChildren(html('<h1>Candidaturas</h1>'), html(`<p class="t-abertura">${esc(d.organizacao.nome)}. Números de cada candidatura, sem nomes de pessoas.</p>`), secao('Números por candidatura', ajuda, lista));
}
