/* web/js/telas/convites.js
   Convites da candidatura (Acesso total e Liderança), com link_listar: 1 lista de cartões com o cabeçalho fixo
   (contagem, busca, Ativos, Pausados, tipo e Criar convite). Cada cartão: o link, o dono, as visitas, quem entrou e as ações.
   O número de quem entrou abre a Rede com o filtro do link. Cada dia abre as pessoas daquele dia.
   Pausar (link_desativar) espera o aviso: "Desfazer" cancela. Convite pausado e no prazo volta com "Reativar" (link_reativar).
   O convite de equipe cria só o cadastro na rede: o acesso ao app nasce em Gestão, Equipe. A tela diz isso. */
import dados from '../dados.js';
import { esc, html, fNum, fDia, plural, linkHtml } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { acoesDoLink } from '../componentes/acoes-link.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { normSlug, slugDoNome } from '../regras.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { urlDoLink } from './inicio.js';
import { AJUDAS } from './ajudas.js';

const fData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const SITUACAO = { ativo: 'Ativo', vencido: 'Vencido', pausado: 'Pausado' };
const TIPO = { pessoal: 'Pessoal', nomeado: 'Nomeado', equipe: 'De equipe' };
const situacaoDe = (l) => (!l.ativo ? 'pausado' : l.vencido ?? (!!l.validade && new Date(l.validade) < new Date()) ? 'vencido' : 'ativo');

export async function telaConvites(alvo, ctx, params) {
  const links = await dados.link_listar(ctx.acesso);
  const recarregar = () => telaConvites(alvo, ctx, new URLSearchParams(location.hash.split('?')[1])).catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
  // o link próprio vem primeiro: o pessoal; no Acesso total sem link pessoal, o da campanha
  const meu = links.find((l) => l.tipo === 'pessoal' && l.ativo) || links.find((l) => l.tipo === 'nomeado' && !l.dono && l.ativo);
  const ordem = ['ativo', 'vencido', 'pausado'];
  const linhas = links.map((l) => ({ ...l, id: l.slug, situacao: situacaoDe(l), meu: l === meu, nome: [l.rotulo, l.slug, l.dono_nome].filter(Boolean).join(' ') }))
    .sort((a, b) => b.meu - a.meu || ordem.indexOf(a.situacao) - ordem.indexOf(b.situacao));
  const tipos = Object.keys(TIPO).filter((t) => links.some((l) => l.tipo === t));
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Convites', ajuda: AJUDAS.links, medida: ['convite', 'convites'], busca: 'Buscar por nome, endereço ou dono', linhas,
    toques: [{ campo: 'situacao', valor: 'ativo', nome: 'Ativos' }, { campo: 'situacao', valor: 'pausado', nome: 'Pausados' },
      ...(linhas.some((l) => l.situacao === 'vencido') ? [{ campo: 'situacao', valor: 'vencido', nome: 'Vencidos' }] : []),
      ...(tipos.length > 1 ? tipos.map((t) => ({ campo: 'tipo', valor: t, nome: t === 'nomeado' ? 'Nomeados' : TIPO[t] })) : [])],
    botoes: [botaoAcao('Criar convite', 'criar-link', (b) => janelaCriar({ ctx, origem: b, depois: recarregar }))],
    cartao: (l) => cartaoDoLink(l, ctx, recarregar),
    vazio: { titulo: 'Nenhum convite ainda', texto: 'Crie um para um evento, um lugar ou uma pessoa.' } }));
}

