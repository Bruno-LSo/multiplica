/* web/js/telas/organizacao.js
   Telas do Partido e da Frente (seção 8.6). Candidaturas (organizacao_resumo): os números de cada candidatura,
   cada um abre a lista por município; "Abrir candidatura" entra nela como Acesso total, pela organização.
   Nova candidatura (organizacao_candidatura_criar) com o primeiro acesso e a senha 1 vez. Mudar dados
   (organizacao_candidatura_ajustar): cargo, ano da eleição, estado, cidade e, no Partido, o número; na Frente, sem partido nem número.
   O ano da eleição vem do banco pelo cargo (listas_cadastro, eleicoes), e a pessoa pode trocar.
   Convites da organização: o link de candidatura, que a candidatura existente cola em Gestão, Frente, para entrar.
   Marca (Partido e Frente, organizacao_ajustar): a marca, o nome do responsável (só Frente) ou nada, com a prévia do convite.
   Na Frente, nenhum partido nem número de urna aparece. */
import dados from '../dados.js';
import { fNum, plural } from '../formato.js';
import { tituloCriado } from '../regras.js';
import { esc, html, linkHtml } from '../util.js';
import { Numero } from '../componentes/numero.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { Painel } from '../componentes/cabecalho.js';
import { acoesDoLink } from '../componentes/acoes-link.js';
import { Passos } from '../componentes/passos.js';
import { PreviaConvite } from '../componentes/previa.js';
import { soLer } from '../componentes/so-ler.js';
import { mostrarSenhaInicial } from '../componentes/senha-inicial.js';
import { CamposCandidatura } from '../campos/candidatura.js';
import { FinalDoLink } from '../campos/final-do-link.js';
import { linhaCandidatura } from '../apresentacao.js';
import { grupoExibicao } from '../exibicao.js';
import { abrirNumero } from './abrir-lista.js';
import { AJUDAS } from './ajudas.js';
import { abrirMudarDados } from './mudar-dados.js';
import { botaoMudarLink } from './mudar-link.js';
import { secao } from '../componentes/secao.js';
import { CHAVE_ACESSO, CHAVE_ORIGEM, NOME_PRODUTO, enderecoDoConvite } from '../config.js';

// entra na candidatura como Acesso total, pela organização: o acesso é o id da campanha; a volta guarda a organização
function abrirCandidatura(ctx, campanhaId) {
  sessionStorage.setItem(CHAVE_ORIGEM, ctx.acesso);
  sessionStorage.setItem(CHAVE_ACESSO, campanhaId);
  location.href = 'app.html#/hoje';
  location.reload();
}

