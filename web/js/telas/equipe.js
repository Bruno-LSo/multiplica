/* web/js/telas/equipe.js
   Equipe da candidatura e Acessos da organização (equipe_listar, perfil_listar): quem tem acesso e com qual perfil.
   Incluir pessoa: nome, e-mail, perfil, região e pessoa da rede (estes 2 só na candidatura). A senha inicial aparece
   1 vez, na janela, com "Copiar" e o aviso de repassar. Cada acesso abre na janela: mudar perfil, gerar senha nova,
   desativar com "Desfazer". Perfis, em tela própria: os fixos e os criados, com as permissões em nomes claros e o "?".
   Pedidos de acesso (equipe_pedido_listar): quem entrou pelo link de equipe espera aqui. Aprovar cria o acesso.
   Quem não edita a equipe só lê. Quem não é Acesso total só dá e muda perfil com o mesmo que o seu, ou menos. */
import dados from '../dados.js';
import { NOME_PRODUTO } from '../config.js';
import { fData, fDataHoraFrase, plural } from '../formato.js';
import { NOME_PERFIL } from '../regras.js';
import { esc, html } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { Passos } from '../componentes/passos.js';
import { Ajuda } from '../componentes/ajuda.js';
import { abrirJanela, lugarDoToque } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { avisar } from '../componentes/aviso.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { mostrarSenhaInicial } from '../componentes/senha-inicial.js';
import { secao } from '../componentes/secao.js';
import { ligarCombo, buscarPessoa } from '../campos/combo.js';
import { AJUDAS } from './ajudas.js';
import { EXTRAS, comExtras } from '../extras.js';
import { linhaNomeCompleto } from '../exibicao.js';
import { comPerfilVisto, opcoesDePerfil } from '../perfil-visto.js';
import { baixadorLocal } from './baixar-lista.js';
import { recarregador } from './recarregar.js';
import { planilhaDe } from './planilhas.js';

// destinos que um perfil pode abrir, com o nome das telas. A tela Rede junta 3 destinos do banco.
export const DESTINOS_CAMPANHA = [['inicio', 'Hoje'], ['pessoas', 'Rede: pessoas'], ['minha_rede', 'Rede: só a própria'], ['mapa', 'Rede: mapa e regiões'], ['convites', 'Convites'],
  ['equipe', 'Equipe e Perfis'], ['simular', 'Cenários e Aliados'], ['planilhas', 'Planilhas'], ['historico', 'Histórico'], ['ajustes', 'Ajustes e Metas']];
export const DESTINOS_ORGANIZACAO = [['candidaturas', 'Candidaturas'], ['convites', 'Convites'], ['acessos', 'Acessos e Perfis'], ['marca', 'Marca'], ['historico', 'Histórico']];
// permissões do perfil: nome claro e o que cada uma deixa fazer
const COMUNS = [
  ['ver_dados_pessoais', 'Ver nome, celular e e-mail das pessoas', 'Sem esta permissão, a pessoa vê só números e cidades, nunca nomes.'],
  ['editar', 'Mudar dados', 'Deixa marcar contato, mudar papel e criar link. Sem ela, a pessoa só olha.'],
  ['so_propria_rede', 'Ver só a própria rede', 'A pessoa vê só quem entrou pela rede dela. Pede a pessoa da rede no acesso.'],
  ['preso_a_regiao', 'Ver só a própria região', 'A pessoa vê só as cidades da região do acesso. Pede a região no acesso.'],
];
const PERMISSOES = () => comExtras(COMUNS, EXTRAS.permissoes);
const DE_AREA = ['so_propria_rede', 'preso_a_regiao']; // só uma parte da rede
export const destinosDaCandidatura = () => comExtras(DESTINOS_CAMPANHA, EXTRAS.destinos);
// "e-mail" nunca quebra no hífen
const semQuebra = (t) => esc(t).replace(/e-mail/g, '<span class="nw">e-mail</span>');
const SEM_NOME = 'Pessoa sem nome à vista';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const TIPO_PERFIL = { acesso_total: 'Acesso total', lideranca: 'Liderança', organizacao: 'Só números', personalizado: 'Criado pela equipe' };

