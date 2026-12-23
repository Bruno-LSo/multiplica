/* web/js/telas/convites.js
   Convites da candidatura (Acesso total e Liderança), com link_listar:
   Seu link (copiar, WhatsApp, QR); links nomeados com endereço próprio (slug_livre enquanto digita, link_criar);
   links de equipe com perfil (só Acesso total); visitas e cadastros de cada link, com a conta de cada dia.
   O número de cadastros abre as pessoas que entraram pelo link; cada dia abre as que entraram naquele dia.
   Desativar espera o aviso: "Desfazer" cancela. Link desativado e ainda no prazo tem "Reativar" (link_reativar). */
import dados from '../dados.js';
import { esc, html, fNum, fDia, plural, linkHtml } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { normSlug, slugDoNome } from '../regras.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { cartaoLink, urlDoLink } from './inicio.js';
import { AJUDAS } from './ajudas.js';

const fData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

export async function telaConvites(alvo, ctx) {
  const links = await dados.link_listar(ctx.acesso);
  const recarregar = () => telaConvites(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Convites</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  const partes = [html('<h1>Convites</h1>')];

  // seu link: o link pessoal; no Acesso total sem link pessoal, o link da campanha
  const pessoal = links.find((l) => l.tipo === 'pessoal' && l.ativo);
  const daCampanha = links.find((l) => l.tipo === 'nomeado' && !l.dono && l.ativo);
  const meu = pessoal || daCampanha;
  if (meu) partes.push(secao(pessoal ? 'Seu link' : 'Link da campanha', AJUDAS.seuLink, cartaoLink(meu.slug)));

  const criar = html('<button type="button" class="bt bt-topo" data-acao="criar-link">Criar link</button>');
  criar.addEventListener('click', () => janelaCriar({ ctx, origem: criar, depois: recarregar }));
  const nomeados = links.filter((l) => l.tipo === 'nomeado' && l !== meu);
  const equipe = links.filter((l) => l.tipo === 'equipe');
  partes.push(secao('Links nomeados', AJUDAS.links, criar, grupo(nomeados.filter((l) => l.ativo), ctx, recarregar, 'Nenhum link nomeado ainda. Crie um para um evento, um lugar ou uma pessoa.')));
  if (ctx.tipo === 'total') partes.push(secao('Links de equipe', AJUDAS.equipeLinks, grupo(equipe.filter((l) => l.ativo), ctx, recarregar, 'Nenhum link de equipe ainda. Crie um em Criar link e escolha o tipo Equipe.')));
  const parados = [...nomeados, ...equipe].filter((l) => !l.ativo);
  if (parados.length) {
    const d = html(`<details class="desativados"><summary>Links desativados: ${fNum.format(parados.length)}</summary></details>`);
    d.append(grupo(parados, ctx, recarregar, ''));
    partes.push(d);
  }
  alvo.replaceChildren(...partes);
}

function grupo(links, ctx, recarregar, vazio) {
  if (!links.length) return html(`<p class="apoio">${esc(vazio)}</p>`);
  const g = html('<div class="links"></div>');
  for (const l of links) g.append(cartaoDoLink(l, ctx, recarregar));
  return g;
}

function cartaoDoLink(l, ctx, recarregar) {
  const vencido = l.vencido ?? (!!l.validade && new Date(l.validade) < new Date());
  const detalhes = [
    l.dono_nome ? `Dono: ${l.dono_nome}` : (l.tipo === 'nomeado' ? 'Dono: a campanha' : ''),
    l.perfil ? `Perfil: ${l.perfil}` : '',
    l.validade ? `Vale até ${fData.format(new Date(l.validade))}` : 'Sem prazo',
    l.ativo ? '' : (vencido ? 'Vencido' : 'Desativado'),
  ].filter(Boolean).join('. ');
  const c = html(`<article class="cartao link-cartao${l.ativo ? '' : ' parado'}"><div class="cab"><b>${esc(l.rotulo || l.slug)}</b><span class="link-endereco">${linkHtml(urlDoLink(l.slug))}</span><span class="apoio">${esc(detalhes)}.</span></div>
    <dl class="mini-numeros"><div><dt>Visitas</dt><dd>${fNum.format(l.visitas ?? 0)}</dd></div><div><dt>Cadastros</dt><dd>${l.cadastros ? `<button type="button" class="bt link num-bt" aria-label="Ver ${esc(plural(l.cadastros, 'pessoa que entrou', 'pessoas que entraram'))} pelo link ${esc(l.slug)}">${fNum.format(l.cadastros)}</button>` : '0'}</dd></div></dl></article>`);
  c.querySelector('.num-bt')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { link: l.slug }, titulo: `Cadastros pelo link ${l.slug}`, origem: e.currentTarget }));
  const dias = (l.dias || []).filter((d) => d.visitas || d.cadastros);
  if (dias.length) {
    const det = html(`<details class="dias-link"><summary>Ver por dia</summary><table class="tabela compacta"><thead><tr><th scope="col">Dia</th><th scope="col" class="num">Visitas</th><th scope="col" class="num">Cadastros</th></tr></thead>
      <tbody>${[...dias].reverse().map((d) => `<tr><td data-rotulo="Dia">${esc(fDia(d.dia))}</td><td class="num" data-rotulo="Visitas">${fNum.format(d.visitas)}</td><td class="num" data-rotulo="Cadastros">${d.cadastros ? `<button type="button" class="bt link num-bt" data-dia="${esc(d.dia)}" aria-label="Ver ${esc(plural(d.cadastros, 'pessoa que entrou', 'pessoas que entraram'))} pelo link ${esc(l.slug)} em ${esc(fDia(d.dia))}">${fNum.format(d.cadastros)}</button>` : '0'}</td></tr>`).join('')}</tbody></table></details>`);
    // cada dia abre as pessoas que entraram pelo link naquele dia
    det.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => abrirListaPessoas({ ctx, filtro: { link: l.slug, entrada_de: b.dataset.dia, entrada_ate: b.dataset.dia },
      titulo: `Cadastros pelo link ${l.slug} em ${fDia(b.dataset.dia)}`, origem: b })));
    c.append(det);
  }
  if (l.ativo) {
    const b = html('<button type="button" class="bt sec">Desativar</button>');
    b.addEventListener('click', () => {
      c.classList.add('saindo');
      b.disabled = true;
      avisar(`Link ${l.slug} desativado.`, {
        aoConfirmar: () => dados.link_desativar(ctx.acesso, l.slug).then(recarregar).catch((e) => { c.classList.remove('saindo'); b.disabled = false; avisar(`Não foi possível gravar. ${e.message}`); }),
        aoDesfazer: () => { c.classList.remove('saindo'); b.disabled = false; },
      });
    });
    const acoes = html('<div class="acoes"></div>');
    acoes.append(b);
    c.append(acoes);
  } else if (!vencido) {
    // link vencido não volta a valer; o resto reativa
    const b = html('<button type="button" class="bt sec">Reativar</button>');
    b.addEventListener('click', async () => {
      b.disabled = true;
      try { await dados.link_reativar(ctx.acesso, l.slug); avisar(`Link ${l.slug} reativado.`); recarregar(); } catch (e) { b.disabled = false; avisar(`Não foi possível gravar. ${e.message}`); }
    });
    const acoes = html('<div class="acoes"></div>');
    acoes.append(b);
    c.append(acoes);
  }
  return c;
}