/* ---------- Candidaturas ---------- */
export async function telaCandidaturas(alvo, ctx) {
  const d = await dados.organizacao_resumo(ctx.acesso);
  const nomeOrg = ctx.nome || d.organizacao?.organizacao?.nome || 'Organização'; // na Frente, o nome do convite pode ser o do responsável
  const podeAbrir = ctx.pode.abrirCandidatura;
  const frente = d.organizacao?.contexto === 'frente';
  const recarregar = () => telaCandidaturas(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Candidaturas</h1>'), Estado.falha(e, recarregar, 'as candidaturas')));
  const lista = html('<div class="candidaturas"></div>');
  for (const c of d.candidaturas || []) {
    const a = c.apresentacao || {};
    const card = html(`<article class="cartao candidatura-linha" data-campanha="${esc(c.campanha_id)}"><div class="cab"><b>${esc(a.nome_urna || a.nome || 'Candidatura')}</b><span class="apoio">${esc(linhaCandidatura(a))}</span></div></article>`);
    const g = html('<div class="numeros"></div>');
    for (const n of c.numeros || []) g.append(Numero({ rotulo: n.rotulo, valor: n.valor, medida: n.medida, aoClicar: (b) => abrirNumero({ ctx, numero: n, origem: b, campanha: c.campanha_id }) }));
    card.append(g);
    if (podeAbrir) {
      const b = html(`<button type="button" class="bt sec">Abrir candidatura</button>`);
      b.setAttribute('aria-label', `Abrir candidatura de ${a.nome_urna || a.nome || 'nome não informado'}`);
      b.addEventListener('click', () => abrirCandidatura(ctx, c.campanha_id));
      const acoes = html('<div class="acoes"></div>');
      acoes.append(b);
      if (ctx.pode.tudo) {
        const nomeC = a.nome_urna || a.nome || 'esta candidatura';
        const m = html('<button type="button" class="bt sec">Mudar dados</button>');
        m.setAttribute('aria-label', `Mudar dados de ${nomeC}`);
        m.addEventListener('click', () => abrirMudarDados({ nome: nomeC, origem: m, partido: frente ? false : 'ler', numero: !frente,
          inicial: { partido_sigla: a.partido?.sigla, cargo: a.cargo, ufs: a.ufs, municipio_nome: a.municipio, numero: a.numero, eleicao_ano: a.eleicao_ano },
          gravar: (p) => dados.organizacao_candidatura_ajustar(ctx.acesso, c.campanha_id, p), depois: recarregar }));
        acoes.append(m);
      }
      card.append(acoes);
    }
    lista.append(card);
  }
  const topo = html('<div class="secao-topo"><h1>Candidaturas</h1></div>');
  if (ctx.pode.tudo) {
    const nova = html('<button type="button" class="bt bt-topo" data-acao="nova-candidatura">Nova candidatura</button>');
    nova.addEventListener('click', () => janelaNova({ ctx, frente, origem: nova, depois: recarregar }));
    topo.append(nova);
  }
  const corpo = (d.candidaturas || []).length ? lista : Estado.vazio({ titulo: 'Nenhuma candidatura ainda', texto: !ctx.pode.tudo ? 'Peça a quem tem Acesso total para criar a primeira.' : 'Crie a primeira em Nova candidatura, ou mande o convite da organização a uma candidatura que já existe.' });
  alvo.replaceChildren(topo, html(`<p class="t-abertura">${esc(nomeOrg)}. ${esc(plural((d.candidaturas || []).length, 'candidatura', 'candidaturas'))}. Cada número abre a lista por município.</p>`),
    secao('Números por candidatura', AJUDAS.candidaturas, corpo));
}

/* ---------- Nova candidatura ---------- */
function janelaNova({ ctx, frente, origem, depois }) {
  const form = html('<form class="secao form-candidatura" novalidate></form>');
  const $ = (s) => form.querySelector(s);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const campos = CamposCandidatura({ id: 'nc', numero: !frente, ano: true });
  const link = FinalDoLink({ id: 'nc-slug', titulo: 'Link para as pessoas entrarem na rede desta candidatura' });
  const vazio = (lista) => { const f = lista.find(([s]) => !$(s).value.trim()); return f ? [f[1], $(f[0])] : null; };
  Passos(form, { erro, enviar: html('<button type="submit" class="bt">Criar candidatura</button>'), passos: [
    { nome: 'Quem concorre', els: [html('<div class="campo"><label for="nc-nome">Nome completo de quem concorre</label><input id="nc-nome" maxlength="80" autocomplete="off"></div>'), html('<div class="campo"><label for="nc-urna">Nome de urna</label><input id="nc-urna" maxlength="60" autocomplete="off"></div>')],
      conferir: () => vazio([['#nc-nome', 'Digite o nome completo de quem concorre.'], ['#nc-urna', 'Digite o nome de urna.']]) },
    { nome: 'Cargo e lugar', els: [campos.el], conferir: () => { const c = campos.ler(); return c.erro ? [c.erro, { focus: () => c.focar() }] : null; } },
    { nome: 'Convite e primeiro acesso', els: [link.el,
      html(`<fieldset class="campo"><legend>Primeiro acesso da candidatura</legend><p class="dica">Esta pessoa entra como Acesso total e recebe a senha inicial.</p>
      <div class="campo"><label for="nc-adm-nome">Nome completo</label><input id="nc-adm-nome" maxlength="80" autocomplete="off"></div>
      <div class="campo"><label for="nc-adm-email">E-mail</label><input id="nc-adm-email" type="email" inputmode="email" autocomplete="off"></div></fieldset>`)],
      conferir: () => { const s = link.ler(); return s.erro ? [s.erro, { focus: link.abrir }] : vazio([['#nc-adm-nome', 'Digite o nome do primeiro acesso.'], ['#nc-adm-email', 'Digite o e-mail do primeiro acesso.']]); } }] });
  const j = abrirJanela({ titulo: 'Nova candidatura', conteudo: form, origem });
  link.seguir($('#nc-urna'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = { nome: $('#nc-nome').value.trim(), nome_urna: $('#nc-urna').value.trim(), ...campos.ler().valor, slug: link.ler().valor };
    const ok = $('[type="submit"]');
    ok.disabled = true;
    try {
      const email = $('#nc-adm-email').value.trim();
      const r = await dados.organizacao_candidatura_criar(ctx.acesso, d, $('#nc-adm-nome').value.trim(), email);
      j.fechar();
      mostrarSenhaInicial({ titulo: tituloCriado('candidatura', d.nome_urna), email, senha: r.senha_inicial, conta_nova: r.conta_nova, repetida: r.repetida, aviso: r.aviso_email, aoFechar: depois,
        gerar: async () => { // a organização entra na candidatura como Acesso total: o acesso é o id da campanha
          const c = (await dados.organizacao_resumo(ctx.acesso)).candidaturas.find((x) => x.apresentacao?.nome_urna === d.nome_urna);
          return dados.equipe_senha_nova(c.campanha_id, (await dados.equipe_listar(c.campanha_id)).find((m) => m.email === email.toLowerCase()).id);
        } });
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; if (/^slug_/.test(ex.codigo)) link.abrir(); }
  });
  $('#nc-nome').focus();
}

/* ---------- Convites da organização ---------- */
export async function telaConvitesOrg(alvo, ctx, params) {
  const links = await dados.link_listar(ctx.acesso);
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Convites', ajuda: AJUDAS.convitesOrg, medida: ['convite', 'convites'], busca: 'Buscar por nome ou link', exemploBusca: 'Nome ou link',
    linhas: links.map((l) => ({ ...l, id: l.slug, nome: `${l.rotulo || 'Convite de candidatura'} ${l.slug}`, situacao: l.ativo ? 'ativo' : 'pausado' })),
    toques: [{ campo: 'situacao', valor: 'ativo', nome: 'Ativos' }, { campo: 'situacao', valor: 'pausado', nome: 'Pausados' }],
    cartao: (l) => {
      const url = enderecoDoConvite(l.slug);
      const c = html(`<article class="cartao link-cartao${l.ativo ? '' : ' parado'}" data-link="${esc(l.slug)}"><div class="cab"><b>${esc(l.rotulo || 'Convite de candidatura')}</b><span class="situacao ${l.situacao}">${l.ativo ? 'Ativo' : 'Pausado'}</span><span class="link-endereco">${linkHtml(url)}</span>
        <span class="apoio">De candidatura. Dono: ${esc(ctx.nome || 'a organização')}. O link não liga a candidatura sozinho.</span>
        <span class="apoio">Para ligar, quem coordena a candidatura abre o link, entra na ${NOME_PRODUTO} e confirma em Gestão, Frente.</span></div>
        <dl class="mini-numeros"><div><dt>Visitas ao link</dt><dd>${fNum(l.visitas ?? 0)}</dd></div></dl><div class="acoes"></div></article>`);
      if (l.ativo) c.querySelector('.acoes').append(...acoesDoLink(url, { mensagem: `Para ligar a sua candidatura, abra este link, entre na ${NOME_PRODUTO} e confirme em Gestão, Frente:`, tituloQr: 'QR do convite de candidatura' }));
      if (ctx.pode.convites) c.querySelector('.acoes').append(botaoMudarLink({ acesso: ctx.acesso, slug: l.slug, classe: 'bt sec', titulo: 'Link para ligar candidaturas a esta organização', depois: () => telaConvitesOrg(alvo, ctx, params) }));
      return c;
    },
    vazio: { titulo: 'Nenhum convite de candidatura', texto: 'Peça o convite de candidatura à administração da plataforma.' } }));
}

