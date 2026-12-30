/* web/js/telas/plataforma.js
   Telas da administração da plataforma (decisão D16): Organizações (plataforma_resumo), Administradores e Acessos
   (plataforma_acessos) e Histórico (plataforma_historico). Os números da plataforma vêm prontos do banco (totais); os de cada organização somam as candidaturas dela. Todo número abre a lista por candidatura.
   Criar Frente e Criar Partido trazem o primeiro acesso com a senha 1 vez. Ativar e desativar com "Desfazer".
   Administradores: incluir e tirar; o último não sai. Na Frente, nem partido nem número de urna. */
import dados from '../dados.js';
import { fNum, fData, fLista, plural } from '../formato.js';
import { tituloCriado } from '../regras.js';
import { esc, html } from '../util.js';
import { Numero, textoMedida } from '../componentes/numero.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { Passos } from '../componentes/passos.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { mostrarSenhaInicial } from '../componentes/senha-inicial.js';
import { ligarCombo } from '../campos/combo.js';
import { buscarPartido } from '../referencias.js';
import { FinalDoLink } from '../campos/final-do-link.js';
import { janelaIncluir, confirmarSenhaNova } from './equipe.js';
import { PainelHistorico } from './historico.js';
import { baixadorLocal } from './baixar-lista.js';
import { emLotes } from './rede-dados.js';
import { AJUDAS } from './ajudas.js';
import { abrirMudarDados } from './mudar-dados.js';
import { linhaNomeCompleto, grupoExibicao } from '../exibicao.js';
import { secao } from '../componentes/secao.js';
import { recarregador } from './recarregar.js';
import { esconderPerfis, opcoesDePerfil } from '../perfil-visto.js';

const SITUACOES = { ativa: 'Ativa', suspensa: 'Suspensa', encerrada: 'Encerrada' };
const TIPOS_ORG = { partido: 'Partido', frente: 'Frente' };


// soma de cada número nas candidaturas de uma organização: o banco só manda a soma da plataforma inteira
function somar(candidaturas) {
  const porChave = new Map();
  for (const c of candidaturas) for (const n of c.numeros || []) {
    const x = porChave.get(n.chave) || { ...n, valor: 0 };
    x.valor += n.valor;
    porChave.set(n.chave, x);
  }
  return [...porChave.values()];
}
// numeros prontos do banco contam cada município 1 vez; a soma da tela conta por candidatura, e o rótulo diz isso
function grade(candidaturas, titulo, numeros = null) {
  const g = html('<div class="numeros"></div>');
  for (const n of numeros || somar(candidaturas)) {
    const municipios = n.medida === 'municípios' && candidaturas.length > 1, repete = municipios && !numeros;
    const nota = !municipios ? '' : numeros ? ' Cada cidade conta 1 vez, mesmo com pessoas em 2 candidaturas.' : ' A cidade com pessoas em 2 candidaturas conta 2 vezes.';
    g.append(Numero({ rotulo: repete ? `${n.rotulo}, somados por candidatura` : n.rotulo, valor: n.valor, medida: n.medida, descricao: `De ${plural(candidaturas.length, 'candidatura', 'candidaturas')}.${nota}`,
      aoClicar: (b) => abrirJanela({ titulo: `${n.rotulo}: ${titulo}`, origem: b, conteudo: Lista({
        fonte: fonteLocal(candidaturas.map((c) => ({ id: c.campanha_id, nome: c.nome_urna, cargo: c.cargo, valor: (c.numeros || []).find((x) => x.chave === n.chave)?.valor || 0 }))),
        medida: ['candidatura', 'candidaturas'], medidaSoma: [textoMedida(n.medida, 1), textoMedida(n.medida, 2)],
        ...(municipios && numeros ? { somaTexto: () => `${fNum(n.valor)} municípios no total. O município com pessoas em 2 candidaturas conta 1 vez.` } : {}), rotuloBusca: 'Buscar pela candidatura',
        colunas: [{ campo: 'nome', nome: 'Candidatura', principal: true }, { campo: 'cargo', nome: 'Cargo' }, { campo: 'valor', nome: n.rotulo, num: true, formato: (l) => fNum(l.valor) }] }) }) }));
  }
  return g;
}

