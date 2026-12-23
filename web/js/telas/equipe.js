/* web/js/telas/equipe.js
   Equipe da candidatura e Acessos da organização (equipe_listar, perfil_listar): quem tem acesso e com qual perfil.
   Incluir pessoa: nome, e-mail, perfil, região e pessoa da rede (estes 2 só na candidatura). A senha inicial aparece
   1 vez, na janela, com "Copiar" e o aviso de repassar. Cada acesso abre na janela: mudar perfil, gerar senha nova,
   desativar com "Desfazer". Perfis: os fixos e os criados, com as permissões em nomes claros e o "?" de cada uma. */
import dados from '../dados.js';
import { esc, html, fDataCompleta } from '../util.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { mostrarSenhaInicial } from '../componentes/senha-inicial.js';
import { ligarCombo } from '../campos/combo.js';
import { AJUDAS } from './ajudas.js';
import { linhaNomeCompleto } from '../exibicao.js';

// destinos que um perfil pode abrir, com o nome da tela. A tela Rede junta 3 destinos do banco
export const DESTINOS_CAMPANHA = [['inicio', 'Hoje'], ['pessoas', 'Rede: pessoas'], ['minha_rede', 'Rede: só a própria'], ['mapa', 'Rede: mapa e regiões'], ['convites', 'Convites'],
  ['equipe', 'Equipe'], ['gastos', 'Gastos'], ['simular', 'Simular votos'], ['planilhas', 'Planilhas'], ['historico', 'Histórico'], ['ajustes', 'Ajustes']];
export const DESTINOS_ORGANIZACAO = [['candidaturas', 'Candidaturas'], ['convites', 'Convites'], ['acessos', 'Acessos'], ['marca', 'Marca'], ['historico', 'Histórico']];
// permissões do perfil: nome claro e o que cada uma deixa fazer
export const PERMISSOES = [
  ['ver_dados_pessoais', 'Ver nome, celular e e-mail das pessoas', 'Sem esta permissão, a pessoa vê só números e cidades, nunca nomes.'],
  ['editar', 'Mudar dados', 'Deixa marcar contato, mudar papel, criar link e incluir gasto. Sem ela, a pessoa só olha.'],
  ['financeiro', 'Ver e lançar gastos', 'Deixa abrir Gastos, incluir gasto, registrar pagamento e aprovar gasto de outra pessoa.'],
  ['so_propria_rede', 'Ver só a própria rede', 'A pessoa vê só quem entrou pela rede dela. Pede a pessoa da rede no acesso.'],
  ['preso_a_regiao', 'Ver só a própria região', 'A pessoa vê só as cidades da região do acesso. Pede a região no acesso.'],
];
// "e-mail" nunca quebra no hífen
const semQuebra = (t) => esc(t).replace(/e-mail/g, '<span class="nw">e-mail</span>');
const TIPO_PERFIL = { acesso_total: 'Acesso total', lideranca: 'Liderança', organizacao: 'Só números', personalizado: 'Criado pela equipe' };

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

export async function telaEquipe(alvo, ctx) {
  const org = ctx.tipo === 'organizacao';
  const titulo = org ? 'Acessos' : 'Equipe';
  const [membros, perfis, regioes] = await Promise.all([dados.equipe_listar(ctx.acesso), dados.perfil_listar(ctx.acesso), org ? [] : dados.regiao_listar(ctx.acesso).catch(() => [])]);
  const recarregar = () => telaEquipe(alvo, ctx).catch((e) => alvo.replaceChildren(html(`<h1>${titulo}</h1>`), Estado.erro({ texto: e.message, tentar: recarregar })));
  const linhas = membros.map((m) => ({ ...m, situacao: m.ativo ? 'ativo' : 'desativado' }));
  const incluir = html('<button type="button" class="bt bt-topo" data-acao="incluir-pessoa">Incluir pessoa</button>');
  incluir.addEventListener('click', () => janelaIncluir({ ctx, perfis, regioes, origem: incluir, depois: recarregar }));
  const lista = Lista({
    fonte: fonteLocal(linhas), medida: ['acesso', 'acessos'], rotuloBusca: 'Buscar pelo nome',
    colunas: [{ campo: 'nome', nome: 'Nome', principal: true }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' },
      { campo: 'situacao', nome: 'Situação', formato: (l) => (l.ativo ? 'Ativo' : '<span class="apoio">Desativado</span>') }],
    filtros: [{ campo: 'perfil_id', nome: 'Perfil', todos: 'Todos', opcoes: perfis.map((p) => [p.id, p.nome]) },
      { campo: 'situacao', nome: 'Situação', todos: 'Todas', opcoes: [['ativo', 'Ativo'], ['desativado', 'Desativado']] }],
    aoAbrir: (l, b) => janelaAcesso({ ctx, membro: l, perfis, regioes, origem: b, depois: recarregar }),
  });
  const topo = html(`<div class="secao-topo"><h1>${titulo}</h1></div>`);
  topo.append(incluir);
  const criar = html('<button type="button" class="bt sec bt-topo" data-acao="criar-perfil">Criar perfil</button>');
  criar.addEventListener('click', () => janelaPerfil({ ctx, origem: criar, depois: recarregar }));
  alvo.replaceChildren(topo, html(`<p class="t-abertura">${org ? 'Quem entra na organização e com qual perfil.' : 'Quem entra na candidatura e com qual perfil.'}</p>`),
    secao('Acessos', AJUDAS.equipe, lista), secao('Perfis', AJUDAS.perfis, criar, cartoesPerfis(perfis, ctx, recarregar)));
}