// o que cada perfil abre e pode fazer, em nomes claros
const podeFazer = (p) => PERMISSOES().filter(([k]) => p[k]).map(([, n]) => n);
const nomeDestino = (k) => [...destinosDaCandidatura(), ...DESTINOS_ORGANIZACAO].find(([x]) => x === k)?.[1];
// Frente não é destino do banco: só o Acesso total da candidatura abre
const abreDe = (p) => [...(p.destinos || []).map(nomeDestino), p.tipo === 'acesso_total' && p.destinos?.includes('ajustes') && 'Frente'].filter(Boolean).join(', ');
export const COLUNAS_PERFIL = [{ campo: 'nome', nome: 'Perfil' }, { nome: 'Tipo', valor: (p) => TIPO_PERFIL[p.tipo] || p.tipo }, { nome: 'Telas que abre', valor: abreDe }, { nome: 'O que pode fazer', valor: (p) => podeFazer(p).join('. ') }];

export async function telaEquipe(alvo, ctx, params) {
  const org = ctx.tipo === 'organizacao';
  const nome = org ? 'Acessos' : 'Equipe', naTela = lugarDoToque(alvo);
  const [todos, perfis, regioes, espera] = await Promise.all([dados.equipe_listar(ctx.acesso), dados.perfil_listar(ctx.acesso), org ? [] : dados.regiao_listar(ctx.acesso).catch(() => null),
    org ? { total: 0, linhas: [] } : dados.equipe_pedido_listar(ctx.acesso)]);
  const membros = await comPerfilVisto(ctx, todos, perfis), pedidos = { ...espera, linhas: await comPerfilVisto(ctx, espera.linhas, perfis) };
  const recarregar = recarregador(telaEquipe, alvo, ctx);
  const servem = perfis.filter(ctx.pode.cabe); // os perfis que este acesso pode dar
  // veio de Hoje (#/equipe?pedidos=1): o endereço perde o pedido, para recarregar não abrir a janela de novo
  const deHoje = params.get('pedidos') === '1' && naTela();
  if (deHoje) { params.delete('pedidos'); ctx.mudarEndereco(params); }
  alvo.replaceChildren(Painel({ ctx, params, nome, ajuda: AJUDAS.equipe, medida: ['acesso', 'acessos'], busca: ctx.pode.verDados ? 'Buscar pelo nome' : null,
    recolher: true, linhas: membros.map((m) => ({ ...m, situacao: m.ativo ? 'ativo' : 'desativado' })),
    toques: [{ campo: 'situacao', valor: 'ativo', nome: 'Ativos' }, { campo: 'situacao', valor: 'desativado', nome: 'Desativados' }],
    escolhas: [{ campo: 'perfil', nome: 'Perfil', opcoes: opcoesDePerfil(membros) }],
    botoes: ctx.pode.equipe ? [botaoAcao('Incluir pessoa', 'incluir-pessoa', (b) => janelaIncluir({ ctx, perfis: servem, regioes, origem: b, depois: recarregar }))] : [],
    baixar: baixadorLocal({ nome: 'equipe', titulo: nome, colunas: planilhaDe('equipe').colunas, ler: () => dados.planilha(ctx.acesso, org ? 'acessos' : 'equipe'), arrumar: (l) => comPerfilVisto(ctx, l, perfis) }),
    antes: pedidos.total ? secaoPedidos({ ctx, pedidos, perfis: servem, regioes, depois: recarregar }) : null,
    colunas: [{ campo: 'nome', nome: 'Nome', principal: true, formato: (l) => esc(l.nome || SEM_NOME) }, ...(ctx.pode.verDados ? [{ campo: 'email', nome: 'E-mail' }] : []), { campo: 'perfil', nome: 'Perfil' },
      { campo: 'situacao', nome: 'Situação', formato: (l) => (l.ativo ? 'Ativo' : '<span class="apoio">Desativado</span>') }],
    aoAbrir: (l, b) => janelaAcesso({ ctx, membro: l, perfis: servem, regioes, origem: b, depois: recarregar }),
    vazio: { titulo: 'Nenhum acesso ainda', texto: ctx.pode.equipe ? 'Toque em Incluir pessoa.' : 'Quem coordena a equipe inclui o primeiro.' } }));
  // 1 pedido só: a janela de aprovar já abre. Com mais, a pessoa escolhe na lista do alto
  if (deHoje && pedidos.total) { abrirPedidos(alvo.querySelector('.pedidos-caixa')); if (pedidos.total === 1) alvo.querySelector('[data-acao=aprovar-pedido]')?.click(); else alvo.querySelector('.pedidos-caixa').scrollIntoView({ block: 'nearest' }); }
}

