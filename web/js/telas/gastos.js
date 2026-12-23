/* web/js/telas/gastos.js
   Gastos da candidatura (gasto_listar), só para perfil com financeiro. No alto, combinado, pago e a pagar:
   cada total abre a lista que soma o total. Lista por pessoa e por tipo. Cada gasto abre na janela:
   registrar pagamento, aprovar (quem registrou não aprova) e corrigir antes da aprovação. Reais no padrão brasileiro. */
import dados from '../dados.js';
import { esc, html, fReais, fDataCompleta } from '../util.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { Numero } from '../componentes/numero.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { CampoDinheiro } from '../campos/dinheiro.js';
import { ligarCombo } from '../campos/combo.js';
import { TIPOS_GASTO, FORMAS_PAGAMENTO, nomeDe } from '../referencias.js';
import { AJUDAS } from './ajudas.js';

const centavos = (n) => Math.round((n || 0) * 100) / 100;
const SITUACAO = [['aprovado', 'Aprovado'], ['a_aprovar', 'A aprovar']];

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// linha do gasto pronta para a lista: o que falta pagar e a situação
const linhaGasto = (g) => ({ ...g, nome: g.pessoa || 'Sem pessoa', a_pagar: g.saldo, situacao: g.aprovado_em ? 'aprovado' : 'a_aprovar', tipo: g.tipo_gasto });

function listaGastos(linhas, { valor = null, aoAbrir, inicial = {} } = {}) {
  return Lista({
    fonte: fonteLocal(valor ? linhas.map((l) => ({ ...l, valor: l[valor] })) : linhas), medida: ['gasto', 'gastos'], rotuloBusca: 'Buscar pela pessoa', inicial,
    somaTexto: valor ? (n) => `${fReais(centavos(n))} no total` : null,
    // gasto sem pessoa: "Sem pessoa" é texto simples e o gasto abre pelo tipo
    colunas: [{ campo: 'nome', nome: 'Pessoa', principal: true, abrir: (l) => !!l.pessoa_id }, { campo: 'tipo_nome', nome: 'Tipo', abrir: (l) => !l.pessoa_id, formato: (l) => esc(l.tipo_nome || nomeDe(TIPOS_GASTO, l.tipo_gasto)) },
      { campo: 'valor_combinado', nome: 'Combinado', num: true, formato: (l) => esc(fReais(l.valor_combinado)) },
      { campo: 'pago', nome: 'Pago', num: true, formato: (l) => esc(fReais(l.pago)) },
      { campo: 'a_pagar', nome: 'A pagar', num: true, formato: (l) => esc(fReais(l.a_pagar)) },
      { campo: 'situacao', nome: 'Situação', formato: (l) => esc(nomeDe(SITUACAO, l.situacao)) }],
    filtros: [{ campo: 'tipo', nome: 'Tipo', todos: 'Todos', opcoes: TIPOS_GASTO.filter(([k]) => linhas.some((l) => l.tipo === k)) },
      { campo: 'situacao', nome: 'Situação', todos: 'Todas', opcoes: SITUACAO }],
    aoAbrir,
  });
}