// ativar ou desativar com "Desfazer": grava quando o aviso some
function trocarComDesfazer({ el, texto, gravar, depois }) {
  el.classList.add('saindo');
  gravarComAviso(texto, gravar, { depois, voltar: () => el.classList.remove('saindo') });
}

function linhaDaCandidatura(c, depois) {
  const li = html(`<li data-campanha="${esc(c.campanha_id)}"><span class="quem-l"><b>${esc(c.nome_urna)}</b><span>${esc(c.cargo || '')}. ${esc(SITUACOES[c.situacao] || c.situacao)}.</span></span></li>`);
  const ativa = c.situacao === 'ativa';
  const b = html(`<button type="button" class="bt sec">${ativa ? 'Suspender' : 'Ativar'}</button>`);
  b.setAttribute('aria-label', `${ativa ? 'Suspender' : 'Ativar'} a candidatura de ${c.nome_urna}`);
  b.addEventListener('click', () => trocarComDesfazer({ el: li, texto: `Candidatura de ${c.nome_urna} ${ativa ? 'suspensa' : 'ativada'}.`,
    gravar: () => dados.plataforma_candidatura_mudar(c.campanha_id, { situacao: ativa ? 'suspensa' : 'ativa' }), depois }));
  // a plataforma muda partido e número também na Frente; plataforma_resumo só traz o cargo e o ano
  const m = html('<button type="button" class="bt sec">Mudar dados</button>');
  m.setAttribute('aria-label', `Mudar dados de ${c.nome_urna}`);
  m.addEventListener('click', () => abrirMudarDados({ nome: c.nome_urna, origem: m, partido: 'editar', numero: true, inicial: { cargo: c.cargo, eleicao_ano: c.eleicao_ano },
    dica: 'Campo em branco fica como está.', gravar: (p) => dados.plataforma_candidatura_mudar(c.campanha_id, p), depois }));
  const acoes = html('<div class="acoes"></div>');
  acoes.append(m, b);
  li.append(acoes);
  return li;
}

/* ---------- Organizações ---------- */
// a candidatura ligada a 2 organizações vem 2 vezes no resumo do banco; na lista por candidatura ela aparece 1 vez
export const semRepetir = (r) => [...new Map([...r.organizacoes.flatMap((o) => o.candidaturas), ...(r.avulsas || [])].map((c) => [c.campanha_id, c])).values()];
const ORGS = [{ campo: 'nome', nome: 'Organização' }, { nome: 'Tipo', valor: (o) => TIPOS_ORG[o.tipo] || o.tipo }, { nome: 'Situação', valor: (o) => (o.ativo ? 'Ativa' : 'Desativada') }, { nome: 'Candidaturas', tipo: 'numero', valor: (o) => o.candidaturas.length },
  { nome: 'Nomes das candidaturas', valor: (o) => o.candidaturas.map((c) => c.nome_urna).join(', ') }];

export async function telaOrganizacoes(alvo, ctx, params) {
  const r = await dados.plataforma_resumo();
  const recarregar = recarregador(telaOrganizacoes, alvo, ctx);
  const { totais } = r;
  const cartaoOrg = (o) => {
    const card = html(`<article class="cartao candidatura-linha" data-organizacao="${esc(o.organizacao_id)}"><div class="cab"><b>${esc(o.nome)}</b><span class="apoio">${esc(TIPOS_ORG[o.tipo] || o.tipo)}. ${o.ativo ? 'Ativa' : 'Desativada'}. ${esc(plural(o.candidaturas.length, 'candidatura', 'candidaturas'))}.</span></div></article>`);
    if (o.candidaturas.length) {
      card.append(grade(o.candidaturas, o.nome));
      const det = html('<details class="dias-link"><summary>Ver as candidaturas</summary><ul class="linhas-simples"></ul></details>');
      for (const c of o.candidaturas) det.querySelector('ul').append(linhaDaCandidatura(c, recarregar));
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
    // o banco não tem a planilha de organizações: sai do que a tela já leu
    baixar: baixadorLocal({ nome: 'organizacoes', titulo: 'Organizações', colunas: ORGS }),
    antes: totais.candidaturas ? secao('Números da plataforma', AJUDAS.plataformaNumeros, html(`<p class="apoio" data-candidaturas="${totais.candidaturas}">Soma de ${esc(plural(totais.candidaturas, 'candidatura', 'candidaturas'))}. Cada candidatura conta 1 vez.</p>`), grade(semRepetir(r), 'por candidatura', totais.numeros)) : null,
    cartao: cartaoOrg, vazio: { titulo: 'Nenhuma organização ainda', texto: 'Crie a primeira Frente ou o primeiro Partido.' } });
  const partes = [painel];
  if (r.avulsas?.length) {
    const ul = html('<ul class="linhas-simples cartao"></ul>');
    for (const c of r.avulsas) ul.append(linhaDaCandidatura(c, recarregar));
    partes.push(secao('Candidaturas sem organização', AJUDAS.avulsas, ul));
  }
  alvo.replaceChildren(...partes);
}