function cartoesPerfis(perfis, ctx, recarregar) {
  const g = html('<div class="perfis"></div>');
  for (const p of perfis) {
    const pode = PERMISSOES.filter(([k]) => p[k]).map(([, n]) => n);
    const c = html(`<article class="cartao perfil-cartao"><div class="cab"><b>${esc(p.nome)}</b><span class="apoio">${esc(TIPO_PERFIL[p.tipo] || p.tipo)}${p.fixo ? '. Perfil fixo' : ''}</span></div>
      <p class="apoio">${pode.length ? semQuebra(pode.join('. ')) + '.' : 'Sem permissão a mais: só olha os números.'}</p></article>`);
    if (!p.fixo) {
      const b = html('<button type="button" class="bt sec">Mudar perfil</button>');
      b.addEventListener('click', () => janelaPerfil({ ctx, perfil: p, origem: b, depois: recarregar }));
      const a = html('<div class="acoes"></div>');
      a.append(b);
      c.append(a);
    }
    g.append(c);
  }
  return g;
}

/* ---------- campos comuns ---------- */
const opcoesPerfil = (perfis, atual = '') => perfis.map((p) => `<option value="${esc(p.id)}" ${p.id === atual ? 'selected' : ''}>${esc(p.nome)}</option>`).join('');
const opcoesRegiao = (regioes, atual = '') => `<option value="">Todas as regiões</option>${regioes.map((r) => `<option value="${esc(r.id)}" ${r.id === atual ? 'selected' : ''}>${esc(r.nome)}</option>`).join('')}`;

// pessoa da rede escolhida na lista com busca (pessoas_listar)
function campoPessoa(ctx, form) {
  const caixa = html('<div class="campo"><label for="eq-pessoa">Pessoa da rede <span class="opc">(opcional)</span></label><p class="dica" id="eq-pessoa-d">Para quem vê só a própria rede. Digite o nome e toque na pessoa.</p><input id="eq-pessoa" aria-describedby="eq-pessoa-d"><p class="retorno" aria-live="polite"></p></div>');
  let escolhida = null;
  ligarCombo({
    input: caixa.querySelector('input'),
    buscar: async (q) => (await dados.pessoas_listar(ctx.acesso, { texto: q }, 1)).linhas.slice(0, 8).map((p) => ({ valor: p.id, texto: p.nome, extra: p.municipio })),
    aoEscolher: (it) => { escolhida = it; caixa.querySelector('.retorno').textContent = it ? `Pessoa: ${it.texto}.` : ''; },
  });
  form.append(caixa);
  return () => escolhida?.valor || null;
}

