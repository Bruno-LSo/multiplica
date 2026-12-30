/* web/js/telas/convites.js
   Convites da candidatura (Acesso total e Liderança), com link_listar: 1 lista de cartões com o cabeçalho fixo
   (contagem, busca, Ativos, Pausados, tipo e Criar convite). Cada cartão: o link, o dono, as visitas, quem entrou e as ações.
   "Ver quem entrou" abre a Rede com o filtro do link. "Ver por dia" (link_dias) mostra o período escolhido, e cada dia abre as pessoas dele.
   Mudar convite (link_mudar): nome, dono e prazo, só com pode_mudar.
   Pausar (link_desativar) espera o aviso: "Desfazer" cancela. Convite pausado e no prazo volta com "Reativar" (link_reativar).
   O convite de equipe cadastra na rede e abre um pedido de acesso, que a equipe aprova em Gestão, Equipe. */
import dados from '../dados.js';
import { fNum, fData, fDia, diaDe, hoje, plural } from '../formato.js';
import { esc, html, linkHtml } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { acoesDoLink } from '../componentes/acoes-link.js';
import { abrirJanela } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { avisar } from '../componentes/aviso.js';
import { gravarComAviso, avisarFalha } from '../componentes/gravar.js';
import { LINK_DA_CAMPANHA, normSlug } from '../regras.js';
import { seguirNome } from '../componentes/slug-do-nome.js';
import { escolherPessoa } from './escolher-pessoa.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { AJUDAS } from './ajudas.js';
import { enderecoDoConvite } from '../config.js';
import { recarregador } from './recarregar.js';
import { comPerfilVisto } from '../perfil-visto.js';

const SITUACAO = { ativo: 'Ativo', vencido: 'Vencido', pausado: 'Pausado' };
const TIPO = { pessoal: 'Pessoal', nomeado: 'Nomeado', equipe: 'De equipe' };
const situacaoDe = (l) => (!l.ativo ? 'pausado' : l.vencido ?? (!!l.validade && new Date(l.validade) < new Date()) ? 'vencido' : 'ativo');

export async function telaConvites(alvo, ctx, params) {
  const links = await comPerfilVisto(ctx, await dados.link_listar(ctx.acesso));
  const recarregar = recarregador(telaConvites, alvo, ctx);
  // o link próprio vem primeiro: o pessoal; no Acesso total sem link pessoal, o da campanha
  const meu = links.find((l) => l.tipo === 'pessoal' && l.ativo) || links.find((l) => l.tipo === 'nomeado' && !l.dono && l.ativo);
  const ordem = ['ativo', 'vencido', 'pausado'];
  const linhas = links.map((l) => ({ ...l, id: l.slug, situacao: situacaoDe(l), meu: l === meu, nome: [l.rotulo, l.slug, l.dono_nome].filter(Boolean).join(' ') }))
    .sort((a, b) => b.meu - a.meu || ordem.indexOf(a.situacao) - ordem.indexOf(b.situacao));
  const tipos = Object.keys(TIPO).filter((t) => links.some((l) => l.tipo === t));
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Convites', ajuda: AJUDAS.links, medida: ['convite', 'convites'], busca: 'Buscar por nome, link ou dono', exemploBusca: 'Nome, link ou dono', linhas,
    toques: [{ campo: 'situacao', valor: 'ativo', nome: 'Ativos' }, { campo: 'situacao', valor: 'pausado', nome: 'Pausados' },
      ...(linhas.some((l) => l.situacao === 'vencido') ? [{ campo: 'situacao', valor: 'vencido', nome: 'Vencidos' }] : []),
      ...(tipos.length > 1 ? tipos.map((t) => ({ campo: 'tipo', valor: t, nome: t === 'nomeado' ? 'Nomeados' : TIPO[t] })) : [])],
    // sem a edição de Convites, o banco só aceita o convite em nome próprio: precisa do link pessoal
    botoes: ctx.pode.criarConvite || links.some((l) => l.tipo === 'pessoal') ? [botaoAcao('Criar convite', 'criar-link', (b) => janelaCriar({ ctx, origem: b, depois: recarregar }))] : [],
    cartao: (l) => cartaoDoLink(l, ctx, recarregar),
    vazio: { titulo: 'Nenhum convite ainda', texto: 'Crie um para um evento, um lugar ou uma pessoa.' } }));
}

// Pausar ou Reativar. O link próprio e o da campanha não pausam: são a entrada principal da rede. Vencido não volta a valer.
// pode_mudar vem do banco: falso quando o perfil não edita convites.
export const acaoDoConvite = (l) => (!l.pode_mudar ? null : l.ativo ? (l.meu ? null : 'pausar') : l.vencido ? null : 'reativar');