export async function telaGastos(alvo, ctx) {
  const r = await dados.gasto_listar(ctx.acesso);
  const gastos = r.gastos.map(linhaGasto);
  const recarregar = () => telaGastos(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Gastos</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  const abrir = (l, b) => janelaGasto({ ctx, gasto: l, origem: b, depois: recarregar });
  const incluir = html('<button type="button" class="bt bt-topo" data-acao="incluir-gasto">Incluir gasto</button>');
  incluir.addEventListener('click', () => janelaIncluir({ ctx, origem: incluir, depois: recarregar }));
  const topo = html('<div class="secao-topo"><h1>Gastos</h1></div>');
  topo.append(incluir);
  if (!gastos.length) {
    alvo.replaceChildren(topo, Estado.vazio({ titulo: 'Nenhum gasto ainda', texto: 'Inclua o primeiro gasto: quem recebe, o tipo e o valor combinado.' }));
    return;
  }
  // os 3 totais vêm do banco (totais); cada um abre a lista das linhas que somam o mesmo valor
  const totais = [['Combinado', 'valor_combinado', 'combinado', 'Tudo o que a campanha combinou pagar.'], ['Pago', 'pago', 'pago', 'Soma dos pagamentos registrados.'], ['A pagar', 'a_pagar', 'saldo', 'Combinado menos pago.']];
  const grade = html('<div class="numeros"></div>');
  for (const [rotulo, k, total, descricao] of totais) {
    grade.append(Numero({ rotulo, valor: r.totais[total], medida: 'reais', formatar: fReais, descricao,
      aoClicar: (b) => abrirJanela({ titulo: `${rotulo}: gastos que somam o total`, conteudo: listaGastos(gastos.filter((g) => g[k] > 0), { valor: k, aoAbrir: abrir }), origem: b }) }));
  }
  // por pessoa: o que cada pessoa tem a receber
  const porPessoa = Object.values(gastos.reduce((a, g) => {
    const k = g.pessoa_id || '-';
    a[k] ??= { id: k, nome: g.pessoa || 'Sem pessoa', gastos: 0, valor_combinado: 0, pago: 0, a_pagar: 0 };
    a[k].gastos++; a[k].valor_combinado = centavos(a[k].valor_combinado + g.valor_combinado); a[k].pago = centavos(a[k].pago + g.pago); a[k].a_pagar = centavos(a[k].a_pagar + g.a_pagar);
    return a;
  }, {}));
  const pessoas = Lista({
    fonte: fonteLocal(porPessoa.sort((a, b) => b.a_pagar - a.a_pagar)), medida: ['pessoa', 'pessoas'], rotuloBusca: 'Buscar pela pessoa',
    // "Sem pessoa" é texto simples; a lista desses gastos abre pelo número de gastos
    colunas: [{ campo: 'nome', nome: 'Pessoa', principal: true, abrir: (l) => l.id !== '-' }, { campo: 'gastos', nome: 'Gastos', num: true, abrir: (l) => l.id === '-' },
      { campo: 'valor_combinado', nome: 'Combinado', num: true, formato: (l) => esc(fReais(l.valor_combinado)) },
      { campo: 'pago', nome: 'Pago', num: true, formato: (l) => esc(fReais(l.pago)) }, { campo: 'a_pagar', nome: 'A pagar', num: true, formato: (l) => esc(fReais(l.a_pagar)) }],
    aoAbrir: (l, b) => abrirJanela({ titulo: `Gastos de ${l.nome}`, conteudo: listaGastos(gastos.filter((g) => (g.pessoa_id || '-') === l.id), { aoAbrir: abrir }), origem: b }),
  });
  alvo.replaceChildren(topo, html('<p class="t-abertura">Quanto a campanha combinou, pagou e ainda vai pagar.</p>'),
    secao('Totais', AJUDAS.gastosTotais, grade), secao('Gastos', AJUDAS.gastos, listaGastos(gastos, { aoAbrir: abrir })), secao('Por pessoa', AJUDAS.gastosPessoa, pessoas));
}

/* ---------- campos ---------- */
const opcoesTipo = (atual = '') => TIPOS_GASTO.map(([k, n]) => `<option value="${k}" ${k === atual ? 'selected' : ''}>${esc(n)}</option>`).join('');

function janelaIncluir({ ctx, origem, depois }) {
  const form = html(`<form class="secao form-gasto" novalidate>
    <div class="campo"><label for="gs-tipo">Tipo de gasto</label><select id="gs-tipo"><option value="">Escolha o tipo</option>${opcoesTipo()}</select></div></form>`);
  const pessoa = html('<div class="campo"><label for="gs-pessoa">Quem recebe <span class="opc">(opcional)</span></label><p class="dica" id="gs-pessoa-d">Digite o nome e toque na pessoa da rede.</p><input id="gs-pessoa" aria-describedby="gs-pessoa-d"><p class="retorno" aria-live="polite"></p></div>');
  let escolhida = null;
  form.append(pessoa);
  ligarCombo({
    input: pessoa.querySelector('input'),
    buscar: async (q) => (await dados.pessoas_listar(ctx.acesso, { texto: q }, 1)).linhas.slice(0, 8).map((p) => ({ valor: p.id, texto: p.nome, extra: p.municipio })),
    aoEscolher: (it) => { escolhida = it; pessoa.querySelector('.retorno').textContent = it ? `Recebe: ${it.texto}.` : ''; },
  });
  const valor = CampoDinheiro({ rotulo: 'Valor combinado', zero: true, dica: 'Apoio político sem valor fica com 0,00.' });
  form.append(valor.el, html('<label class="caixa"><input type="checkbox" id="gs-spce"><span>Já lançado na prestação de contas (SPCE)</span></label>'));
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Incluir gasto</button>');
  form.append(erro, ok);
  const j = abrirJanela({ titulo: 'Incluir gasto', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const tipo = form.querySelector('#gs-tipo').value;
    if (!tipo) { erro.textContent = 'Escolha o tipo de gasto.'; return form.querySelector('#gs-tipo').focus(); }
    const v = valor.ler();
    if (v.erro) return valor.focar();
    ok.disabled = true;
    try {
      await dados.gasto_incluir(ctx.acesso, { tipo_gasto: tipo, pessoa: escolhida?.valor || null, valor_combinado: v.valor, lancado_spce: form.querySelector('#gs-spce').checked });
      j.fechar();
      avisar(`Gasto de ${fReais(v.valor)} incluído.`);
      depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#gs-tipo').focus();
}

function janelaGasto({ ctx, gasto: g, origem, depois }) {
  const pagamentos = g.pagamentos || [];
  const corpo = html(`<div class="secao">
    <dl class="ficha-dados"><div><dt>Tipo</dt><dd>${esc(g.tipo_nome || nomeDe(TIPOS_GASTO, g.tipo_gasto))}</dd></div><div><dt>Combinado</dt><dd>${esc(fReais(g.valor_combinado))}</dd></div>
      <div><dt>Pago</dt><dd>${esc(fReais(g.pago))}</dd></div><div><dt>A pagar</dt><dd>${esc(fReais(g.a_pagar))}</dd></div>
      <div><dt>Registrado por</dt><dd>${esc(g.registrado_por || '-')}</dd></div><div><dt>Aprovação</dt><dd>${g.aprovado_em ? `${esc(g.aprovado_por || '')}, em ${esc(fDataCompleta(g.aprovado_em))}` : 'A aprovar'}</dd></div></dl>
    <h3>Pagamentos</h3>${pagamentos.length ? `<table class="tabela compacta"><thead><tr><th scope="col">Data</th><th scope="col">Forma</th><th scope="col" class="num">Valor</th></tr></thead><tbody>${pagamentos.map((p) => `<tr><td data-rotulo="Data">${esc(fDataCompleta(p.data))}</td><td data-rotulo="Forma">${esc(nomeDe(FORMAS_PAGAMENTO, p.forma))}</td><td class="num" data-rotulo="Valor">${esc(fReais(p.valor))}</td></tr>`).join('')}</tbody></table>` : '<p class="apoio">Nenhum pagamento registrado.</p>'}
    <p class="retorno erro" role="alert"></p><div class="acoes"></div></div>`);
  const j = abrirJanela({ titulo: `Gasto: ${g.nome}`, conteudo: corpo, origem });
  const erro = corpo.querySelector('[role="alert"]');
  const acoes = corpo.querySelector('.acoes');
  const botao = (texto, classe, fazer) => { const b = html(`<button type="button" class="${classe}">${esc(texto)}</button>`); b.addEventListener('click', fazer); acoes.append(b); };
  if (g.a_pagar > 0) botao('Registrar pagamento', 'bt', (e) => janelaPagamento({ ctx, gasto: g, origem: e.currentTarget, depois: () => { j.fechar(); depois(); } }));
  if (!g.aprovado_em) {
    botao('Aprovar', 'bt sec', async () => {
      erro.textContent = '';
      try { await dados.gasto_aprovar(ctx.acesso, g.id); j.fechar(); avisar('Gasto aprovado.'); depois(); } catch (ex) { erro.textContent = ex.message; }
    });
    botao('Corrigir', 'bt sec', (e) => janelaCorrigir({ ctx, gasto: g, origem: e.currentTarget, depois: () => { j.fechar(); depois(); } }));
  }
}

function janelaPagamento({ ctx, gasto: g, origem, depois }) {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const form = html(`<form class="secao" novalidate><p class="apoio">Falta pagar ${esc(fReais(g.a_pagar))}.</p>
    <div class="campo"><label for="pg-data">Data do pagamento</label><input id="pg-data" type="date" value="${hoje}" max="${hoje}"></div>
    <div class="campo"><label for="pg-forma">Forma de pagamento</label><select id="pg-forma">${FORMAS_PAGAMENTO.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></div></form>`);
  const valor = CampoDinheiro({ rotulo: 'Valor pago' });
  valor.preencher(g.a_pagar);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Registrar pagamento</button>');
  form.append(valor.el, erro, ok);
  abrirJanela({ titulo: 'Registrar pagamento', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const data = form.querySelector('#pg-data').value;
    if (!data) { erro.textContent = 'Escolha a data do pagamento.'; return; }
    const v = valor.ler();
    if (v.erro) return valor.focar();
    if (v.valor > g.a_pagar + 0.001) { erro.textContent = `O pagamento passa do que falta pagar (${fReais(g.a_pagar)}).`; return valor.focar(); }
    ok.disabled = true;
    try { await dados.pagamento_incluir(ctx.acesso, g.id, { data, valor: v.valor, forma: form.querySelector('#pg-forma').value }); avisar(`Pagamento de ${fReais(v.valor)} registrado.`); depois(); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
}

function janelaCorrigir({ ctx, gasto: g, origem, depois }) {
  const form = html(`<form class="secao" novalidate><p class="apoio">Corrija antes da aprovação. O histórico guarda a mudança.</p>
    <div class="campo"><label for="cg-tipo">Tipo de gasto</label><select id="cg-tipo">${opcoesTipo(g.tipo_gasto)}</select></div></form>`);
  const valor = CampoDinheiro({ rotulo: 'Valor combinado' });
  valor.preencher(g.valor_combinado);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Gravar a correção</button>');
  form.append(valor.el, erro, ok);
  abrirJanela({ titulo: 'Corrigir gasto', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = valor.ler();
    if (v.erro) return valor.focar();
    ok.disabled = true;
    try { await dados.gasto_mudar(ctx.acesso, g.id, { tipo_gasto: form.querySelector('#cg-tipo').value, valor_combinado: v.valor }); avisar('Gasto corrigido.'); depois(); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
}