/* ---------- incluir pessoa ---------- */
export function janelaIncluir({ ctx, perfis, regioes = [], origem, depois, incluir = null, titulo = 'Incluir pessoa' }) {
  const org = !ctx || ctx.tipo === 'organizacao';
  const form = html(`<form class="secao form-equipe" novalidate>
    <div class="campo"><label for="eq-nome">Nome completo</label><input id="eq-nome" autocomplete="off" maxlength="80"></div>
    <div class="campo"><label for="eq-email">E-mail</label><p class="dica" id="eq-email-d">A pessoa entra na Multiplica com este <span class="nw">e-mail</span>.</p><input id="eq-email" type="email" inputmode="email" autocomplete="off" aria-describedby="eq-email-d"></div>
    <div class="campo"><label for="eq-perfil">Perfil</label><select id="eq-perfil">${opcoesPerfil(perfis.filter((p) => p.tipo !== 'lideranca' || !org))}</select></div>
    ${org || !regioes.length ? '' : `<div class="campo"><label for="eq-regiao">Região <span class="opc">(opcional)</span></label><select id="eq-regiao">${opcoesRegiao(regioes)}</select></div>`}
    </form>`);
  const lerPessoa = ctx && !org ? campoPessoa(ctx, form) : () => null;
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Incluir</button>');
  form.append(erro, ok);
  const j = abrirJanela({ titulo, conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const nome = form.querySelector('#eq-nome').value.trim(), email = form.querySelector('#eq-email').value.trim();
    if (nome.split(/\s+/).length < 2) { erro.textContent = 'Digite o nome completo.'; return form.querySelector('#eq-nome').focus(); }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { erro.textContent = 'Digite um e-mail válido.'; return form.querySelector('#eq-email').focus(); }
    ok.disabled = true;
    try {
      const perfil = form.querySelector('#eq-perfil').value;
      const r = incluir ? await incluir({ nome, email, perfil }) : await dados.equipe_incluir(ctx.acesso, nome, email, perfil, form.querySelector('#eq-regiao')?.value || null, lerPessoa());
      j.fechar();
      mostrarSenhaInicial({ titulo: 'Acesso incluído', email, senha: r.senha_inicial, conta_nova: r.conta_nova, aoFechar: depois });
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#eq-nome').focus();
  return j;
}

/* ---------- um acesso ---------- */
function janelaAcesso({ ctx, membro: m, perfis, regioes, origem, depois }) {
  const org = ctx.tipo === 'organizacao';
  const corpo = html(`<div class="secao">
    <dl class="ficha-dados">${linhaNomeCompleto(m)}<div><dt>E-mail</dt><dd>${esc(m.email || '')}</dd></div><div><dt>Perfil</dt><dd>${esc(m.perfil || '')}</dd></div>
      ${m.pessoa ? `<div><dt>Pessoa da rede</dt><dd>${esc(m.pessoa)}</dd></div>` : ''}<div><dt>Desde</dt><dd>${esc(fDataCompleta(m.criado_em))}</dd></div>
      <div><dt>Situação</dt><dd>${m.ativo ? 'Ativo' : 'Desativado'}</dd></div></dl>
    <form class="form-acesso" novalidate><div class="campo"><label for="ac-perfil">Perfil</label><select id="ac-perfil">${opcoesPerfil(perfis, m.perfil_id)}</select></div>
      ${org ? '' : `<div class="campo"><label for="ac-regiao">Região</label><select id="ac-regiao">${opcoesRegiao(regioes, m.regiao_id || '')}</select></div>`}
      <p class="retorno erro" role="alert"></p><button type="submit" class="bt">Gravar o acesso</button></form>
    <div class="acoes"><button type="button" class="bt sec" data-senha>Gerar senha nova</button><button type="button" class="bt sec" data-ativo>${m.ativo ? 'Desativar' : 'Reativar'}</button></div></div>`);
  const j = abrirJanela({ titulo: m.nome || m.email, conteudo: corpo, origem });
  const erro = corpo.querySelector('[role="alert"]');
  corpo.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const p = { perfil: corpo.querySelector('#ac-perfil').value };
    if (!org) p.regiao = corpo.querySelector('#ac-regiao').value || null;
    try { await dados.equipe_mudar(ctx.acesso, m.id, p); j.fechar(); avisar('Acesso gravado.'); depois(); } catch (ex) { erro.textContent = ex.message; }
  });
  corpo.querySelector('[data-senha]').addEventListener('click', (e) => confirmarSenhaNova({ nome: m.nome || m.email, email: m.email, origem: e.currentTarget, gerar: () => dados.equipe_senha_nova(ctx.acesso, m.id) }));
  corpo.querySelector('[data-ativo]').addEventListener('click', async () => {
    if (!m.ativo) {
      try { await dados.equipe_mudar(ctx.acesso, m.id, { ativo: true }); j.fechar(); avisar('Acesso reativado.'); depois(); } catch (ex) { erro.textContent = ex.message; }
      return;
    }
    j.fechar();
    avisar(`Acesso de ${m.nome || m.email} desativado.`, {
      aoConfirmar: () => dados.equipe_mudar(ctx.acesso, m.id, { ativo: false }).then(depois).catch((ex) => avisar(`Não foi possível gravar. ${ex.message}`)),
    });
  });
}

// gerar senha nova: a atual deixa de valer; a nova aparece 1 vez
export function confirmarSenhaNova({ nome, email, origem, gerar }) {
  const corpo = html(`<div class="secao"><p>A senha atual de <b>${esc(nome)}</b> deixa de valer. A senha nova aparece 1 vez, para você repassar.</p><p class="retorno erro" role="alert"></p>
    <div class="acoes"><button type="button" class="bt">Gerar senha nova</button></div></div>`);
  const j = abrirJanela({ titulo: 'Gerar senha nova', conteudo: corpo, estreita: true, origem });
  corpo.querySelector('.bt').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try {
      const r = await gerar();
      j.fechar();
      mostrarSenhaInicial({ titulo: 'Senha nova', email, senha: r.senha_inicial, conta_nova: true });
    } catch (ex) { e.currentTarget.disabled = false; corpo.querySelector('[role="alert"]').textContent = ex.message; }
  });
}