function cartaoDoLink(l, ctx, recarregar) {
  const parado = l.situacao !== 'ativo';
  const detalhes = [l.dono_nome ? `Dono: ${l.dono_nome}` : l.tipo === 'equipe' ? '' : 'Dono: a campanha', l.perfil ? `Perfil escolhido: ${l.perfil}` : '',
    l.validade ? `Vale até ${fData.format(new Date(l.validade))}` : 'Sem prazo'].filter(Boolean).join('. ');
  const nome = l.meu ? (l.tipo === 'pessoal' ? 'Seu link' : 'Link da campanha') : l.rotulo || l.slug;
  const c = html(`<article class="cartao link-cartao${parado ? ' parado' : ''}" data-link="${esc(l.slug)}"><div class="cab"><b>${esc(nome)}</b><span class="situacao ${l.situacao}">${SITUACAO[l.situacao]}</span><span class="link-endereco">${linkHtml(urlDoLink(l.slug))}</span><span class="apoio">${esc(TIPO[l.tipo] || l.tipo)}. ${esc(detalhes)}.${l.tipo === 'equipe' ? ' Quem entra vira pessoa da rede, sem acesso ao app.' : ''}</span></div>
    <dl class="mini-numeros"><div><dt>Visitas ao link</dt><dd>${fNum.format(l.visitas ?? 0)}</dd></div><div><dt>Pessoas que entraram</dt><dd>${l.cadastros ? `<button type="button" class="bt link num-bt" data-entraram aria-label="Ver na Rede ${esc(plural(l.cadastros, 'pessoa que entrou', 'pessoas que entraram'))} pelo link ${esc(l.slug)}">${fNum.format(l.cadastros)}</button>` : '0'}</dd></div></dl><div class="acoes"></div></article>`);
  c.querySelector('[data-entraram]')?.addEventListener('click', (e) => {
    // a Rede aceita o filtro do link; o perfil sem a Lista vê as mesmas pessoas na janela
    if (ctx.casca.visoes.some((v) => v.chave === 'lista')) location.hash = `#/rede?visao=lista&link=${encodeURIComponent(l.slug)}`;
    else abrirListaPessoas({ ctx, filtro: { link: l.slug }, titulo: `Entraram pelo link ${l.slug}`, origem: e.currentTarget });
  });
  const acoes = c.querySelector('.acoes');
  if (!parado) acoes.append(...acoesDoLink(urlDoLink(l.slug), { mensagem: 'Entre na rede pelo meu link:', tituloQr: `QR de ${nome}` }));
  const erro = (e) => avisar(`Não foi possível gravar. ${e.message}`);
  // o link próprio e o da campanha não pausam: são a entrada principal da rede
  if (l.ativo && !l.meu) {
    const b = botaoAcao('Pausar', '', () => {
      const soltar = () => { c.classList.remove('saindo'); b.disabled = false; };
      c.classList.add('saindo');
      b.disabled = true;
      avisar(`Convite ${l.slug} pausado.`, { aoConfirmar: () => dados.link_desativar(ctx.acesso, l.slug).then(recarregar).catch((e) => { soltar(); erro(e); }), aoDesfazer: soltar });
    }, 'bt sec');
    acoes.append(b);
  } else if (!l.ativo && !l.vencido) { // convite vencido não volta a valer
    acoes.append(botaoAcao('Reativar', '', async (b) => {
      b.disabled = true;
      try { await dados.link_reativar(ctx.acesso, l.slug); avisar(`Convite ${l.slug} reativado.`); recarregar(); } catch (e) { b.disabled = false; erro(e); }
    }, 'bt sec'));
  }
  const dias = (l.dias || []).filter((d) => d.visitas || d.cadastros);
  if (dias.length) {
    const det = html(`<details class="dias-link"><summary>Ver os últimos 30 dias</summary><table class="tabela compacta"><thead><tr><th scope="col">Dia</th><th scope="col" class="num">Visitas</th><th scope="col" class="num">Entraram</th></tr></thead>
      <tbody>${[...dias].reverse().map((d) => `<tr><td data-rotulo="Dia">${esc(fDia(d.dia))}</td><td class="num" data-rotulo="Visitas">${fNum.format(d.visitas)}</td><td class="num" data-rotulo="Entraram">${d.cadastros ? `<button type="button" class="bt link num-bt" data-dia="${esc(d.dia)}" aria-label="Ver ${esc(plural(d.cadastros, 'pessoa que entrou', 'pessoas que entraram'))} pelo link ${esc(l.slug)} em ${esc(fDia(d.dia))}">${fNum.format(d.cadastros)}</button>` : '0'}</td></tr>`).join('')}</tbody></table></details>`);
    det.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => abrirListaPessoas({ ctx, filtro: { link: l.slug, entrada_de: b.dataset.dia, entrada_ate: b.dataset.dia },
      titulo: `Entraram pelo link ${l.slug} em ${fDia(b.dataset.dia)}`, origem: b })));
    c.append(det);
  }
  return c;
}