// "3 pelo link e 2 pelo QR": as 2 partes somam o total. O banco antes da migração 73 não manda a divisão
const porOrigem = (x) => (x.cadastros && x.por_qr != null ? `${fNum(x.por_link)} pelo link e ${fNum(x.por_qr)} pelo QR` : '');
const entradasPor = (l) => (porOrigem(l) ? `<dd class="apoio" data-origem>${porOrigem(l)}</dd>` : '');

function cartaoDoLink(l, ctx, recarregar) {
  const parado = l.situacao !== 'ativo';
  const detalhes = [l.dono_nome ? `Dono: ${l.dono_nome}` : l.tipo === 'equipe' ? '' : 'Dono: a campanha', l.perfil ? `Perfil escolhido: ${l.perfil}` : '',
    l.validade ? `Vale até ${fData(l.validade)}` : 'Sem prazo'].filter(Boolean).join('. ');
  const nome = l.meu ? (l.tipo === 'pessoal' ? 'Seu link' : LINK_DA_CAMPANHA) : l.rotulo || l.slug;
  const c = html(`<article class="cartao link-cartao${parado ? ' parado' : ''}" data-link="${esc(l.slug)}"><div class="cab"><b>${esc(nome)}</b><span class="situacao ${l.situacao}">${SITUACAO[l.situacao]}</span><span class="link-endereco">${linkHtml(enderecoDoConvite(l.slug))}</span><span class="apoio">${esc(TIPO[l.tipo] || l.tipo)}. ${esc(detalhes)}.${l.tipo === 'equipe' ? ' Quem entra abre um pedido de acesso, em Gestão, Equipe.' : ''}</span></div>
    <dl class="mini-numeros"><div><dt>Visitas ao link</dt><dd>${fNum(l.visitas ?? 0)}</dd></div><div><dt>Pessoas que entraram</dt><dd>${l.cadastros ? `<button type="button" class="bt link num-bt" data-entraram aria-label="Ver na Rede ${esc(plural(l.cadastros, 'pessoa que entrou', 'pessoas que entraram'))} pelo link ${esc(l.slug)}">${fNum(l.cadastros)}</button>` : '0'}</dd>${entradasPor(l)}</div></dl><div class="acoes"></div></article>`);
  // a Rede aceita o filtro do link; o perfil sem a Lista vê as mesmas pessoas na janela
  const verQuemEntrou = (origem) => {
    if (ctx.casca.visoes.some((v) => v.chave === 'lista')) location.hash = `#/rede?visao=lista&link=${encodeURIComponent(l.slug)}`;
    else abrirListaPessoas({ ctx, filtro: { link: l.slug }, titulo: `Entraram pelo link ${l.slug}`, origem });
  };
  c.querySelector('[data-entraram]')?.addEventListener('click', (e) => verQuemEntrou(e.currentTarget));
  const acoes = c.querySelector('.acoes');
  if (!parado) acoes.append(...acoesDoLink(enderecoDoConvite(l.slug), { mensagem: 'Entre na rede pelo meu link:', tituloQr: `QR de ${nome}` }));
  const acao = acaoDoConvite(l);
  if (acao === 'pausar') {
    const b = botaoAcao('Pausar', '', () => {
      const soltar = () => { c.classList.remove('saindo'); b.disabled = false; };
      c.classList.add('saindo');
      b.disabled = true;
      gravarComAviso(`Convite ${l.slug} pausado.`, () => dados.link_desativar(ctx.acesso, l.slug), { depois: recarregar, voltar: soltar });
    }, 'bt sec');
    acoes.append(b);
  } else if (acao === 'reativar') {
    acoes.append(botaoAcao('Reativar', '', async function reativar(b) {
      b.disabled = true;
      try { await dados.link_reativar(ctx.acesso, l.slug); avisar(`Convite ${l.slug} reativado.`); recarregar(); } catch (e) { b.disabled = false; avisarFalha(e, () => reativar(b)); }
    }, 'bt sec'));
  }
  if (l.pode_mudar && ['nomeado', 'equipe'].includes(l.tipo)) acoes.append(botaoAcao('Mudar convite', '', (b) => janelaMudar({ ctx, link: l, origem: b, depois: recarregar }), 'bt sec'));
  if (l.cadastros) acoes.append(botaoAcao('Ver quem entrou', '', verQuemEntrou, 'bt sec'));
  acoes.append(botaoAcao('Ver por dia', '', (b) => janelaDias({ ctx, link: l, origem: b }), 'bt sec'));
  return c;
}