/* ---------- Criar link ---------- */
function janelaCriar({ ctx, origem, depois }) {
  const total = ctx.tipo === 'total';
  const form = html(`<form class="secao form-link" novalidate>
    ${total ? `<fieldset class="campo"><legend>Tipo de link</legend><div class="acoes"><label class="caixa"><input type="radio" name="tipo" value="nomeado" checked><span>Nomeado: para um evento, lugar ou pessoa</span></label>
      <label class="caixa"><input type="radio" name="tipo" value="equipe"><span>Equipe: dá acesso ao app com um perfil</span></label></div></fieldset>` : ''}
    <div class="campo"><label for="lk-rotulo">Nome do link</label><input id="lk-rotulo" maxlength="60" autocomplete="off" placeholder="Festa do bairro"></div>
    <div class="campo"><label for="lk-slug">Endereço</label><p class="dica" id="lk-slug-d">Letras sem acento, números e hífen.</p><input id="lk-slug" maxlength="40" autocomplete="off" spellcheck="false" aria-describedby="lk-slug-d lk-slug-r"><p class="retorno" id="lk-slug-r" aria-live="polite"></p></div>
    <div class="campo" data-perfil hidden><label for="lk-perfil">Perfil de quem entra</label><select id="lk-perfil"></select></div>
    ${total ? `<div class="campo" data-dono><label for="lk-dono">Dono do link <span class="opc">(opcional)</span></label><p class="dica" id="lk-dono-d">Quem entra pelo link fica na rede do dono. Sem dono, fica na rede da campanha.</p><input id="lk-dono" type="search" autocomplete="off" aria-describedby="lk-dono-d" placeholder="Busque pelo nome"><ul class="linhas-simples lk-donos" aria-live="polite"></ul><p class="retorno" id="lk-dono-r"></p></div>` : ''}
    <div class="campo"><label for="lk-validade">Vale até <span class="opc">(opcional)</span></label><input id="lk-validade" type="date"></div>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Criar link</button></form>`);
  const j = abrirJanela({ titulo: 'Criar link', conteudo: form, origem });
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
    if (rotulo.value.trim().length < 2) { erro.textContent = 'Digite o nome do link.'; return rotulo.focus(); }
    clearTimeout(espera);
    await conferirSlug();
    if (!estado.livre) { erro.textContent = 'Escolha um endereço livre.'; return slug.focus(); }
    const tipo = form.querySelector('[name="tipo"]:checked')?.value || 'nomeado';
    const perfil = tipo === 'equipe' ? form.querySelector('#lk-perfil').value || null : null;
    if (tipo === 'equipe' && !perfil) { erro.textContent = 'Escolha o perfil de quem entra.'; return; }
    const dia = form.querySelector('#lk-validade').value;
    ok.disabled = true;
    try {
      await dados.link_criar(ctx.acesso, estado.slug, tipo, rotulo.value.trim(), tipo === 'nomeado' ? dono : null, perfil, dia ? `${dia}T23:59:59-03:00` : null);
      j.fechar();
      avisar(`Link ${estado.slug} criado.`);
      depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  rotulo.focus();
}
