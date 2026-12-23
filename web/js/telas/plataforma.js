/* web/js/telas/plataforma.js
   Telas da administração da plataforma (decisão D16): Organizações (plataforma_resumo), Administradores e Acessos
   (plataforma_acessos) e Histórico (plataforma_historico). Cada número soma as candidaturas e abre a lista que dá o mesmo total.
   Criar Frente e Criar Partido trazem o primeiro acesso com a senha 1 vez. Ativar e desativar com "Desfazer".
   Administradores: incluir e tirar; o último não sai. Na Frente, nem partido nem número de urna. */
import dados from '../dados.js';
import { esc, html, fNum, plural, fDataCompleta } from '../util.js';
import { Numero } from '../componentes/numero.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { Passos } from '../componentes/passos.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { mostrarSenhaInicial } from '../componentes/senha-inicial.js';
import { ligarCombo } from '../campos/combo.js';
import { PARTIDOS } from '../referencias.js';
import { normSlug, slugDoNome, semAcento } from '../regras.js';
import { janelaIncluir, confirmarSenhaNova } from './equipe.js';
import { PainelHistorico } from './historico.js';
import { baixadorLocal } from './baixar-lista.js';
import { emLotes } from './rede-dados.js';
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
    // o banco conta cidades por candidatura: a cidade com pessoas em 2 candidaturas entra 2 vezes na soma. O rótulo diz isso
    const repete = n.medida === 'municípios' && candidaturas.length > 1;
    g.append(Numero({ rotulo: repete ? `${n.rotulo}, somadas por candidatura` : n.rotulo, valor: n.valor, medida: n.medida, descricao: `Soma de ${plural(candidaturas.length, 'candidatura', 'candidaturas')}.${repete ? ' A cidade com pessoas em 2 candidaturas conta 2 vezes.' : ''}`,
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
// a candidatura ligada a 2 organizações vem 2 vezes no resumo do banco; na soma da plataforma ela conta 1 vez
export const semRepetir = (r) => [...new Map([...r.organizacoes.flatMap((o) => o.candidaturas), ...(r.avulsas || [])].map((c) => [c.campanha_id, c])).values()];
const ORGS = [{ campo: 'nome', nome: 'Organização' }, { nome: 'Tipo', valor: (o) => TIPOS_ORG[o.tipo] || o.tipo }, { nome: 'Situação', valor: (o) => (o.ativo ? 'Ativa' : 'Desativada') }, { nome: 'Candidaturas', tipo: 'numero', valor: (o) => o.candidaturas.length },
  { nome: 'Nomes das candidaturas', valor: (o) => o.candidaturas.map((c) => c.nome_urna).join(', ') }];

export async function telaOrganizacoes(alvo, ctx, params) {
  const r = await dados.plataforma_resumo();
  const recarregar = () => telaOrganizacoes(alvo, ctx, new URLSearchParams(location.hash.split('?')[1])).catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
  const todas = semRepetir(r);
  const cartaoOrg = (o) => {
    const card = html(`<article class="cartao candidatura-linha" data-organizacao="${esc(o.organizacao_id)}"><div class="cab"><b>${esc(o.nome)}</b><span class="apoio">${esc(TIPOS_ORG[o.tipo] || o.tipo)}. ${o.ativo ? 'Ativa' : 'Desativada'}. ${esc(plural(o.candidaturas.length, 'candidatura', 'candidaturas'))}.</span></div></article>`);
    if (o.candidaturas.length) {
      card.append(numerosSomados(o.candidaturas, o.nome));
      const det = html('<details class="dias-link"><summary>Ver as candidaturas</summary><ul class="linhas-simples"></ul></details>');
      for (const c of o.candidaturas) det.querySelector('ul').append(linhaCandidatura(c, recarregar));
      card.append(det);
    }
    const acoes = html(`<div class="acoes"><a class="bt sec" href="#/plataforma_acessos?alvo=${encodeURIComponent(o.organizacao_id)}">Ver acessos</a></div>`);
    const b = botaoAcao(o.ativo ? 'Desativar' : 'Ativar', '', () => trocarComDesfazer({ el: card, texto: `${o.nome} ${o.ativo ? 'desativada' : 'ativada'}.`, gravar: () => dados.plataforma_organizacao_mudar(o.organizacao_id, { ativo: !o.ativo }), depois: recarregar }), 'bt sec');
    b.setAttribute('aria-label', `${o.ativo ? 'Desativar' : 'Ativar'} ${o.nome}`);
    acoes.append(b);
    card.append(acoes);
    return card;
  };
  const painel = Painel({ ctx, params, nome: 'Organizações', ajuda: AJUDAS.organizacoes, medida: ['organização', 'organizações'], busca: 'Buscar pelo nome', classe: 'candidaturas organizacoes',
    linhas: r.organizacoes.map((o) => ({ ...o, id: o.organizacao_id, situacao: o.ativo ? 'ativa' : 'desativada' })),
    toques: [{ campo: 'tipo', valor: 'frente', nome: 'Frentes' }, { campo: 'tipo', valor: 'partido', nome: 'Partidos' }, { campo: 'situacao', valor: 'desativada', nome: 'Desativadas' }],
    botoes: ['frente', 'partido'].map((tipo) => botaoAcao(`Criar ${TIPOS_ORG[tipo]}`, `criar-${tipo}`, (b) => janelaCriarOrg({ tipo, origem: b, depois: recarregar }), tipo === 'frente' ? 'bt' : 'bt sec')),
    baixar: baixadorLocal({ ctx, nome: 'organizacoes', titulo: 'Organizações', colunas: ORGS }),
    antes: todas.length ? secao('Números da plataforma', AJUDAS.plataformaNumeros, html(`<p class="apoio" data-candidaturas="${todas.length}">Soma de ${esc(plural(todas.length, 'candidatura', 'candidaturas'))}. Cada candidatura conta 1 vez.</p>`), numerosSomados(todas, 'por candidatura')) : null,
    cartao: cartaoOrg, vazio: { titulo: 'Nenhuma organização ainda', texto: 'Crie a primeira Frente ou o primeiro Partido.' } });
  const partes = [painel];
  if (r.avulsas?.length) {
    const ul = html('<ul class="linhas-simples cartao"></ul>');
    for (const c of r.avulsas) ul.append(linhaCandidatura(c, recarregar));
    partes.push(secao('Candidaturas sem organização', AJUDAS.avulsas, ul));
  }
  alvo.replaceChildren(...partes);
}

function janelaCriarOrg({ tipo, origem, depois }) {
  const frente = tipo === 'frente';
  const form = html('<form class="secao form-org" novalidate></form>');
  const $ = (s) => form.querySelector(s);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const aparece = html(`<div class="secao">${grupoExibicao(tipo)}${frente ? '<div class="campo" data-resp hidden><label for="og-resp">Nome do responsável</label><input id="og-resp" maxlength="80" autocomplete="off"></div>' : ''}</div>`);
  const exibicao = () => form.querySelector('[name="exibicao"]:checked').value;
  Passos(form, { erro, enviar: html(`<button type="submit" class="bt">Criar ${TIPOS_ORG[tipo]}</button>`), passos: [
    { nome: 'Nome', els: [html(`<div class="campo"><label for="og-nome">Nome ${frente ? 'da Frente' : 'do Partido'}</label><input id="og-nome" maxlength="80" autocomplete="off"></div>`),
      frente ? null : html('<div class="campo"><label for="og-partido">Partido</label><input id="og-partido" placeholder="Digite a sigla ou o nome"><p class="retorno" aria-live="polite"></p></div>')],
      conferir: () => ($('#og-nome').value.trim().length < 3 ? ['Digite o nome, com 3 letras ou mais.', $('#og-nome')] : !frente && !partido ? ['Escolha o partido na lista.', $('#og-partido')] : null) },
    { nome: 'O que aparece no convite', els: [aparece], conferir: () => (exibicao() === 'responsavel' && !$('#og-resp').value.trim() ? ['Digite o nome do responsável.', $('#og-resp')] : null) },
    { nome: 'Convite e primeiro acesso', els: [html('<div class="campo"><label for="og-slug">Endereço do convite de candidatura</label><p class="dica" id="og-slug-d">Letras sem acento, números e hífen.</p><input id="og-slug" maxlength="40" autocomplete="off" spellcheck="false" aria-describedby="og-slug-d"></div>'),
      html(`<fieldset class="campo"><legend>Primeiro acesso</legend><p class="dica">Esta pessoa entra como Acesso total e recebe a senha inicial.</p>
      <div class="campo"><label for="og-adm-nome">Nome completo</label><input id="og-adm-nome" maxlength="80" autocomplete="off"></div>
      <div class="campo"><label for="og-adm-email">E-mail</label><input id="og-adm-email" type="email" inputmode="email" autocomplete="off"></div></fieldset>`)],
      conferir: () => {
        const s = normSlug($('#og-slug').value);
        if (s.erro) return [s.erro, $('#og-slug')];
        const falta = ['#og-adm-nome', '#og-adm-email'].find((x) => !$(x).value.trim());
        return falta ? ['Digite o nome e o e-mail do primeiro acesso.', $(falta)] : null;
      } }] });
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
    const nome = $('#og-nome').value.trim(), admNome = $('#og-adm-nome').value.trim(), email = $('#og-adm-email').value.trim();
    const d = { tipo, nome, slug: normSlug($('#og-slug').value).valor, marca_nome: nome, exibicao: exibicao() };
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

/* ---------- Administradores ---------- */
export async function telaAdministradores(alvo, ctx, params) {
  const ativos = (await dados.plataforma_acessos(null)).filter((a) => a.ativo);
  const recarregar = () => telaAdministradores(alvo, ctx, new URLSearchParams(location.hash.split('?')[1])).catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Administradores', ajuda: AJUDAS.administradores, medida: ['administrador', 'administradores'], busca: 'Buscar pelo nome', classe: 'links administradores',
    linhas: ativos.map((a) => ({ ...a, id: a.conta })),
    botoes: [botaoAcao('Incluir administrador', 'incluir-administrador', (b) => janelaIncluir({ titulo: 'Incluir administrador', perfis: [{ id: 'admin', nome: 'Administrador' }], origem: b, depois: recarregar,
      incluir: ({ nome, email }) => dados.plataforma_admin_incluir(nome, email) }))],
    baixar: baixadorLocal({ ctx, nome: 'administradores', titulo: 'Administradores', colunas: [{ campo: 'nome', nome: 'Nome' }, { campo: 'email', nome: 'E-mail' }, { campo: 'desde', nome: 'Desde', tipo: 'data' }] }),
    cartao: (a) => {
      const c = html(`<article class="cartao link-cartao" data-admin="${esc(a.email)}"><div class="cab"><b>${esc(a.nome)}</b><span class="apoio">${esc(a.email)}. Desde ${esc(fDataCompleta(a.desde))}.</span></div><div class="acoes"></div></article>`);
      c.querySelector('.acoes').append(
        botaoAcao('Gerar senha nova', '', (b) => confirmarSenhaNova({ nome: a.nome, email: a.email, origem: b, gerar: () => dados.plataforma_senha_nova(a.conta) }), 'bt sec'),
        botaoAcao('Tirar', '', () => {
          if (ativos.length <= 1) { avisar('A plataforma precisa de 1 administrador ou mais. Inclua outro antes de tirar este.'); return; }
          trocarComDesfazer({ el: c, texto: `${a.nome} deixou de administrar a plataforma.`, gravar: () => dados.plataforma_admin_tirar(a.conta), depois: recarregar });
        }, 'bt sec'));
      return c;
    },
    vazio: { titulo: 'Nenhum administrador', texto: 'Toque em Incluir administrador.' } }));
}

/* ---------- Acessos: escolhe a organização ou a candidatura; depois, a lista de quem entra ---------- */
export async function telaAcessosPlataforma(alvo, ctx, params = new URLSearchParams()) {
  const resumo = await dados.plataforma_resumo();
  const lugares = [...resumo.organizacoes.map((o) => ({ id: o.organizacao_id, nome: o.nome, que: 'organizacao', tipo: TIPOS_ORG[o.tipo], situacao: o.ativo ? 'Ativa' : 'Desativada' })),
    ...semRepetir(resumo).map((c) => ({ id: c.campanha_id, nome: c.nome_urna, que: 'candidatura', tipo: 'Candidatura', situacao: SITUACOES[c.situacao] || c.situacao }))];
  const a = lugares.find((x) => x.id === params.get('alvo'));
  if (!a) {
    alvo.replaceChildren(Painel({ ctx, params, nome: 'Acessos', ajuda: AJUDAS.acessosPlataforma, medida: ['lugar', 'lugares'], busca: 'Buscar organização ou candidatura', linhas: lugares,
      toques: [{ campo: 'que', valor: 'organizacao', nome: 'Organizações' }, { campo: 'que', valor: 'candidatura', nome: 'Candidaturas' }],
      antes: html('<p class="apoio">Toque na organização ou na candidatura para ver quem entra nela.</p>'),
      colunas: [{ campo: 'nome', nome: 'Organização ou candidatura', principal: true }, { campo: 'tipo', nome: 'Tipo' }, { campo: 'situacao', nome: 'Situação' }],
      aoAbrir: (l) => { location.hash = `#/plataforma_acessos?alvo=${encodeURIComponent(l.id)}`; },
      vazio: { titulo: 'Nenhuma organização ou candidatura', texto: 'Crie a primeira em Organizações.' } }));
    return;
  }
  const membros = await dados.plataforma_acessos(a.id);
  const recarregar = () => telaAcessosPlataforma(alvo, ctx, new URLSearchParams(location.hash.split('?')[1])).catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
  const perfis = [...new Map(membros.map((m) => [m.perfil_id, { id: m.perfil_id, nome: m.perfil, tipo: m.perfil_tipo }])).values()];
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Acessos', ajuda: AJUDAS.acessosPlataforma, medida: ['acesso', 'acessos'], busca: 'Buscar pelo nome', fixos: { alvo: a.id },
    linhas: membros.map((m) => ({ ...m, id: m.acesso, situacao: m.ativo ? 'Ativo' : 'Tirado' })),
    toques: [{ campo: 'situacao', valor: 'Ativo', nome: 'Ativos' }, { campo: 'situacao', valor: 'Tirado', nome: 'Tirados' }],
    escolhas: perfis.length > 1 ? [{ campo: 'perfil_id', nome: 'Perfil', opcoes: perfis.map((p) => [p.id, p.nome]) }] : [],
    botoes: [botaoAcao('Incluir acesso', 'incluir-acesso', (b) => (perfis.length ? janelaIncluir({ titulo: `Incluir acesso em ${a.nome}`, perfis, origem: b, depois: recarregar,
      incluir: ({ nome, email, perfil }) => dados.plataforma_acesso_incluir(a.id, nome, email, perfil) }) : avisar('Este lugar ainda não tem perfil com acesso. Crie o primeiro acesso pela organização.')))],
    baixar: baixadorLocal({ ctx, nome: 'acessos', titulo: `Acessos de ${a.nome}`, colunas: [{ campo: 'nome', nome: 'Nome' }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' }, { campo: 'situacao', nome: 'Situação' }] }),
    antes: html(`<p class="lugar-atual"><b>${esc(a.nome)}</b>. ${esc(a.tipo)}. <a class="bt link" href="#/plataforma_acessos">Escolher outro lugar</a></p>`),
    colunas: [{ campo: 'nome', nome: 'Nome', principal: true }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' }, { campo: 'situacao', nome: 'Situação' }],
    aoAbrir: (m, b) => janelaAcesso({ m, origem: b, depois: recarregar }),
    vazio: { titulo: 'Nenhum acesso aqui', texto: 'O primeiro acesso nasce com a organização ou com a candidatura.' } }));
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
// sem função de planilha para a plataforma: a tela lê as páginas da lista, 4 por vez, até este limite
const LIMITE_PLATAFORMA = 2000;
export async function telaHistoricoPlataforma(alvo, ctx, params) {
  const r = await dados.plataforma_resumo();
  alvo.replaceChildren(PainelHistorico({ ctx, params, ajuda: AJUDAS.historicoPlataforma, limite: LIMITE_PLATAFORMA, buscar: (f, p) => dados.plataforma_historico(f, p),
    ler: async (f, total) => {
      const paginas = Array.from({ length: Math.ceil(Math.min(total, LIMITE_PLATAFORMA) / 50) }, () => []);
      await emLotes(paginas.map((_, i) => i), async (i) => { paginas[i] = (await dados.plataforma_historico(f, i + 1)).linhas; });
      return paginas.flat();
    },
    extras: [{ campo: 'organizacao', nome: 'Organização', opcoes: r.organizacoes.map((o) => [o.organizacao_id, o.nome]) }, { campo: 'campanha', nome: 'Candidatura', opcoes: semRepetir(r).map((c) => [c.campanha_id, c.nome_urna]) }] }));
}
