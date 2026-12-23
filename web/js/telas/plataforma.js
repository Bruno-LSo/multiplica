/* web/js/telas/plataforma.js
   Telas da administração da plataforma (decisão D16): Organizações (plataforma_resumo), Acessos (plataforma_acessos)
   e Histórico (plataforma_historico). Cada número soma as candidaturas e abre a lista que dá o mesmo total.
   Criar Frente e Criar Partido trazem o primeiro acesso com a senha 1 vez. Ativar e desativar com "Desfazer".
   Administradores: incluir e tirar; o último não sai. Na Frente, nem partido nem número de urna. */
import dados from '../dados.js';
import { esc, html, fNum, plural, fDataCompleta } from '../util.js';
import { Numero } from '../componentes/numero.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { mostrarSenhaInicial } from '../componentes/senha-inicial.js';
import { ligarCombo } from '../campos/combo.js';
import { PARTIDOS } from '../referencias.js';
import { normSlug, slugDoNome, semAcento } from '../regras.js';
import { janelaIncluir, confirmarSenhaNova } from './equipe.js';
import { ListaHistorico } from './historico.js';
import { AJUDAS } from './ajudas.js';
import { abrirMudarDados } from './mudar-dados.js';
import { linhaNomeCompleto, grupoExibicao } from '../exibicao.js';

const SITUACOES = { ativa: 'Ativa', suspensa: 'Suspensa', encerrada: 'Encerrada' };
const TIPOS_ORG = { partido: 'Partido', frente: 'Frente' };

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// soma de cada número nas candidaturas: o número abre a lista das candidaturas com o mesmo total
function numerosSomados(candidaturas, titulo) {
  const porChave = new Map();
  for (const c of candidaturas) for (const n of c.numeros || []) {
    const x = porChave.get(n.chave) || { ...n, valor: 0 };
    x.valor += n.valor;
    porChave.set(n.chave, x);
  }
  const g = html('<div class="numeros"></div>');
  for (const n of porChave.values()) {
    g.append(Numero({ rotulo: n.rotulo, valor: n.valor, medida: n.medida, descricao: `Soma de ${plural(candidaturas.length, 'candidatura', 'candidaturas')}.`,
      aoClicar: (b) => abrirJanela({ titulo: `${n.rotulo}: ${titulo}`, origem: b, conteudo: Lista({
        fonte: fonteLocal(candidaturas.map((c) => ({ id: c.campanha_id, nome: c.nome_urna, cargo: c.cargo, valor: (c.numeros || []).find((x) => x.chave === n.chave)?.valor || 0 }))),
        medida: ['candidatura', 'candidaturas'], medidaSoma: n.medida === 'pessoas' ? ['pessoa', 'pessoas'] : [n.medida, n.medida], rotuloBusca: 'Buscar pela candidatura',
        colunas: [{ campo: 'nome', nome: 'Candidatura', principal: true }, { campo: 'cargo', nome: 'Cargo' }, { campo: 'valor', nome: n.rotulo, num: true, formato: (l) => fNum.format(l.valor) }] }) }) }));
  }
  return g;
}

// ativar ou desativar com "Desfazer": grava quando o aviso some
function trocarComDesfazer({ el, texto, gravar, depois }) {
  el.classList.add('saindo');
  avisar(texto, { aoConfirmar: () => gravar().then(depois).catch((ex) => { el.classList.remove('saindo'); avisar(`Não foi possível gravar. ${ex.message}`); }), aoDesfazer: () => el.classList.remove('saindo') });
}