/* ---------- Ver por dia ---------- */
function janelaDias({ ctx, link: l, origem }) {
  // a 1ª vez vai sem datas: o banco responde os últimos 30 dias, e os campos mostram o período dele
  const corpo = html(`<div class="secao dias-convite"><p><b class="inteiro">${esc(l.slug)}</b></p><form class="periodo" novalidate>
      <div class="campo"><label for="ld-de">De</label><input id="ld-de" type="date" max="${hoje()}"></div>
      <div class="campo"><label for="ld-ate">Até</label><input id="ld-ate" type="date" max="${hoje()}"></div>
      <button type="submit" class="bt sec">Ver o período</button></form><p class="retorno erro" role="alert"></p><div data-dias aria-live="polite"></div></div>`);
  const campos = ['#ld-de', '#ld-ate'].map((id) => corpo.querySelector(id));
  const alvo = corpo.querySelector('[data-dias]'), erro = corpo.querySelector('[role="alert"]'), ok = corpo.querySelector('[type="submit"]');
  const abrir = (filtro, titulo, b) => abrirListaPessoas({ ctx, filtro, titulo, origem: b });
  async function ler() {
    erro.textContent = '';
    ok.disabled = true;
    try {
      const r = await dados.link_dias(ctx.acesso, l.slug, ...campos.map((c) => c.value || null));
      campos.forEach((c, i) => { c.value = [r.de, r.ate][i]; });
      const periodo = `${fData(r.de)} a ${fData(r.ate)}`;
      const dias = r.dias.filter((d) => d.visitas || d.cadastros).reverse();
      const numero = (n, quando) => (n ? `<button type="button" class="bt link num-bt" data-dia="${esc(quando)}" aria-label="Ver ${esc(plural(n, 'pessoa que entrou', 'pessoas que entraram'))}, ${esc(quando ? fData(quando) : periodo)}">${fNum(n)}</button>` : '0');
      alvo.innerHTML = `<p>De ${esc(periodo)}: ${esc(plural(r.visitas, 'visita ao link', 'visitas ao link'))} e ${numero(r.cadastros, '')} ${r.cadastros === 1 ? 'pessoa que entrou' : 'pessoas que entraram'}${porOrigem(r) ? `: <span data-origem>${porOrigem(r)}</span>` : ''}.</p>${r.visitas < (l.visitas ?? 0) || r.cadastros < (l.cadastros ?? 0) ? `<p class="apoio" data-total>No total, desde o começo: ${esc(plural(l.visitas ?? 0, 'visita', 'visitas'))} e ${esc(plural(l.cadastros ?? 0, 'pessoa que entrou', 'pessoas que entraram'))}. Mude as datas para ver os outros dias.</p>` : ''}${dias.length ? `<table class="tabela compacta"><thead><tr><th scope="col">Dia</th><th scope="col" class="num">Visitas</th><th scope="col" class="num">Entraram</th></tr></thead>
        <tbody>${dias.map((d) => `<tr><td class="data" data-rotulo="Dia">${esc(fData(d.dia))}</td><td class="num" data-rotulo="Visitas">${fNum(d.visitas)}</td><td class="num" data-rotulo="Entraram">${numero(d.cadastros, d.dia)}</td></tr>`).join('')}</tbody></table>` : ''}`;
      alvo.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => {
        const d = r.dias.find((x) => x.dia === b.dataset.dia);
        abrir((d || r).filtro, `Entraram pelo link ${l.slug}, ${d ? `em ${fDia(d.dia)}` : periodo}`, b);
      }));
    } catch (e) { erro.textContent = e.message; }
    ok.disabled = false;
  }
  corpo.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); ler(); });
  abrirJanela({ titulo: 'Convite por dia', conteudo: corpo, origem });
  ler();
}

/* ---------- campos comuns ---------- */
// dono escolhido pela busca, entre as pessoas da rede. ler() devolve o id, ou nulo sem dono
function CampoDono({ ctx, id, atual = null }) {
  const el = html(`<div class="campo" data-dono><label for="${id}">Dono do convite <span class="opc">(opcional)</span></label><p class="dica" id="${id}-d">Quem entra pelo link fica na rede do dono. Sem dono, fica na rede da campanha.</p><input id="${id}" type="search" autocomplete="off" aria-describedby="${id}-d" placeholder="Busque pelo nome"><ul class="linhas-simples lk-donos" aria-live="polite"></ul><p class="retorno" data-escolhido></p></div>`);
  const input = el.querySelector('input'), escolhido = el.querySelector('[data-escolhido]');
  let dono = null;
  const escolher = (p) => {
    dono = p.id;
    escolhido.innerHTML = `Dono: <b>${esc(p.nome)}</b>. `;
    const tirar = html('<button type="button" class="bt link">Tirar o dono</button>');
    tirar.addEventListener('click', () => { dono = null; escolhido.textContent = ''; input.focus(); });
    escolhido.append(tirar);
  };
  const busca = escolherPessoa({ ctx, input, ul: el.querySelector('.lk-donos'), aoEscolher: (p) => { busca.limpar(); input.value = ''; escolher(p); } });
  if (atual?.id) escolher(atual);
  return { el, ler: () => dono };
}