/* ---------- criar e mudar perfil ---------- */
function janelaPerfil({ ctx, perfil = null, origem, depois }) {
  const destinos = ctx.tipo === 'organizacao' ? DESTINOS_ORGANIZACAO : DESTINOS_CAMPANHA;
  const tem = (k) => (perfil ? !!perfil[k] : false);
  const form = html(`<form class="secao form-perfil" novalidate>
    <div class="campo"><label for="pf-nome">Nome do perfil</label><input id="pf-nome" maxlength="60" autocomplete="off" value="${esc(perfil?.nome || '')}" placeholder="Financeiro"></div>
    <fieldset class="campo"><legend>Telas que o perfil abre</legend><div class="caixas">${destinos.map(([k, n]) => `<label class="caixa"><input type="checkbox" name="destino" value="${k}" ${perfil?.destinos?.includes(k) ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>
    <fieldset class="campo"><legend>O que o perfil pode fazer</legend><div class="caixas permissoes"></div></fieldset>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">${perfil ? 'Gravar o perfil' : 'Criar perfil'}</button></form>`);
  const caixa = form.querySelector('.permissoes');
  for (const [k, nome, texto] of PERMISSOES) {
    if (ctx.tipo === 'organizacao' && ['so_propria_rede', 'preso_a_regiao'].includes(k)) continue;
    const linha = html(`<div class="permissao"><label class="caixa"><input type="checkbox" name="${k}" ${tem(k) ? 'checked' : ''}><span>${semQuebra(nome)}</span></label></div>`);
    linha.append(Ajuda(nome, [texto]));
    caixa.append(linha);
  }
  const j = abrirJanela({ titulo: perfil ? `Mudar o perfil ${perfil.nome}` : 'Criar perfil', conteudo: form, origem });
  const erro = form.querySelector('[role="alert"]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = form.querySelector('#pf-nome').value.trim();
    if (nome.length < 2) { erro.textContent = 'Digite o nome do perfil.'; return form.querySelector('#pf-nome').focus(); }
    const d = { nome, destinos: [...form.querySelectorAll('[name="destino"]:checked')].map((x) => x.value) };
    if (!d.destinos.length) { erro.textContent = 'Marque 1 tela ou mais.'; return; }
    for (const [k] of PERMISSOES) { const x = form.querySelector(`[name="${k}"]`); if (x) d[k] = x.checked; }
    try {
      if (perfil) await dados.perfil_mudar(ctx.acesso, perfil.id, d); else await dados.perfil_criar(ctx.acesso, d);
      j.fechar();
      avisar(perfil ? 'Perfil gravado.' : `Perfil ${nome} criado.`);
      depois();
    } catch (ex) { erro.textContent = ex.message; }
  });
  form.querySelector('#pf-nome').focus();
}