/* ---------- pedidos de acesso ---------- */
// no celular, o cartão começa numa linha só, com "Ver", para a lista da equipe aparecer; na tela maior está sempre aberto
function abrirPedidos(s, abrir = true) {
  s.classList.toggle('aberta', abrir);
  const b = s.querySelector('[data-ver-pedidos-acesso]');
  b.setAttribute('aria-expanded', String(abrir));
  b.textContent = abrir ? 'Esconder' : 'Ver';
}
function secaoPedidos({ ctx, pedidos, perfis, regioes, depois }) {
  const ul = html('<ul class="linhas-simples pedidos-acesso"></ul>');
  for (const p of pedidos.linhas) {
    const nome = p.nome || SEM_NOME;
    const li = html(`<li data-pedido="${esc(p.pedido)}"><span class="quem-l"><b>${esc(nome)}</b><span>${esc(`Perfil pedido: ${p.perfil}. Pediu em ${fDataHoraFrase(p.pedido_em)}.${p.ja_estava ? ' Já estava na rede.' : ''}`)}</span></span></li>`);
    if (p.pode_decidir) {
      const acoes = html('<div class="acoes"></div>');
      acoes.append(botaoAcao('Aprovar', 'aprovar-pedido', (b) => janelaAprovar({ ctx, pedido: p, nome, perfis, regioes, origem: b, depois })),
        botaoAcao('Recusar', '', () => {
          li.classList.add('saindo');
          gravarComAviso(`Pedido de ${nome} recusado.`, () => dados.equipe_pedido_recusar(ctx.acesso, p.pedido), { depois, voltar: () => li.classList.remove('saindo') });
        }, 'bt sec'));
      acoes.querySelectorAll('button').forEach((b) => b.setAttribute('aria-label', `${b.textContent} o pedido de ${nome}`));
      li.append(acoes);
    }
    ul.append(li);
  }
  const s = secao(plural(pedidos.total, 'pedido de acesso', 'pedidos de acesso'), AJUDAS.pedidosDeAcesso, ul);
  s.classList.add('cartao', 'pedidos-caixa');
  s.querySelector('h2').after(botaoAcao('Ver', '', () => abrirPedidos(s, !s.classList.contains('aberta')), 'bt sec so-celular'));
  s.querySelector('h2 + button').dataset.verPedidosAcesso = '';
  abrirPedidos(s, false);
  return s;
}