// a resposta com a senha se perdeu: acha a conta pelo e-mail, no lugar (nulo: administradores), e gera outra
const gerarPelaLista = async (lugar, email) => dados.plataforma_senha_nova((await dados.plataforma_acessos(lugar)).find((x) => x.email === email).conta);

function janelaCriarOrg({ tipo, origem, depois }) {
  const frente = tipo === 'frente';
  const form = html('<form class="secao form-org" novalidate></form>');
  const $ = (s) => form.querySelector(s);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const aparece = html(`<div class="secao">${grupoExibicao(tipo)}${frente ? '<div class="campo" data-resp hidden><label for="og-resp">Nome do responsável</label><input id="og-resp" maxlength="80" autocomplete="off"></div>' : ''}</div>`);
  const link = FinalDoLink({ id: 'og-slug', titulo: `Link para ligar candidaturas a ${frente ? 'esta Frente' : 'este Partido'}` });
  const exibicao = () => form.querySelector('[name="exibicao"]:checked').value;
  Passos(form, { erro, enviar: html(`<button type="submit" class="bt">Criar ${TIPOS_ORG[tipo]}</button>`), passos: [
    { nome: 'Nome', els: [html(`<div class="campo"><label for="og-nome">Nome ${frente ? 'da Frente' : 'do Partido'}</label><input id="og-nome" maxlength="80" autocomplete="off"></div>`),
      frente ? null : html('<div class="campo"><label for="og-partido">Partido</label><input id="og-partido" placeholder="Sigla ou nome"><p class="retorno" aria-live="polite"></p></div>')],
      conferir: () => ($('#og-nome').value.trim().length < 3 ? ['Digite o nome, com 3 letras ou mais.', $('#og-nome')] : !frente && !partido ? ['Escolha o partido na lista.', $('#og-partido')] : null) },
    { nome: 'O que aparece no convite', els: [aparece], conferir: () => (exibicao() === 'responsavel' && !$('#og-resp').value.trim() ? ['Digite o nome do responsável.', $('#og-resp')] : null) },
    { nome: 'Convite e primeiro acesso', els: [link.el,
      html(`<fieldset class="campo"><legend>Primeiro acesso</legend><p class="dica">Esta pessoa entra como Acesso total e recebe a senha inicial.</p>
      <div class="campo"><label for="og-adm-nome">Nome completo</label><input id="og-adm-nome" maxlength="80" autocomplete="off"></div>
      <div class="campo"><label for="og-adm-email">E-mail</label><input id="og-adm-email" type="email" inputmode="email" autocomplete="off"></div></fieldset>`)],
      conferir: () => {
        const s = link.ler();
        if (s.erro) return [s.erro, { focus: link.abrir }];
        const falta = ['#og-adm-nome', '#og-adm-email'].find((x) => !$(x).value.trim());
        return falta ? ['Digite o nome e o e-mail do primeiro acesso.', $(falta)] : null;
      } }] });
  $('.grupo-exibicao legend').append(Ajuda(`O que aparece ${frente ? 'da Frente' : 'do Partido'}`, frente ? AJUDAS.exibicaoFrente : AJUDAS.exibicaoPartido));
  const j = abrirJanela({ titulo: `Criar ${TIPOS_ORG[tipo]}`, conteudo: form, origem });
  let partido = null;
  if (!frente) {
    ligarCombo({ input: $('#og-partido'), minimo: 1, buscar: buscarPartido,
      aoEscolher: (it) => { partido = it?.valor || null; $('.retorno[aria-live]').textContent = it ? `Partido: ${it.texto}.` : ''; } });
  } else form.addEventListener('change', () => { $('[data-resp]').hidden = form.querySelector('[name="exibicao"]:checked').value !== 'responsavel'; });
  link.seguir($('#og-nome'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = $('#og-nome').value.trim(), admNome = $('#og-adm-nome').value.trim(), email = $('#og-adm-email').value.trim();
    const d = { tipo, nome, slug: link.ler().valor, marca_nome: nome, exibicao: exibicao() };
    if (d.exibicao === 'responsavel') d.responsavel_nome = $('#og-resp').value.trim();
    if (!frente) d.partido_sigla = partido;
    const ok = $('[type="submit"]');
    ok.disabled = true;
    try {
      const r = await dados.plataforma_organizacao_criar(d, admNome, email);
      j.fechar();
      mostrarSenhaInicial({ titulo: tituloCriado(tipo, nome), email, senha: r.senha_inicial, conta_nova: r.conta_nova, repetida: r.repetida, aviso: r.aviso_email, aoFechar: depois,
        gerar: async () => gerarPelaLista((await dados.plataforma_resumo()).organizacoes.find((o) => o.slug === d.slug || o.nome === nome).organizacao_id, email.toLowerCase()) });
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; if (/^slug_/.test(ex.codigo)) link.abrir(); }
  });
  $('#og-nome').focus();
}