/* ---------- Marca (Partido e Frente, D21) ---------- */
export async function telaMarca(alvo, ctx) {
  const d = await dados.organizacao_resumo(ctx.acesso);
  const a = d.organizacao || {};
  const tipo = a.contexto === 'frente' ? 'frente' : 'partido';
  const daOrg = tipo === 'frente' ? 'da Frente' : 'do Partido';
  // a escolha vem do banco (exibicao, versão 5); sem ela, o nome que o convite mostra diz qual é
  const nomeVisto = a.organizacao?.nome || '';
  const atual = d.exibicao || (!nomeVisto ? 'nada' : nomeVisto === ctx.nome || tipo === 'partido' ? 'marca' : 'responsavel');
  // os campos do convite são da candidatura: a organização entra nela pelo id. Sem essa leitura, a prévia diz só o que todo convite pede
  const primeira = d.candidaturas?.[0], campos = primeira ? await dados.campanha_abrir(primeira.campanha_id).then((c) => c.campos_cadastro, () => null) : null;
  const exemplo = primeira?.apresentacao || { nome_urna: 'Nome da candidatura', cargo: 'Vereador', eleicao_ano: (await dados.listas_cadastro().catch(() => null))?.eleicoes?.vereador };
  const form = html(`<form class="form-marca" novalidate>
    ${grupoExibicao(tipo, atual)}
    <div class="campo" data-marca><label for="mc-marca">Nome da marca</label><input id="mc-marca" maxlength="80" autocomplete="off" value="${esc(atual === 'marca' && nomeVisto ? nomeVisto : d.organizacao_nome || ctx.nome || '')}"></div>
    ${tipo === 'frente' ? `<div class="campo" data-responsavel><label for="mc-resp">Nome do responsável</label><input id="mc-resp" maxlength="80" autocomplete="off" value="${esc(atual === 'responsavel' ? nomeVisto : '')}"></div>` : ''}
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Gravar a marca</button></form>`);
  const previa = PreviaConvite();
  const escolha = () => form.querySelector('[name="exibicao"]:checked').value;
  const atualizar = () => {
    const e = escolha();
    form.querySelector('[data-marca]').hidden = e !== 'marca';
    const resp = form.querySelector('[data-responsavel]');
    if (resp) resp.hidden = e !== 'responsavel';
    const nome = e === 'marca' ? form.querySelector('#mc-marca').value.trim() : e === 'responsavel' ? form.querySelector('#mc-resp').value.trim() : '';
    previa.mostrar({ a: { contexto: tipo, organizacao: nome ? { nome } : null, candidatura: exemplo }, campos });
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
  if (!ctx.pode.marca) soLer(form);
  const duas = html('<div class="com-previa"></div>');
  duas.append(form, previa);
  alvo.replaceChildren(html('<h1>Marca</h1>'), html(`<p class="t-abertura">O que aparece ${daOrg} para os candidatos e no convite de cada candidatura.</p>`), secao('O que aparece', AJUDAS.marca, duas));
}