function janelaAprovar({ ctx, pedido: p, nome, perfis, regioes, origem, depois }) {
  // sem o e-mail à vista, o banco usa o do pedido; o campo só troca ou completa
  const dica = p.email ? `A pessoa entra na ${NOME_PRODUTO} com este e-mail.` : p.tem_email ? 'O pedido já tem e-mail. Preencha só para trocar.' : 'O pedido veio sem e-mail. Digite o da pessoa.';
  const form = html(`<form class="secao form-equipe" novalidate>
    <div class="campo"><label for="pa-email">E-mail</label><p class="dica" id="pa-email-d">${semQuebra(dica)}</p><input id="pa-email" type="email" inputmode="email" autocomplete="off" aria-describedby="pa-email-d" value="${esc(p.email || '')}"></div>
    <div class="campo"><label for="pa-perfil">Perfil</label><select id="pa-perfil">${opcoesPerfil(perfis, p.perfil_id)}</select></div>
    ${campoRegiao('pa-regiao', regioes)}<div class="pe-janela"><p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Aprovar o acesso</button></div></form>`);
  const j = abrirJanela({ titulo: `Aprovar o acesso de ${nome}`, conteudo: form, origem });
  const erro = form.querySelector('[role="alert"]'), ok = form.querySelector('[type="submit"]'), campo = form.querySelector('#pa-email');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const email = campo.value.trim();
    if (email ? !EMAIL.test(email) : !p.tem_email) { erro.textContent = 'Digite um e-mail válido.'; return campo.focus(); }
    ok.disabled = true;
    try {
      const r = await dados.equipe_pedido_aprovar(ctx.acesso, p.pedido, { ...(email && email !== p.email ? { email } : {}), perfil: form.querySelector('#pa-perfil').value, regiao: form.querySelector('#pa-regiao')?.value || null });
      j.fechar();
      mostrarSenhaInicial({ titulo: 'Acesso aprovado', email: email || nome, senha: r.senha_inicial, conta_nova: r.conta_nova, repetida: r.repetida, aviso: r.aviso_email, gerar: senhaPeloEmail(ctx, email), aoFechar: depois });
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
}
// a resposta com a senha se perdeu: acha o acesso pelo e-mail e gera outra
const senhaPeloEmail = (ctx, email) => async () => {
  const m = (await dados.equipe_listar(ctx.acesso)).find((x) => email && x.email === email.toLowerCase());
  if (!m) throw new Error('O acesso está na lista de Equipe. Abra a pessoa e toque em Gerar senha nova.');
  return dados.equipe_senha_nova(ctx.acesso, m.id);
};

/* ---------- perfis ---------- */
export async function telaPerfis(alvo, ctx, params) {
  const perfis = await dados.perfil_listar(ctx.acesso);
  const recarregar = recarregador(telaPerfis, alvo, ctx);
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Perfis', ajuda: AJUDAS.perfis, medida: ['perfil', 'perfis'], busca: 'Buscar pelo nome', classe: 'perfis',
    linhas: perfis.map((p) => ({ ...p, origem: p.fixo ? 'fixo' : 'criado' })),
    toques: [{ campo: 'origem', valor: 'fixo', nome: 'Fixos' }, { campo: 'origem', valor: 'criado', nome: 'Criados pela equipe' }],
    botoes: ctx.pode.equipe ? [botaoAcao('Criar perfil', 'criar-perfil', (b) => janelaPerfil({ ctx, origem: b, depois: recarregar }))] : [],
    baixar: baixadorLocal({ nome: 'perfis', titulo: 'Perfis', colunas: COLUNAS_PERFIL, ler: () => dados.planilha(ctx.acesso, 'perfis') }),
    cartao: (p) => {
      const pode = podeFazer(p);
      const c = html(`<article class="cartao perfil-cartao"><div class="cab"><b>${esc(p.nome)}</b><span class="apoio">${esc(TIPO_PERFIL[p.tipo] || p.tipo)}${p.fixo ? '. Perfil fixo' : ''}</span></div>
        <p>Abre: ${esc(abreDe(p) || 'nenhuma tela')}.</p><p class="apoio">${pode.length ? semQuebra(pode.join('. ')) + '.' : 'Sem permissão a mais: só olha os números.'}</p></article>`);
      if (!p.fixo && ctx.pode.equipe && ctx.pode.cabe(p)) { const a = html('<div class="acoes"></div>'); a.append(botaoAcao('Mudar perfil', '', (b) => janelaPerfil({ ctx, perfil: p, origem: b, depois: recarregar }), 'bt sec')); c.append(a); }
      return c;
    },
    vazio: { titulo: 'Nenhum perfil ainda', texto: ctx.pode.equipe ? 'Toque em Criar perfil.' : 'Quem coordena a equipe cria o primeiro.' } }));
}