/* ---------- Mudar convite ---------- */
function janelaMudar({ ctx, link: l, origem, depois }) {
  const validade = l.validade ? diaDe(l.validade) : '';
  const form = html(`<form class="secao form-link" novalidate><p class="apoio">O final do link, ${esc(l.slug)}, não muda. O dono novo vale para quem entrar depois.</p>
    <div class="campo"><label for="lm-rotulo">Nome do convite</label><input id="lm-rotulo" maxlength="60" autocomplete="off" value="${esc(l.rotulo || '')}"></div>
    <div class="campo"><label for="lm-validade">Vale até <span class="opc">(opcional)</span></label><p class="dica" id="lm-validade-d">Em branco, o convite fica sem prazo.</p><input id="lm-validade" type="date" min="${hoje()}" value="${validade}" aria-describedby="lm-validade-d"></div></form>`);
  const dono = l.tipo === 'nomeado' && ctx.pode.convites && ctx.pode.verDados ? CampoDono({ ctx, id: 'lm-dono', atual: l.dono ? { id: l.dono, nome: l.dono_nome || 'Pessoa da rede' } : null }) : null;
  if (dono) form.append(dono.el);
  form.append(PeJanela(html('<p class="retorno erro" role="alert"></p>'), html('<button type="submit" class="bt cheio">Gravar o convite</button>')));
  const j = abrirJanela({ titulo: 'Mudar convite', conteudo: form, origem });
  const erro = form.querySelector('[role="alert"]'), ok = form.querySelector('[type="submit"]'), rotulo = form.querySelector('#lm-rotulo');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    if (rotulo.value.trim().length < 2) { erro.textContent = 'Digite o nome do convite.'; return rotulo.focus(); }
    const p = {}, dia = form.querySelector('#lm-validade').value;
    if (rotulo.value.trim() !== (l.rotulo || '')) p.rotulo = rotulo.value.trim();
    if (dia !== validade) p.validade = dia || null;
    if (dono && dono.ler() !== (l.dono || null)) p.dono = dono.ler();
    if (!Object.keys(p).length) { erro.textContent = 'Nada mudou. Mude um campo ou feche a janela.'; return; }
    ok.disabled = true;
    try { await dados.link_mudar(ctx.acesso, l.slug, p); j.fechar(); avisar(`Convite ${l.slug} gravado.`); depois(); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  rotulo.focus();
}

/* ---------- Criar convite ---------- */
function janelaCriar({ ctx, origem, depois }) {
  const { convitesDeEquipe } = ctx.pode;
  const campoDono = ctx.pode.convites && ctx.pode.verDados ? CampoDono({ ctx, id: 'lk-dono' }) : null;
  const form = html(`<form class="secao form-link" novalidate>
    ${convitesDeEquipe ? `<fieldset class="campo"><legend>Tipo de convite</legend><div class="acoes"><label class="caixa"><input type="radio" name="tipo" value="nomeado" checked><span>Nomeado: para um evento, um lugar ou uma pessoa</span></label>
      <label class="caixa"><input type="radio" name="tipo" value="equipe"><span>De equipe: cadastra quem vai trabalhar na campanha e abre o pedido de acesso</span></label></div></fieldset>` : ''}
    <div class="campo"><label for="lk-rotulo">Nome do convite</label><input id="lk-rotulo" maxlength="60" autocomplete="off" placeholder="Festa do bairro"></div>
    <div class="campo"><label for="lk-slug">Final do link</label><p class="dica" id="lk-slug-d">Letras sem acento, números e hífen.</p><input id="lk-slug" maxlength="40" autocomplete="off" spellcheck="false" aria-describedby="lk-slug-d lk-slug-r"><p class="retorno" id="lk-slug-r" aria-live="polite"></p></div>
    <div class="campo" data-perfil hidden><label for="lk-perfil">Perfil pedido</label><p class="dica" id="lk-perfil-d">Quem entra pelo convite pede acesso com este perfil. O acesso só nasce quando a equipe aprova, em Gestão, Equipe.</p><select id="lk-perfil" aria-describedby="lk-perfil-d"></select></div>
    <div data-lugar-dono></div>
    <div class="campo"><label for="lk-validade">Vale até <span class="opc">(opcional)</span></label><input id="lk-validade" type="date"></div>
    <div class="pe-janela"><p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Criar convite</button></div></form>`);
  form.querySelector('[data-lugar-dono]').replaceWith(...(campoDono ? [campoDono.el] : []));
  const j = abrirJanela({ titulo: 'Criar convite', conteudo: form, origem });
  const rotulo = form.querySelector('#lk-rotulo');
  const slug = form.querySelector('#lk-slug');
  const retornoSlug = form.querySelector('#lk-slug-r');
  const erro = form.querySelector('[role="alert"]');
  const ok = form.querySelector('[type="submit"]');
  let estado = { livre: false, slug: '' };

  // o endereço final aparece enquanto a pessoa digita; o banco diz se está livre
  let espera, pedido = 0;
  async function conferirSlug() {
    const n = normSlug(slug.value);
    if (!slug.value.trim()) { retornoSlug.className = 'retorno'; retornoSlug.textContent = ''; estado = { livre: false }; return; }
    if (n.erro) { retornoSlug.className = 'retorno erro'; retornoSlug.textContent = n.erro; slug.setAttribute('aria-invalid', 'true'); estado = { livre: false }; return; }
    const meu = ++pedido;
    retornoSlug.className = 'retorno';
    retornoSlug.innerHTML = `Link: <b>${linkHtml(enderecoDoConvite(n.valor))}</b>. Conferindo.`;
    try {
      const r = await dados.slug_livre(n.valor);
      if (meu !== pedido) return;
      estado = { livre: r.livre, slug: r.slug || n.valor };
      if (r.livre) {
        slug.removeAttribute('aria-invalid');
        retornoSlug.innerHTML = `Link: <b>${linkHtml(enderecoDoConvite(estado.slug))}</b>. Livre.`;
      } else {
        slug.setAttribute('aria-invalid', 'true');
        retornoSlug.className = 'retorno erro';
        retornoSlug.textContent = r.mensagem || 'Este final de link não pode ser usado.';
        if (r.sugestao) {
          const s = html(`<button type="button" class="bt link">Usar ${esc(r.sugestao)}</button>`);
          s.addEventListener('click', () => { usarSlug(r.sugestao); conferirSlug(); slug.focus(); });
          retornoSlug.append(' ', s);
        }
      }
    } catch (e) { if (meu === pedido) { retornoSlug.className = 'retorno erro'; retornoSlug.textContent = e.message; } }
  }
  const agendar = () => { clearTimeout(espera); espera = setTimeout(conferirSlug, 300); };
  const usarSlug = seguirNome(rotulo, slug, agendar);

  // tipo Equipe pede o perfil
  form.querySelectorAll('[name="tipo"]').forEach((r) => r.addEventListener('change', async () => {
    const equipe = form.querySelector('[name="tipo"]:checked').value === 'equipe';
    const caixa = form.querySelector('[data-perfil]');
    caixa.hidden = !equipe;
    if (campoDono) campoDono.el.hidden = equipe;
    if (equipe && !caixa.querySelector('option')) {
      try {
        const perfis = await dados.perfil_listar(ctx.acesso);
        caixa.querySelector('select').innerHTML = perfis.filter(ctx.pode.cabe).map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('');
      } catch (e) { erro.textContent = e.message; }
    }
  }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    if (rotulo.value.trim().length < 2) { erro.textContent = 'Digite o nome do convite.'; return rotulo.focus(); }
    clearTimeout(espera);
    await conferirSlug();
    if (!estado.livre) { erro.textContent = 'Escolha um final de link livre.'; return slug.focus(); }
    const tipo = form.querySelector('[name="tipo"]:checked')?.value || 'nomeado';
    const perfil = tipo === 'equipe' ? form.querySelector('#lk-perfil').value || null : null;
    if (tipo === 'equipe' && !perfil) { erro.textContent = 'Escolha o perfil.'; return; }
    const dia = form.querySelector('#lk-validade').value;
    ok.disabled = true;
    try {
      await dados.link_criar(ctx.acesso, estado.slug, tipo, rotulo.value.trim(), tipo === 'nomeado' ? campoDono?.ler() : null, perfil, dia ? `${dia}T23:59:59-03:00` : null);
      j.fechar();
      avisar(`Convite ${estado.slug} criado.`);
      depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  rotulo.focus();
}
