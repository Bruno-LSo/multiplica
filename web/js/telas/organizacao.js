/* web/js/telas/organizacao.js
   Telas do Partido e da Frente (seção 8.6). Candidaturas (organizacao_resumo): os números de cada candidatura,
   cada um abre a lista por município; "Abrir candidatura" entra nela como Acesso total, pela organização.
   Nova candidatura (organizacao_candidatura_criar) com o primeiro acesso e a senha 1 vez.
   Convites da organização: o link de candidatura, que a candidatura existente cola em Ajustes para entrar.
   Marca (só Frente, organizacao_ajustar): a marca, o nome do responsável ou nada, com a prévia do convite.
   Na Frente, nenhum partido nem número de urna aparece. */
import dados from '../dados.js';
import { esc, html, fNum, plural, linkHtml, anunciar } from '../util.js';
import { Numero } from '../componentes/numero.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { qrSvg } from '../componentes/qr.js';
import { PreviaConvite } from '../componentes/previa.js';
import { mostrarSenhaInicial } from '../componentes/senha-inicial.js';
import { ligarCombo } from '../campos/combo.js';
import { CARGOS } from '../referencias.js';
import { normSlug, slugDoNome } from '../regras.js';
import { linhaCandidatura } from '../apresentacao.js';
import { abrirNumero } from './abrir-lista.js';
import { urlDoLink } from './inicio.js';
import { AJUDAS } from './ajudas.js';
import { CHAVE_ACESSO } from '../componentes/escolha-acesso.js';

export { CHAVE_ACESSO };
export const CHAVE_ORIGEM = 'multiplica.origem';

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// entra na candidatura como Acesso total, pela organização: o acesso é o id da campanha; a volta guarda a organização
export function abrirCandidatura(ctx, campanhaId) {
  sessionStorage.setItem(CHAVE_ORIGEM, ctx.acesso);
  sessionStorage.setItem(CHAVE_ACESSO, campanhaId);
  location.href = 'app.html#/inicio';
  location.reload();
}