/* ---------- campos comuns ---------- */
const opcoesPerfil = (perfis, atual = '') => perfis.map((p) => `<option value="${esc(p.id)}" ${p.id === atual ? 'selected' : ''}>${esc(p.nome)}</option>`).join('');
// regioes nulo: a lista não carregou
const SEM_REGIOES = '<p class="apoio" data-sem-regioes>As regiões não carregaram. O campo Região volta quando você abrir esta tela de novo.</p>';
const opcoesRegiao = (regioes, atual = '') => `<option value="">Todas as regiões</option>${regioes.map((r) => `<option value="${esc(r.id)}" ${r.id === atual ? 'selected' : ''}>${esc(r.nome)}</option>`).join('')}`;

const campoRegiao = (id, regioes) => (!regioes ? SEM_REGIOES : !regioes.length ? '' : `<div class="campo"><label for="${id}">Região <span class="opc">(opcional)</span></label><select id="${id}">${opcoesRegiao(regioes)}</select></div>`);

// pessoa da rede escolhida na lista com busca (pessoas_listar)
function campoPessoa(ctx, form) {
  const caixa = html('<div class="campo"><label for="eq-pessoa">Pessoa da rede <span class="opc">(opcional)</span></label><p class="dica" id="eq-pessoa-d">Para quem vê só a própria rede. Digite o nome e toque na pessoa.</p><input id="eq-pessoa" aria-describedby="eq-pessoa-d"><p class="retorno" aria-live="polite"></p></div>');
  let escolhida = null;
  ligarCombo({
    input: caixa.querySelector('input'),
    buscar: buscarPessoa(ctx),
    aoEscolher: (it) => { escolhida = it; caixa.querySelector('.retorno').textContent = it ? `Pessoa: ${it.texto}.` : ''; },
  });
  form.append(caixa);
  return () => escolhida?.valor || null;
}