/* ---------- Administradores ---------- */
export async function telaAdministradores(alvo, ctx, params) {
  const ativos = (await dados.plataforma_acessos(null)).filter((a) => a.ativo);
  const recarregar = recarregador(telaAdministradores, alvo, ctx);
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Administradores', ajuda: AJUDAS.administradores, medida: ['administrador', 'administradores'], busca: 'Buscar pelo nome', classe: 'links administradores',
    linhas: ativos.map((a) => ({ ...a, id: a.conta })),
    botoes: [botaoAcao('Incluir administrador', 'incluir-administrador', (b) => janelaIncluir({ titulo: 'Incluir administrador', perfis: [{ id: 'admin', nome: 'Administrador' }], origem: b, depois: recarregar,
      incluir: ({ nome, email }) => dados.plataforma_admin_incluir(nome, email), gerar: (email) => gerarPelaLista(null, email) }))],
    baixar: baixadorLocal({ nome: 'administradores', titulo: 'Administradores', chave: 'conta', ler: () => dados.plataforma_planilha('administradores'), colunas: [{ campo: 'nome', nome: 'Nome' }, { campo: 'email', nome: 'E-mail' }, { campo: 'desde', nome: 'Desde', tipo: 'data' }] }),
    cartao: (a) => {
      const c = html(`<article class="cartao link-cartao" data-admin="${esc(a.email)}"><div class="cab"><b>${esc(a.nome)}</b><span class="apoio">${esc(a.email)}. Desde ${esc(fData(a.desde))}.</span></div><div class="acoes"></div></article>`);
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
    alvo.replaceChildren(Painel({ ctx, params, nome: 'Acessos', ajuda: AJUDAS.acessosPlataforma, medida: ['lugar', 'lugares'], busca: 'Buscar organização ou candidatura', exemploBusca: 'Nome do lugar', linhas: lugares,
      toques: [{ campo: 'que', valor: 'organizacao', nome: 'Organizações' }, { campo: 'que', valor: 'candidatura', nome: 'Candidaturas' }],
      antes: html('<p class="apoio">Toque na organização ou na candidatura para ver quem entra nela.</p>'),
      colunas: [{ campo: 'nome', nome: 'Organização ou candidatura', principal: true }, { campo: 'tipo', nome: 'Tipo' }, { campo: 'situacao', nome: 'Situação' }],
      aoAbrir: (l) => { location.hash = `#/plataforma_acessos?alvo=${encodeURIComponent(l.id)}`; },
      vazio: { titulo: 'Nenhuma organização ou candidatura', texto: 'Crie a primeira em Organizações.' } }));
    return;
  }
  // todos os perfis do lugar, também os que ninguém usa ainda. O banco com menos de 79 migrações não tem a função: valem os já usados
  const [crus, todos] = await Promise.all([dados.plataforma_acessos(a.id), dados.plataforma_perfis(a.id).catch((e) => { if (e.codigo === 'funcao_ausente') return null; throw e; })]);
  const membros = esconderPerfis(crus);
  const recarregar = recarregador(telaAcessosPlataforma, alvo, ctx);
  const perfis = todos || [...new Map(crus.filter((m) => m.perfil_id).map((m) => [m.perfil_id, { id: m.perfil_id, nome: m.perfil, tipo: m.perfil_tipo }])).values()];
  const nota = `${todos ? `Perfis deste lugar: ${fLista(perfis.map((p) => p.nome))}` : 'Aparecem os perfis já em uso neste lugar'}. Para criar outro, entre nele com Acesso total e abra Gestão, Perfis.`;
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Acessos', ajuda: AJUDAS.acessosPlataforma, medida: ['acesso', 'acessos'], busca: 'Buscar pelo nome', fixos: { alvo: a.id },
    linhas: membros.map((m) => ({ ...m, id: m.acesso, situacao: m.ativo ? 'Ativo' : 'Tirado' })),
    toques: [{ campo: 'situacao', valor: 'Ativo', nome: 'Ativos' }, { campo: 'situacao', valor: 'Tirado', nome: 'Tirados' }],
    escolhas: [{ campo: 'perfil', nome: 'Perfil', opcoes: opcoesDePerfil(membros) }].filter((e) => e.opcoes.length > 1),
    botoes: [botaoAcao('Incluir acesso', 'incluir-acesso', (b) => (perfis.length ? janelaIncluir({ titulo: `Incluir acesso em ${a.nome}`, perfis, nota, origem: b, depois: recarregar,
      incluir: ({ nome, email, perfil }) => dados.plataforma_acesso_incluir(a.id, nome, email, perfil), gerar: (email) => gerarPelaLista(a.id, email) }) : avisar('Este lugar ainda não tem perfil com acesso. Crie o primeiro acesso pela organização.')))],
    baixar: baixadorLocal({ nome: 'acessos', titulo: `Acessos de ${a.nome}`, chave: 'acesso', ler: () => dados.plataforma_planilha('acessos', a.id), arrumar: esconderPerfis, colunas: [{ campo: 'nome', nome: 'Nome' }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' }, { nome: 'Situação', valor: (m) => (m.ativo ? 'Ativo' : 'Tirado') }] }),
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
    gravarComAviso(`Acesso de ${m.nome || m.email} tirado.`, () => dados.plataforma_acesso_tirar(m.acesso), { depois });
  });
}

/* ---------- Histórico ---------- */
// sem função de planilha para a plataforma: a tela lê as páginas da lista, 4 por vez, até este limite
const LIMITE_PLATAFORMA = 2000;
export async function telaHistoricoPlataforma(alvo, ctx, params) {
  const r = await dados.plataforma_resumo();
  alvo.replaceChildren(PainelHistorico({ ctx, params, ajuda: AJUDAS.historicoPlataforma, limite: LIMITE_PLATAFORMA, buscar: (f, p) => dados.plataforma_historico(f, p),
    ler: async (f) => {
      const { total, linhas } = await dados.plataforma_historico(f, 1);
      const paginas = Array.from({ length: Math.ceil(Math.min(total, LIMITE_PLATAFORMA) / 50) }, () => []);
      paginas[0] = linhas;
      await emLotes(paginas.map((_, i) => i).slice(1), async (i) => { paginas[i] = (await dados.plataforma_historico(f, i + 1)).linhas; });
      return { total, linhas: paginas.flat() };
    },
    extras: [{ campo: 'organizacao', nome: 'Organização', opcoes: r.organizacoes.map((o) => [o.organizacao_id, o.nome]) }, { campo: 'campanha', nome: 'Candidatura', opcoes: semRepetir(r).map((c) => [c.campanha_id, c.nome_urna]) }] }));
}