/* ---------- Candidaturas ---------- */
export async function telaCandidaturas(alvo, ctx) {
  // a primeira visita usa o resumo que a casca já leu; as outras leem de novo
  const d = ctx.tomarResumo?.() || await dados.organizacao_resumo(ctx.acesso);
  const nomeOrg = ctx.nome || d.organizacao?.organizacao?.nome || 'Organização'; // na Frente, o nome do convite pode ser o do responsável
  const podeAbrir = ctx.perfilTipo !== 'organizacao';
  const recarregar = () => telaCandidaturas(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Candidaturas</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  const lista = html('<div class="candidaturas"></div>');
  for (const c of d.candidaturas || []) {
    const a = c.apresentacao || {};
    const card = html(`<article class="cartao candidatura-linha" data-campanha="${esc(c.campanha_id)}"><div class="cab"><b>${esc(a.nome_urna || a.nome || 'Candidatura')}</b><span class="apoio">${esc(linhaCandidatura(a))}</span></div></article>`);
    const g = html('<div class="numeros"></div>');
    for (const n of c.numeros || []) g.append(Numero({ rotulo: n.rotulo, valor: n.valor, medida: n.medida, aoClicar: (b) => abrirNumero({ ctx, numero: n, origem: b, campanha: c.campanha_id }) }));
    card.append(g);
    if (podeAbrir) {
      const b = html(`<button type="button" class="bt sec">Abrir candidatura</button>`);
      b.setAttribute('aria-label', `Abrir a candidatura de ${a.nome_urna || 'esta candidatura'}`);
      b.addEventListener('click', () => abrirCandidatura(ctx, c.campanha_id));
      const acoes = html('<div class="acoes"></div>');
      acoes.append(b);
      card.append(acoes);
    }
    lista.append(card);
  }
  const topo = html('<div class="secao-topo"><h1>Candidaturas</h1></div>');
  if (ctx.perfilTipo === 'acesso_total') {
    const nova = html('<button type="button" class="bt bt-topo">Nova candidatura</button>');
    nova.addEventListener('click', () => janelaNova({ ctx, frente: d.organizacao?.contexto === 'frente', origem: nova, depois: recarregar }));
    topo.append(nova);
  }
  const corpo = (d.candidaturas || []).length ? lista : Estado.vazio({ titulo: 'Nenhuma candidatura ainda', texto: 'Crie a primeira em Nova candidatura, ou mande o convite da organização a uma candidatura que já existe.' });
  alvo.replaceChildren(topo, html(`<p class="t-abertura">${esc(nomeOrg)}. ${esc(plural((d.candidaturas || []).length, 'candidatura', 'candidaturas'))}. Cada número abre a lista por município.</p>`),
    secao('Números por candidatura', AJUDAS.candidaturas, corpo));
}

/* ---------- Nova candidatura ---------- */
function janelaNova({ ctx, frente, origem, depois }) {
  const form = html(`<form class="secao form-candidatura" novalidate>
    <div class="campo"><label for="nc-nome">Nome completo de quem concorre</label><input id="nc-nome" maxlength="80" autocomplete="off"></div>
    <div class="campo"><label for="nc-urna">Nome de urna</label><input id="nc-urna" maxlength="60" autocomplete="off"></div>
    <div class="campo"><label for="nc-cargo">Cargo</label><select id="nc-cargo"><option value="">Escolha o cargo</option>${CARGOS.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></div>
    <div class="campo"><label for="nc-uf">Estado</label><select id="nc-uf"><option value="">Escolha o estado</option></select></div>
    <div class="campo" data-cidade hidden><label for="nc-cidade">Cidade</label><input id="nc-cidade"><p class="retorno" aria-live="polite"></p></div>
    ${frente ? '' : `<div class="campo"><label for="nc-numero">Número de urna <span class="opc">(opcional)</span></label><input id="nc-numero" inputmode="numeric" maxlength="5" autocomplete="off"></div>`}
    <div class="campo"><label for="nc-slug">Endereço do convite</label><p class="dica" id="nc-slug-d">Letras sem acento, números e hífen.</p><input id="nc-slug" maxlength="40" autocomplete="off" spellcheck="false" aria-describedby="nc-slug-d nc-slug-r"><p class="retorno" id="nc-slug-r" aria-live="polite"></p></div>
    <fieldset class="campo"><legend>Primeiro acesso da candidatura</legend><p class="dica">Esta pessoa entra como Acesso total e recebe a senha inicial.</p>
      <div class="campo"><label for="nc-adm-nome">Nome completo</label><input id="nc-adm-nome" maxlength="80" autocomplete="off"></div>
      <div class="campo"><label for="nc-adm-email">E-mail</label><input id="nc-adm-email" type="email" inputmode="email" autocomplete="off"></div></fieldset>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Criar candidatura</button></form>`);
  const j = abrirJanela({ titulo: 'Nova candidatura', conteudo: form, origem });
  const $ = (s) => form.querySelector(s);
  const erro = $('[role="alert"]');
  dados.listas_cadastro().then((l) => { $('#nc-uf').insertAdjacentHTML('beforeend', l.ufs.map((u) => `<option value="${u.sigla}">${esc(u.nome)}</option>`).join('')); }).catch(() => {});
  let cidade = null;
  ligarCombo({ input: $('#nc-cidade'), buscar: async (q) => (await dados.municipios_buscar(q, $('#nc-uf').value || null)).municipios.map((m) => ({ valor: m.cod, texto: m.nome, extra: m.uf })),
    aoEscolher: (it) => { cidade = it?.valor || null; $('[data-cidade] .retorno').textContent = it ? `Cidade: ${it.texto}.` : ''; } });
  const abrangencia = () => (CARGOS.find(([k]) => k === $('#nc-cargo').value) || [])[2];
  $('#nc-cargo').addEventListener('change', () => { $('[data-cidade]').hidden = abrangencia() !== 'municipio'; });
  let slugTocado = false;
  $('#nc-slug').addEventListener('input', () => { slugTocado = true; });
  $('#nc-urna').addEventListener('input', () => { if (!slugTocado) $('#nc-slug').value = $('#nc-urna').value.trim() ? slugDoNome($('#nc-urna').value) : ''; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const falta = [['#nc-nome', 'Digite o nome completo de quem concorre.'], ['#nc-urna', 'Digite o nome de urna.'], ['#nc-cargo', 'Escolha o cargo.'], ['#nc-uf', 'Escolha o estado.'],
      ['#nc-adm-nome', 'Digite o nome do primeiro acesso.'], ['#nc-adm-email', 'Digite o e-mail do primeiro acesso.']].find(([s]) => !$(s).value.trim());
    if (falta) { erro.textContent = falta[1]; return $(falta[0]).focus(); }
    if (abrangencia() === 'municipio' && !cidade) { erro.textContent = 'Escolha a cidade na lista.'; return $('#nc-cidade').focus(); }
    const s = normSlug($('#nc-slug').value);
    if (s.erro) { erro.textContent = s.erro; return $('#nc-slug').focus(); }
    const d = { nome: $('#nc-nome').value.trim(), nome_urna: $('#nc-urna').value.trim(), cargo: $('#nc-cargo').value, ufs: [$('#nc-uf').value], municipio: cidade, slug: s.valor };
    if (!frente && $('#nc-numero').value.trim()) d.numero = $('#nc-numero').value.trim();
    const ok = $('[type="submit"]');
    ok.disabled = true;
    try {
      const email = $('#nc-adm-email').value.trim();
      const r = await dados.organizacao_candidatura_criar(ctx.acesso, d, $('#nc-adm-nome').value.trim(), email);
      j.fechar();
      mostrarSenhaInicial({ titulo: `Candidatura de ${d.nome_urna} criada`, email, senha: r.senha_inicial, conta_nova: r.conta_nova, aoFechar: depois });
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  $('#nc-nome').focus();
}

/* ---------- Convites da organização ---------- */
export async function telaConvitesOrg(alvo, ctx) {
  const links = await dados.link_listar(ctx.acesso);
  const partes = [html('<h1>Convites</h1>'), html('<p class="t-abertura">O link de candidatura da organização. Mande o link a uma candidatura que já existe.</p>')];
  if (!links.length) { alvo.replaceChildren(...partes, Estado.vazio({ titulo: 'Nenhum link de candidatura', texto: 'Peça o link de candidatura à administração da plataforma.' })); return; }
  const g = html('<div class="links"></div>');
  for (const l of links) {
    const url = urlDoLink(l.slug);
    const c = html(`<article class="cartao link-cartao${l.ativo ? '' : ' parado'}"><div class="cab"><b>${esc(l.rotulo || 'Convite de candidatura')}</b><span class="link-endereco">${linkHtml(url)}</span>
      <span class="apoio">${l.ativo ? 'A candidatura abre o link, ou cola o endereço em Ajustes, e entra na organização.' : 'Desativado.'}</span></div>
      <dl class="mini-numeros"><div><dt>Visitas</dt><dd>${fNum.format(l.visitas ?? 0)}</dd></div></dl>
      <div class="acoes"><button type="button" class="bt" data-copiar>Copiar link</button><button type="button" class="bt sec" data-qr>Mostrar QR</button></div></article>`);
    c.querySelector('[data-copiar]').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(url); b.textContent = 'Link copiado'; anunciar('Link copiado.'); } catch { b.textContent = 'Copie o link acima'; }
    });
    c.querySelector('[data-qr]').addEventListener('click', async (e) => {
      const j = abrirJanela({ titulo: 'QR do convite de candidatura', estreita: true, conteudo: '<div class="qr" aria-busy="true"></div>', origem: e.currentTarget });
      const q = j.corpo.querySelector('.qr');
      q.innerHTML = await qrSvg(url, `QR do link ${url}`);
      q.removeAttribute('aria-busy');
    });
    g.append(c);
  }
  partes.push(secao('Link de candidatura', AJUDAS.convitesOrg, g));
  alvo.replaceChildren(...partes);
}

/* ---------- Marca (só Frente) ---------- */
const EXIBICOES = [['marca', 'A marca da Frente'], ['responsavel', 'O nome do responsável'], ['nada', 'Nada: o convite diz "a coordenação da candidatura"']];

export async function telaMarca(alvo, ctx) {
  const d = await dados.organizacao_resumo(ctx.acesso);
  const a = d.organizacao || {};
  if (a.contexto !== 'frente') {
    alvo.replaceChildren(html('<h1>Marca</h1>'), Estado.semPermissao({ texto: 'Marca é só da Frente. O Partido aparece sempre com a marca do partido.' }));
    return;
  }
  // o banco não devolve a escolha atual: sem nome é "nada"; nome igual ao da Frente é a marca; outro nome é o responsável
  const nomeVisto = a.organizacao?.nome || '';
  const atual = !nomeVisto ? 'nada' : nomeVisto === ctx.nome ? 'marca' : 'responsavel';
  const exemplo = d.candidaturas?.[0]?.apresentacao || { nome_urna: 'Nome da candidatura', cargo: 'Vereador' };
  const form = html(`<form class="form-marca" novalidate>
    <fieldset class="campo"><legend>O que aparece no convite</legend><div class="caixas">${EXIBICOES.map(([k, n]) => `<label class="caixa"><input type="radio" name="exibicao" value="${k}" ${k === atual ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>
    <div class="campo" data-marca><label for="mc-marca">Nome da marca</label><input id="mc-marca" maxlength="80" autocomplete="off" value="${esc(atual === 'marca' ? nomeVisto : ctx.nome || '')}"></div>
    <div class="campo" data-responsavel><label for="mc-resp">Nome do responsável</label><input id="mc-resp" maxlength="80" autocomplete="off" value="${esc(atual === 'responsavel' ? nomeVisto : '')}"></div>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Gravar a marca</button></form>`);
  const previa = PreviaConvite();
  const escolha = () => form.querySelector('[name="exibicao"]:checked').value;
  const atualizar = () => {
    const e = escolha();
    form.querySelector('[data-marca]').hidden = e !== 'marca';
    form.querySelector('[data-responsavel]').hidden = e !== 'responsavel';
    const nome = e === 'marca' ? form.querySelector('#mc-marca').value.trim() : e === 'responsavel' ? form.querySelector('#mc-resp').value.trim() : '';
    previa.mostrar({ a: { contexto: 'frente', organizacao: nome ? { nome } : null, candidatura: exemplo } });
  };
  form.addEventListener('input', atualizar);
  form.addEventListener('change', atualizar);
  atualizar();
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = form.querySelector('[role="alert"]');
    erro.textContent = '';
    const e = escolha();
    const p = { exibicao: e };
    if (e === 'marca') { p.marca_nome = form.querySelector('#mc-marca').value.trim(); if (!p.marca_nome) { erro.textContent = 'Digite o nome da marca.'; return; } }
    if (e === 'responsavel') { p.responsavel_nome = form.querySelector('#mc-resp').value.trim(); if (!p.responsavel_nome) { erro.textContent = 'Digite o nome do responsável.'; return; } }
    try { await dados.organizacao_ajustar(ctx.acesso, p); avisar('Marca gravada. O convite já mostra a escolha.'); } catch (ex) { erro.textContent = ex.message; }
  });
  const duas = html('<div class="com-previa"></div>');
  duas.append(form, previa);
  alvo.replaceChildren(html('<h1>Marca</h1>'), html('<p class="t-abertura">O que aparece da Frente no convite de cada candidatura.</p>'), secao('O que aparece', AJUDAS.marca, duas));
}