/* ---------- incluir pessoa ---------- */
export function janelaIncluir({ ctx, perfis, regioes = [], origem, depois, incluir = null, gerar = null, titulo = 'Incluir pessoa', nota = '' }) {
  const org = !ctx || ctx.tipo === 'organizacao';
  const form = html(`<form class="secao form-equipe" novalidate>
    <div class="campo"><label for="eq-nome">Nome completo</label><input id="eq-nome" autocomplete="off" maxlength="80"></div>
    <div class="campo"><label for="eq-email">E-mail</label><p class="dica" id="eq-email-d">A pessoa entra na ${NOME_PRODUTO} com este <span class="nw">e-mail</span>.</p><input id="eq-email" type="email" inputmode="email" autocomplete="off" aria-describedby="eq-email-d"></div>
    <div class="campo"><label for="eq-perfil">Perfil</label>${nota ? `<p class="dica" id="eq-perfil-d">${esc(nota)}</p>` : ''}<select id="eq-perfil"${nota ? ' aria-describedby="eq-perfil-d"' : ''}>${opcoesPerfil(perfis.filter((p) => p.tipo !== 'lideranca' || !org))}</select></div>
    ${org ? '' : campoRegiao('eq-regiao', regioes)}
    </form>`);
  const lerPessoa = ctx && !org && ctx.pode.verDados ? campoPessoa(ctx, form) : () => null;
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Incluir</button>');
  form.append(PeJanela(erro, ok));
  const j = abrirJanela({ titulo, conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const nome = form.querySelector('#eq-nome').value.trim(), email = form.querySelector('#eq-email').value.trim();
    if (nome.split(/\s+/).length < 2) { erro.textContent = 'Digite o nome completo.'; return form.querySelector('#eq-nome').focus(); }
    if (!EMAIL.test(email)) { erro.textContent = 'Digite um e-mail válido.'; return form.querySelector('#eq-email').focus(); }
    ok.disabled = true;
    try {
      const perfil = form.querySelector('#eq-perfil').value;
      const r = incluir ? await incluir({ nome, email, perfil }) : await dados.equipe_incluir(ctx.acesso, nome, email, perfil, form.querySelector('#eq-regiao')?.value || null, lerPessoa());
      j.fechar();
      mostrarSenhaInicial({ titulo: 'Acesso incluído', email, senha: r.senha_inicial, conta_nova: r.conta_nova, repetida: r.repetida, aviso: r.aviso_email, gerar: gerar ? () => gerar(email.toLowerCase()) : senhaPeloEmail(ctx, email), aoFechar: depois });
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#eq-nome').focus();
  return j;
}

/* ---------- um acesso ---------- */
function janelaAcesso({ ctx, membro: m, perfis, regioes, origem, depois }) {
  const org = ctx.tipo === 'organizacao';
  // perfis já vem com o teto: acesso de perfil acima do meu abre só para ler
  const muda = ctx.pode.equipe && perfis.some((p) => p.id === m.perfil_id);
  const quem = m.nome || m.email || SEM_NOME;
  const corpo = html(`<div class="secao">
    <dl class="ficha-dados">${linhaNomeCompleto(m)}${m.email ? `<div><dt>E-mail</dt><dd>${esc(m.email)}</dd></div>` : ''}<div><dt>Perfil</dt><dd>${esc(m.perfil || '')}</dd></div>
      ${m.pessoa ? `<div><dt>Pessoa da rede</dt><dd>${esc(m.pessoa)}</dd></div>` : ''}<div><dt>Desde</dt><dd>${esc(fData(m.criado_em))}</dd></div>
      <div><dt>Situação</dt><dd>${m.ativo ? 'Ativo' : 'Desativado'}</dd></div></dl>
    ${muda ? `<form class="form-acesso" novalidate><div class="campo"><label for="ac-perfil">Perfil</label><select id="ac-perfil">${opcoesPerfil(perfis, m.perfil_id)}</select></div>
      ${org ? '' : regioes ? `<div class="campo"><label for="ac-regiao">Região</label><select id="ac-regiao">${opcoesRegiao(regioes, m.regiao_id || '')}</select></div>` : SEM_REGIOES}
      <div class="pe-janela"><p class="retorno erro" role="alert"></p><div class="acoes"><button type="submit" class="bt">Gravar o acesso</button><button type="button" class="bt sec" data-senha>Gerar senha nova</button><button type="button" class="bt sec" data-ativo>${m.ativo ? 'Desativar' : 'Reativar'}</button></div></div></form>` : `<p class="apoio" data-so-ler>${ctx.pode.equipe ? 'Este acesso tem um perfil acima do seu. Só quem tem Acesso total muda.' : 'O seu perfil abre a Equipe só para ler.'}</p>`}</div>`);
  const j = abrirJanela({ titulo: quem, conteudo: corpo, origem });
  if (!muda) return;
  const erro = corpo.querySelector('[role="alert"]');
  corpo.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const p = { perfil: corpo.querySelector('#ac-perfil').value };
    // sem a lista de regiões, a região do acesso não vai no pedido: mandar vazio abriria todas
    const regiao = corpo.querySelector('#ac-regiao');
    if (regiao) p.regiao = regiao.value || null;
    try { await dados.equipe_mudar(ctx.acesso, m.id, p); j.fechar(); avisar('Acesso gravado.'); depois(); } catch (ex) { erro.textContent = ex.message; }
  });
  corpo.querySelector('[data-senha]').addEventListener('click', (e) => confirmarSenhaNova({ nome: quem, email: m.email || quem, origem: e.currentTarget, gerar: () => dados.equipe_senha_nova(ctx.acesso, m.id) }));
  corpo.querySelector('[data-ativo]').addEventListener('click', async () => {
    if (!m.ativo) {
      try { await dados.equipe_mudar(ctx.acesso, m.id, { ativo: true }); j.fechar(); avisar('Acesso reativado.'); depois(); } catch (ex) { erro.textContent = ex.message; }
      return;
    }
    j.fechar();
    gravarComAviso(`Acesso de ${quem} desativado.`, () => dados.equipe_mudar(ctx.acesso, m.id, { ativo: false }), { depois });
  });
}

// gerar senha nova: a atual deixa de valer; a nova aparece 1 vez
export function confirmarSenhaNova({ nome, email, origem, gerar }) {
  const corpo = html(`<div class="secao"><p>A senha atual de <b>${esc(nome)}</b> deixa de valer. A senha nova aparece 1 vez, para você repassar.</p>
    <div class="pe-janela"><p class="retorno erro" role="alert"></p><button type="button" class="bt cheio">Gerar senha nova</button></div></div>`);
  const j = abrirJanela({ titulo: 'Gerar senha nova', conteudo: corpo, estreita: true, origem });
  const ok = corpo.querySelector('.bt');
  ok.addEventListener('click', async () => {
    ok.disabled = true;
    try {
      const r = await gerar();
      j.fechar();
      mostrarSenhaInicial({ titulo: 'Senha nova', email, senha: r.senha_inicial, conta_nova: true, repetida: r.repetida, aviso: r.aviso_email, gerar });
    } catch (ex) { ok.disabled = false; corpo.querySelector('[role="alert"]').textContent = ex.message; }
  });
}

/* ---------- criar e mudar perfil ---------- */
function janelaPerfil({ ctx, perfil = null, origem, depois }) {
  const { cabe } = ctx.pode;
  // só o que este acesso pode dar
  const destinos = (ctx.tipo === 'organizacao' ? DESTINOS_ORGANIZACAO : destinosDaCandidatura()).filter(([k]) => cabe({ destinos: [k] }));
  const tem = (k) => (perfil ? !!perfil[k] : false);
  const form = html('<form class="secao form-perfil" novalidate></form>');
  const campoNome = html(`<div class="campo"><label for="pf-nome">Nome do perfil</label><p class="dica" id="pf-nome-d">${NOME_PERFIL.dica}</p><input id="pf-nome" maxlength="${NOME_PERFIL.max}" autocomplete="off" aria-describedby="pf-nome-d pf-nome-e" value="${esc(perfil?.nome || '')}" placeholder="Coordenação"><p class="retorno erro" id="pf-nome-e"></p></div>`);
  const nomeInput = campoNome.querySelector('input');
  const erroNome = (texto) => { campoNome.querySelector('.retorno').textContent = texto; if (texto) { nomeInput.setAttribute('aria-invalid', 'true'); nomeInput.focus({ preventScroll: true }); campoNome.scrollIntoView({ block: 'nearest' }); } else nomeInput.removeAttribute('aria-invalid'); };
  nomeInput.addEventListener('input', () => erroNome(''));
  const telas = html(`<fieldset class="campo"><legend>Telas que o perfil abre</legend>
    ${ctx.pode.total ? '' : '<p class="dica">O perfil criado por você abre as mesmas telas que o seu, ou menos.</p>'}${ctx.tipo === 'organizacao' ? '' : '<p class="dica">Frente, papel das pessoas e regiões ficam só com o perfil Acesso total.</p>'}
    <div class="caixas">${destinos.map(([k, n]) => `<label class="caixa"><input type="checkbox" name="destino" value="${k}" ${perfil?.destinos?.includes(k) ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>`);
  const permissoes = html('<fieldset class="campo"><legend>O que o perfil pode fazer</legend><div class="caixas permissoes"></div></fieldset>');
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const caixa = permissoes.querySelector('.permissoes');
  const semArea = []; // as que não combinam com quem vê só uma parte da rede
  for (const [k, nome, texto, { soTotal, semArea: fora, destino } = {}] of PERMISSOES()) {
    if (ctx.tipo === 'organizacao' && DE_AREA.includes(k)) continue;
    if (soTotal ? !ctx.pode.total : !cabe({ [k]: true })) continue;
    if (fora) semArea.push([k, destino, nome]);
    const linha = html(`<div class="permissao"><label class="caixa"><input type="checkbox" name="${k}" ${tem(k) ? 'checked' : ''}><span>${semQuebra(nome)}</span></label></div>`);
    linha.append(Ajuda(nome, [texto]));
    caixa.append(linha);
  }
  // a permissão e a tela dela andam juntas; a que não combina com área restrita fica desligada quando a outra está marcada
  const caixinha = (n, v) => form.querySelector(`[name="${n}"]${v ? `[value="${v}"]` : ''}`);
  const combinar = (e) => {
    for (const [k, destino, nome] of semArea) {
      const p = caixinha(k), t = caixinha('destino', destino), area = DE_AREA.map((a) => caixinha(a)).filter(Boolean);
      if (t && e?.target === t) p.checked = t.checked; else if (t && e?.target === p) t.checked = p.checked;
      const restrito = area.some((a) => a.checked);
      for (const x of [p, t]) if (x) x.disabled = restrito;
      for (const a of area) a.disabled = p.checked;
      const nota = caixa.querySelector('[data-combina]');
      if (nota) nota.textContent = restrito ? `${nome} não combina com ver só uma parte da rede.` : p.checked && area.length ? `Com ${nome}, o perfil vê a rede inteira.` : '';
    }
  };
  if (semArea.length) caixa.append(html('<p class="dica" data-combina aria-live="polite"></p>'));
  form.addEventListener('change', combinar);
  const marcados = () => [...telas.querySelectorAll(':checked')].map((x) => x.value);
  const passos = Passos(form, { erro, livre: !!perfil, enviar: html(`<button type="submit" class="bt">${perfil ? 'Gravar o perfil' : 'Criar perfil'}</button>`),
    passos: [{ nome: 'Nome e telas', els: [campoNome, telas], conferir: () => (NOME_PERFIL.norm(nomeInput.value).erro ? (erroNome(NOME_PERFIL.regra), ['', nomeInput]) : marcados().length ? null : ['Marque 1 tela ou mais.', telas.querySelector('input')]) },
      { nome: 'Permissões', els: [permissoes] }] });
  combinar();
  const j = abrirJanela({ titulo: perfil ? `Mudar o perfil ${perfil.nome}` : 'Criar perfil', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = nomeInput.value.trim();
    const d = { nome, destinos: marcados() };
    for (const [k] of PERMISSOES()) { const x = form.querySelector(`[name="${k}"]`); if (x) d[k] = x.checked; }
    try {
      if (perfil) await dados.perfil_mudar(ctx.acesso, perfil.id, d); else await dados.perfil_criar(ctx.acesso, d);
      j.fechar();
      avisar(perfil ? 'Perfil gravado.' : `Perfil ${nome} criado.`);
      depois();
    } catch (ex) {
      if (!['perfil_repetido', 'perfil_nome_invalido'].includes(ex.codigo)) { erro.textContent = ex.message; return; }
      // o nome fica no 1º passo: a tela volta a ele e mostra o erro no campo
      passos.mostrar(0, false);
      erroNome(ex.message);
    }
  });
  form.querySelector('#pf-nome').focus();
}