function linhaCandidatura(c, depois) {
  const li = html(`<li data-campanha="${esc(c.campanha_id)}"><span class="quem-l"><b>${esc(c.nome_urna)}</b><span>${esc(c.cargo || '')}. ${esc(SITUACOES[c.situacao] || c.situacao)}.</span></span></li>`);
  const ativa = c.situacao === 'ativa';
  const b = html(`<button type="button" class="bt sec">${ativa ? 'Suspender' : 'Ativar'}</button>`);
  b.setAttribute('aria-label', `${ativa ? 'Suspender' : 'Ativar'} a candidatura de ${c.nome_urna}`);
  b.addEventListener('click', () => trocarComDesfazer({ el: li, texto: `Candidatura de ${c.nome_urna} ${ativa ? 'suspensa' : 'ativada'}.`,
    gravar: () => dados.plataforma_candidatura_mudar(c.campanha_id, { situacao: ativa ? 'suspensa' : 'ativa' }), depois }));
  // a plataforma muda partido e número também na Frente; plataforma_resumo só traz o cargo
  const m = html('<button type="button" class="bt sec">Mudar dados</button>');
  m.setAttribute('aria-label', `Mudar os dados de ${c.nome_urna}`);
  m.addEventListener('click', () => abrirMudarDados({ nome: c.nome_urna, origem: m, partido: 'editar', numero: true, inicial: { cargo: c.cargo },
    dica: 'Campo em branco fica como está.', gravar: (p) => dados.plataforma_candidatura_mudar(c.campanha_id, p), depois }));
  const acoes = html('<div class="acoes"></div>');
  acoes.append(m, b);
  li.append(acoes);
  return li;
}