/* ---------- Criar convite ---------- */
function janelaCriar({ ctx, origem, depois }) {
  const total = ctx.tipo === 'total';
  const form = html(`<form class="secao form-link" novalidate>
    ${total ? `<fieldset class="campo"><legend>Tipo de convite</legend><div class="acoes"><label class="caixa"><input type="radio" name="tipo" value="nomeado" checked><span>Nomeado: para um evento, um lugar ou uma pessoa</span></label>
      <label class="caixa"><input type="radio" name="tipo" value="equipe"><span>De equipe: cadastra na rede quem vai trabalhar na campanha</span></label></div></fieldset>` : ''}
    <div class="campo"><label for="lk-rotulo">Nome do convite</label><input id="lk-rotulo" maxlength="60" autocomplete="off" placeholder="Festa do bairro"></div>
    <div class="campo"><label for="lk-slug">Endereço</label><p class="dica" id="lk-slug-d">Letras sem acento, números e hífen.</p><input id="lk-slug" maxlength="40" autocomplete="off" spellcheck="false" aria-describedby="lk-slug-d lk-slug-r"><p class="retorno" id="lk-slug-r" aria-live="polite"></p></div>
    <div class="campo" data-perfil hidden><label for="lk-perfil">Perfil escolhido</label><p class="dica" id="lk-perfil-d">O convite não dá acesso ao app. Quem entra vira pessoa da rede. Para dar o acesso, inclua a pessoa em Gestão, Equipe, com este perfil.</p><select id="lk-perfil" aria-describedby="lk-perfil-d"></select></div>
    ${total ? `<div class="campo" data-dono><label for="lk-dono">Dono do convite <span class="opc">(opcional)</span></label><p class="dica" id="lk-dono-d">Quem entra pelo link fica na rede do dono. Sem dono, fica na rede da campanha.</p><input id="lk-dono" type="search" autocomplete="off" aria-describedby="lk-dono-d" placeholder="Busque pelo nome"><ul class="linhas-simples lk-donos" aria-live="polite"></ul><p class="retorno" id="lk-dono-r"></p></div>` : ''}
    <div class="campo"><label for="lk-validade">Vale até <span class="opc">(opcional)</span></label><input id="lk-validade" type="date"></div>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Criar convite</button></form>`);
  const j = abrirJanela({ titulo: 'Criar convite', conteudo: form, origem });
  const rotulo = form.querySelector('#lk-rotulo');
  const slug = form.querySelector('#lk-slug');
  const retornoSlug = form.querySelector('#lk-slug-r');
  const erro = form.querySelector('[role="alert"]');
  const ok = form.querySelector('[type="submit"]');
  let estado = { livre: false, slug: '' };
  let dono = null;
  let slugTocado = false;

  // o endereço final aparece enquanto a pessoa digita; o banco diz se está livre
  let espera, pedido = 0;
  async function conferirSlug() {
    const n = normSlug(slug.value);
    if (!slug.value.trim()) { retornoSlug.className = 'retorno'; retornoSlug.textContent = ''; estado = { livre: false }; return; }
    if (n.erro) { retornoSlug.className = 'retorno erro'; retornoSlug.textContent = n.erro; slug.setAttribute('aria-invalid', 'true'); estado = { livre: false }; return; }
    const meu = ++pedido;
    retornoSlug.className = 'retorno';
    retornoSlug.innerHTML = `Endereço final: <b>${linkHtml(urlDoLink(n.valor))}</b>. Conferindo.`;
    try {
      const r = await dados.slug_livre(n.valor);
      if (meu !== pedido) return;
      estado = { livre: r.livre, slug: r.slug || n.valor };
      if (r.livre) {
        slug.removeAttribute('aria-invalid');
        retornoSlug.innerHTML = `Endereço final: <b>${linkHtml(urlDoLink(estado.slug))}</b>. Livre.`;
      } else {
        slug.setAttribute('aria-invalid', 'true');
        retornoSlug.className = 'retorno erro';
        retornoSlug.textContent = r.mensagem || 'Este endereço não pode ser usado.';
        if (r.sugestao) {
          const s = html(`<button type="button" class="bt link">Usar ${esc(r.sugestao)}</button>`);
          s.addEventListener('click', () => { slug.value = r.sugestao; slugTocado = true; conferirSlug(); slug.focus(); });
          retornoSlug.append(' ', s);
        }
      }
    } catch (e) { if (meu === pedido) { retornoSlug.className = 'retorno erro'; retornoSlug.textContent = e.message; } }
  }
  const agendar = () => { clearTimeout(espera); espera = setTimeout(conferirSlug, 300); };
  slug.addEventListener('input', () => { slugTocado = true; agendar(); });
  // sem endereço escrito à mão, o endereço sai do nome
  rotulo.addEventListener('input', () => { if (!slugTocado) { slug.value = rotulo.value.trim() ? slugDoNome(rotulo.value) : ''; agendar(); } });

  // tipo Equipe pede o perfil
  form.querySelectorAll('[name="tipo"]').forEach((r) => r.addEventListener('change', async () => {
    const equipe = form.querySelector('[name="tipo"]:checked').value === 'equipe';
    const caixa = form.querySelector('[data-perfil]');
    caixa.hidden = !equipe;
    form.querySelector('[data-dono]').hidden = equipe;
    if (equipe && !caixa.querySelector('option')) {
      try {
        const perfis = await dados.perfil_listar(ctx.acesso);
        caixa.querySelector('select').innerHTML = perfis.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('');
      } catch (e) { erro.textContent = e.message; }
    }
  }));

  // dono escolhido pela busca, entre as pessoas da rede
  const buscaDono = form.querySelector('#lk-dono');
  if (buscaDono) {
    const ul = form.querySelector('.lk-donos');
    const escolhido = form.querySelector('#lk-dono-r');
    let esperaDono;
    buscaDono.addEventListener('input', () => {
      clearTimeout(esperaDono);
      const texto = buscaDono.value.trim();
      if (texto.length < 2) { ul.innerHTML = ''; return; }
      esperaDono = setTimeout(async () => {
        try {
          const r = await dados.pessoas_listar(ctx.acesso, { texto }, 1);
          ul.innerHTML = r.linhas.length ? '' : '<li class="apoio">Nenhuma pessoa com este nome.</li>';
          for (const p of r.linhas.slice(0, 6)) {
            const li = html(`<li><span>${esc(p.nome)}<span class="t-legenda"> ${esc(p.municipio)}</span></span><button type="button" class="bt sec">Escolher</button></li>`);
            li.querySelector('button').addEventListener('click', () => {
              dono = p.id;
              ul.innerHTML = '';
              buscaDono.value = '';
              escolhido.innerHTML = `Dono: <b>${esc(p.nome)}</b>. `;
              const tirar = html('<button type="button" class="bt link">Tirar o dono</button>');
              tirar.addEventListener('click', () => { dono = null; escolhido.textContent = ''; buscaDono.focus(); });
              escolhido.append(tirar);
            });
            ul.append(li);
          }
        } catch (e) { ul.innerHTML = `<li class="retorno erro">${esc(e.message)}</li>`; }
      }, 250);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    if (rotulo.value.trim().length < 2) { erro.textContent = 'Digite o nome do convite.'; return rotulo.focus(); }
    clearTimeout(espera);
    await conferirSlug();
    if (!estado.livre) { erro.textContent = 'Escolha um endereço livre.'; return slug.focus(); }
    const tipo = form.querySelector('[name="tipo"]:checked')?.value || 'nomeado';
    const perfil = tipo === 'equipe' ? form.querySelector('#lk-perfil').value || null : null;
    if (tipo === 'equipe' && !perfil) { erro.textContent = 'Escolha o perfil.'; return; }
    const dia = form.querySelector('#lk-validade').value;
    ok.disabled = true;
    try {
      await dados.link_criar(ctx.acesso, estado.slug, tipo, rotulo.value.trim(), tipo === 'nomeado' ? dono : null, perfil, dia ? `${dia}T23:59:59-03:00` : null);
      j.fechar();
      avisar(`Convite ${estado.slug} criado.`);
      depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  rotulo.focus();
}