/* ---------- Organizações ---------- */
export async function telaOrganizacoes(alvo, ctx) {
  const r = await dados.plataforma_resumo();
  const recarregar = () => telaOrganizacoes(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Organizações</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  const topo = html('<div class="secao-topo"><h1>Organizações</h1><div class="acoes"></div></div>');
  for (const tipo of ['frente', 'partido']) {
    const b = html(`<button type="button" class="bt${tipo === 'frente' ? '' : ' sec'}" data-acao="criar-${tipo}">Criar ${TIPOS_ORG[tipo]}</button>`);
    b.addEventListener('click', () => janelaCriarOrg({ tipo, origem: b, depois: recarregar }));
    topo.querySelector('.acoes').append(b);
  }
  const todas = [...r.organizacoes.flatMap((o) => o.candidaturas), ...(r.avulsas || [])];
  const partes = [topo, html(`<p class="t-abertura">${esc(plural(r.organizacoes.length, 'organização', 'organizações'))} e ${esc(plural(todas.length, 'candidatura', 'candidaturas'))} na plataforma.</p>`)];
  if (todas.length) partes.push(secao('Números da plataforma', AJUDAS.plataformaNumeros, numerosSomados(todas, 'por candidatura')));
  const lista = html('<div class="candidaturas organizacoes"></div>');
  for (const o of r.organizacoes) {
    const card = html(`<article class="cartao candidatura-linha" data-organizacao="${esc(o.organizacao_id)}"><div class="cab"><b>${esc(o.nome)}</b><span class="apoio">${esc(TIPOS_ORG[o.tipo] || o.tipo)}. ${o.ativo ? 'Ativa' : 'Desativada'}. ${esc(plural(o.candidaturas.length, 'candidatura', 'candidaturas'))}.</span></div></article>`);
    if (o.candidaturas.length) card.append(numerosSomados(o.candidaturas, o.nome));
    const det = html(`<details class="dias-link"><summary>Ver as candidaturas</summary><ul class="linhas-simples"></ul></details>`);
    for (const c of o.candidaturas) det.querySelector('ul').append(linhaCandidatura(c, recarregar));
    if (o.candidaturas.length) card.append(det);
    const acoes = html(`<div class="acoes"><a class="bt sec" href="#/plataforma_acessos?alvo=${encodeURIComponent(o.organizacao_id)}">Ver acessos</a></div>`);
    const b = html(`<button type="button" class="bt sec">${o.ativo ? 'Desativar' : 'Ativar'}</button>`);
    b.setAttribute('aria-label', `${o.ativo ? 'Desativar' : 'Ativar'} ${o.nome}`);
    b.addEventListener('click', () => trocarComDesfazer({ el: card, texto: `${o.nome} ${o.ativo ? 'desativada' : 'ativada'}.`, gravar: () => dados.plataforma_organizacao_mudar(o.organizacao_id, { ativo: !o.ativo }), depois: recarregar }));
    acoes.append(b);
    card.append(acoes);
    lista.append(card);
  }
  partes.push(secao('Organizações', AJUDAS.organizacoes, r.organizacoes.length ? lista : Estado.vazio({ titulo: 'Nenhuma organização ainda', texto: 'Crie a primeira Frente ou o primeiro Partido.' })));
  if (r.avulsas?.length) {
    const ul = html('<ul class="linhas-simples cartao"></ul>');
    for (const c of r.avulsas) ul.append(linhaCandidatura(c, recarregar));
    partes.push(secao('Candidaturas sem organização', AJUDAS.avulsas, ul));
  }
  alvo.replaceChildren(...partes);
}

function janelaCriarOrg({ tipo, origem, depois }) {
  const frente = tipo === 'frente';
  const form = html(`<form class="secao form-org" novalidate>
    <div class="campo"><label for="og-nome">Nome ${frente ? 'da Frente' : 'do Partido'}</label><input id="og-nome" maxlength="80" autocomplete="off"></div>
    ${frente ? '' : '<div class="campo"><label for="og-partido">Partido</label><input id="og-partido" placeholder="Digite a sigla ou o nome"><p class="retorno" aria-live="polite"></p></div>'}
    ${grupoExibicao(tipo)}
    ${frente ? '<div class="campo" data-resp hidden><label for="og-resp">Nome do responsável</label><input id="og-resp" maxlength="80" autocomplete="off"></div>' : ''}
    <div class="campo"><label for="og-slug">Endereço do convite de candidatura</label><p class="dica">Letras sem acento, números e hífen.</p><input id="og-slug" maxlength="40" autocomplete="off" spellcheck="false"></div>
    <fieldset class="campo"><legend>Primeiro acesso</legend><p class="dica">Esta pessoa entra como Acesso total e recebe a senha inicial.</p>
      <div class="campo"><label for="og-adm-nome">Nome completo</label><input id="og-adm-nome" maxlength="80" autocomplete="off"></div>
      <div class="campo"><label for="og-adm-email">E-mail</label><input id="og-adm-email" type="email" inputmode="email" autocomplete="off"></div></fieldset>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Criar ${TIPOS_ORG[tipo]}</button></form>`);
  const $ = (s) => form.querySelector(s);
  $('.grupo-exibicao legend').append(Ajuda(`O que aparece ${frente ? 'da Frente' : 'do Partido'}`, frente ? AJUDAS.exibicaoFrente : AJUDAS.exibicaoPartido));
  const j = abrirJanela({ titulo: `Criar ${TIPOS_ORG[tipo]}`, conteudo: form, origem });
  let partido = null;
  if (!frente) {
    const norm = (s) => semAcento(s).toLowerCase();
    ligarCombo({ input: $('#og-partido'), minimo: 1, buscar: async (q) => PARTIDOS.filter(([s, n]) => norm(`${s} ${n}`).includes(norm(q))).slice(0, 10).map(([s, n]) => ({ valor: s, texto: s, extra: n })),
      aoEscolher: (it) => { partido = it?.valor || null; $('.retorno[aria-live]').textContent = it ? `Partido: ${it.texto}.` : ''; } });
  } else form.addEventListener('change', () => { $('[data-resp]').hidden = form.querySelector('[name="exibicao"]:checked').value !== 'responsavel'; });
  let slugTocado = false;
  $('#og-slug').addEventListener('input', () => { slugTocado = true; });
  $('#og-nome').addEventListener('input', () => { if (!slugTocado) $('#og-slug').value = $('#og-nome').value.trim() ? slugDoNome($('#og-nome').value) : ''; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = $('[role="alert"]');
    erro.textContent = '';
    const nome = $('#og-nome').value.trim();
    if (nome.length < 3) { erro.textContent = 'Digite o nome, com 3 letras ou mais.'; return $('#og-nome').focus(); }
    if (!frente && !partido) { erro.textContent = 'Escolha o partido na lista.'; return $('#og-partido').focus(); }
    const s = normSlug($('#og-slug').value);
    if (s.erro) { erro.textContent = s.erro; return $('#og-slug').focus(); }
    const admNome = $('#og-adm-nome').value.trim(), email = $('#og-adm-email').value.trim();
    if (!admNome || !email) { erro.textContent = 'Digite o nome e o e-mail do primeiro acesso.'; return $(admNome ? '#og-adm-email' : '#og-adm-nome').focus(); }
    const d = { tipo, nome, slug: s.valor, marca_nome: nome };
    d.exibicao = form.querySelector('[name="exibicao"]:checked').value;
    if (d.exibicao === 'responsavel') d.responsavel_nome = $('#og-resp').value.trim();
    if (!frente) d.partido_sigla = partido;
    const ok = $('[type="submit"]');
    ok.disabled = true;
    try {
      const r = await dados.plataforma_organizacao_criar(d, admNome, email);
      j.fechar();
      mostrarSenhaInicial({ titulo: `${TIPOS_ORG[tipo]} ${nome} criada`, email, senha: r.senha_inicial, conta_nova: r.conta_nova, aoFechar: depois });
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  $('#og-nome').focus();
}

/* ---------- Acessos ---------- */
export async function telaAcessosPlataforma(alvo, ctx, params = new URLSearchParams()) {
  const [admins, resumo] = await Promise.all([dados.plataforma_acessos(null), dados.plataforma_resumo()]);
  const recarregar = () => telaAcessosPlataforma(alvo, ctx, params).catch((e) => alvo.replaceChildren(html('<h1>Acessos</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  // administradores
  const incluirAdm = html('<button type="button" class="bt sec bt-topo" data-acao="incluir-administrador">Incluir administrador</button>');
  incluirAdm.addEventListener('click', () => janelaIncluir({ titulo: 'Incluir administrador', perfis: [{ id: 'admin', nome: 'Administração da plataforma' }], origem: incluirAdm, depois: recarregar,
    incluir: ({ nome, email }) => dados.plataforma_admin_incluir(nome, email) }));
  const ul = html('<ul class="linhas-simples cartao administradores"></ul>');
  const ativos = admins.filter((a) => a.ativo);
  for (const a of ativos) {
    const li = html(`<li><span class="quem-l"><b>${esc(a.nome)}</b><span>${esc(a.email)}. Desde ${esc(fDataCompleta(a.desde))}.</span></span><span class="acoes"><button type="button" class="bt sec" data-senha>Gerar senha nova</button><button type="button" class="bt sec" data-tirar>Tirar</button></span></li>`);
    li.querySelector('[data-senha]').addEventListener('click', (e) => confirmarSenhaNova({ nome: a.nome, email: a.email, origem: e.currentTarget, gerar: () => dados.plataforma_senha_nova(a.conta) }));
    li.querySelector('[data-tirar]').addEventListener('click', () => {
      if (ativos.length <= 1) { avisar('A plataforma precisa de 1 administrador ou mais. Inclua outro antes de tirar este.'); return; }
      trocarComDesfazer({ el: li, texto: `${a.nome} deixou de administrar a plataforma.`, gravar: () => dados.plataforma_admin_tirar(a.conta), depois: recarregar });
    });
    ul.append(li);
  }

  // acessos de uma organização ou candidatura, escolhida na lista com busca
  const alvos = [...resumo.organizacoes.map((o) => ({ id: o.organizacao_id, nome: o.nome, extra: TIPOS_ORG[o.tipo] })),
    ...[...resumo.organizacoes.flatMap((o) => o.candidaturas), ...(resumo.avulsas || [])].map((c) => ({ id: c.campanha_id, nome: c.nome_urna, extra: 'Candidatura' }))]
    .filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i);
  const escolha = html('<div class="campo"><label for="pa-alvo">Organização ou candidatura</label><p class="dica" id="pa-alvo-d">Digite o nome e toque na opção.</p><input id="pa-alvo" aria-describedby="pa-alvo-d"></div>');
  const area = html('<div class="acessos-alvo" aria-live="polite"></div>');
  const norm = (s) => semAcento(s).toLowerCase();
  const mostrarAlvo = async (a) => {
    params.set('alvo', a.id);
    ctx.mudarEndereco?.(params);
    area.replaceChildren(Estado.carregando('lista'));
    try {
      const membros = await dados.plataforma_acessos(a.id);
      const perfis = [...new Map(membros.map((m) => [m.perfil_id, { id: m.perfil_id, nome: m.perfil, tipo: m.perfil_tipo }])).values()];
      const incluir = html('<button type="button" class="bt sec bt-topo">Incluir acesso</button>');
      incluir.addEventListener('click', () => (perfis.length ? janelaIncluir({ titulo: `Incluir acesso em ${a.nome}`, perfis, origem: incluir, depois: () => mostrarAlvo(a),
        incluir: ({ nome, email, perfil }) => dados.plataforma_acesso_incluir(a.id, nome, email, perfil) }) : avisar('Este lugar ainda não tem perfil com acesso. Crie o primeiro acesso pela organização.')));
      const linhas = membros.map((m) => ({ ...m, id: m.acesso, situacao: m.ativo ? 'Ativo' : 'Tirado' }));
      area.replaceChildren(html(`<h3>${esc(a.nome)}</h3>`), incluir, Lista({ fonte: fonteLocal(linhas), medida: ['acesso', 'acessos'],
        colunas: [{ campo: 'nome', nome: 'Nome', principal: true }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' }, { campo: 'situacao', nome: 'Situação' }],
        aoAbrir: (m, b) => janelaAcesso({ m, origem: b, depois: () => mostrarAlvo(a) }) }));
    } catch (ex) { area.replaceChildren(Estado.erro({ texto: ex.message, tentar: () => mostrarAlvo(a) })); }
  };
  ligarCombo({ input: escolha.querySelector('input'), minimo: 1, buscar: async (q) => alvos.filter((x) => norm(x.nome).includes(norm(q))).slice(0, 10).map((x) => ({ valor: x.id, texto: x.nome, extra: x.extra })),
    aoEscolher: (it) => { if (it) mostrarAlvo(alvos.find((x) => x.id === it.valor)); } });
  const inicial = alvos.find((x) => x.id === params.get('alvo'));
  if (inicial) { escolha.querySelector('input').value = inicial.nome; mostrarAlvo(inicial); }

  const topo = html('<div class="secao-topo"><h1>Acessos</h1></div>');
  alvo.replaceChildren(topo, html('<p class="t-abertura">Quem administra a plataforma e quem entra em cada organização e candidatura.</p>'),
    secao('Administradores da plataforma', AJUDAS.administradores, incluirAdm, ul), secao('Acessos de uma organização ou candidatura', AJUDAS.acessosPlataforma, escolha, area));
}

function janelaAcesso({ m, origem, depois }) {
  const corpo = html(`<div class="secao"><dl class="ficha-dados">${linhaNomeCompleto(m)}<div><dt>E-mail</dt><dd>${esc(m.email)}</dd></div><div><dt>Perfil</dt><dd>${esc(m.perfil)}</dd></div>
    <div><dt>Situação</dt><dd>${m.ativo ? 'Ativo' : 'Tirado'}</dd></div></dl><div class="acoes"><button type="button" class="bt sec" data-senha>Gerar senha nova</button>${m.ativo ? '<button type="button" class="bt sec" data-tirar>Tirar o acesso</button>' : ''}</div></div>`);
  const j = abrirJanela({ titulo: m.nome || m.email, conteudo: corpo, origem });
  corpo.querySelector('[data-senha]').addEventListener('click', (e) => confirmarSenhaNova({ nome: m.nome || m.email, email: m.email, origem: e.currentTarget, gerar: () => dados.plataforma_senha_nova(m.conta) }));
  corpo.querySelector('[data-tirar]')?.addEventListener('click', () => {
    j.fechar();
    avisar(`Acesso de ${m.nome || m.email} tirado.`, { aoConfirmar: () => dados.plataforma_acesso_tirar(m.acesso).then(depois).catch((ex) => avisar(`Não foi possível gravar. ${ex.message}`)) });
  });
}

/* ---------- Histórico ---------- */
export async function telaHistoricoPlataforma(alvo) {
  const r = await dados.plataforma_resumo();
  const orgs = r.organizacoes.map((o) => [o.organizacao_id, o.nome]);
  const camps = [...r.organizacoes.flatMap((o) => o.candidaturas), ...(r.avulsas || [])].map((c) => [c.campanha_id, c.nome_urna]).filter((x, i, l) => l.findIndex((y) => y[0] === x[0]) === i);
  const lista = ListaHistorico({ buscar: (f, p) => dados.plataforma_historico(f, p),
    extras: [{ campo: 'organizacao', nome: 'Organização', todos: 'Todas', opcoes: orgs }, { campo: 'campanha', nome: 'Candidatura', todos: 'Todas', opcoes: camps }] });
  const topo = html('<div class="secao-topo"><h1>Histórico</h1></div>');
  topo.append(Ajuda('Histórico da plataforma', AJUDAS.historicoPlataforma));
  alvo.replaceChildren(topo, html('<p class="t-abertura">O que aconteceu na plataforma. O detalhe aparece só onde você também é membro.</p>'), lista);
}
