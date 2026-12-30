/* web/js/total/gastos.js
   Gastos da candidatura (gasto_listar), só para perfil com financeiro. No alto, combinado, pago e a pagar dos gastos à
   vista: com filtro ou busca, os totais seguem a lista; sem filtro, somam todos. Cada total abre a lista que o soma. 2 visões: cada gasto e por pessoa. Cada gasto abre na janela:
   registrar pagamento, aprovar (quem registrou não aprova), corrigir antes da aprovação e marcar o lançamento na
   prestação de contas, também depois da aprovação. Reais no padrão brasileiro. */
import dados from '../dados.js';
import { fReais, centavos, hoje, fData, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { Numero } from '../componentes/numero.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { abrirJanela } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { avisar } from '../componentes/aviso.js';
import { CampoDinheiro } from './dinheiro.js';
import { ligarCombo, buscarPessoa } from '../campos/combo.js';
import { baixadorLocal } from '../telas/baixar-lista.js';
import { recarregador } from '../telas/recarregar.js';
import { AJUDAS_GASTOS, FORMAS_PAGAMENTO, PLANILHA_GASTOS, ROTULO_SPCE, TIPOS_GASTO } from './partes.js';

const SITUACAO = [['aprovado', 'Aprovado'], ['a_aprovar', 'A aprovar']];

// linha do gasto pronta para a lista: o que falta pagar e a situação
const linhaGasto = (g) => ({ ...g, nome: g.pessoa || (g.pessoa_id ? 'Pessoa' : 'Sem pessoa'), a_pagar: g.saldo, situacao: g.aprovado_em ? 'aprovado' : 'a_aprovar', tipo: g.tipo_gasto });

// gasto sem pessoa: "Sem pessoa" é texto simples e o gasto abre pelo tipo
const COLUNAS = [{ campo: 'nome', nome: 'Pessoa', principal: true, abrir: (l) => !!l.pessoa_id }, { campo: 'tipo_nome', nome: 'Tipo', abrir: (l) => !l.pessoa_id, formato: (l) => esc(l.tipo_nome || nomeDe(TIPOS_GASTO, l.tipo_gasto)) },
  { campo: 'valor_combinado', nome: 'Combinado', num: true, formato: (l) => esc(fReais(l.valor_combinado)) },
  { campo: 'pago', nome: 'Pago', num: true, formato: (l) => esc(fReais(l.pago)) },
  { campo: 'a_pagar', nome: 'A pagar', num: true, formato: (l) => esc(fReais(l.a_pagar)) },
  { campo: 'situacao', nome: 'Situação', formato: (l) => esc(nomeDe(SITUACAO, l.situacao)) }];
const tiposEm = (linhas) => TIPOS_GASTO.filter(([k]) => linhas.some((l) => l.tipo === k));

// a única soma da tela: os 3 totais, a linha de cada pessoa e os gastos sem pessoa
const SOMADOS = ['valor_combinado', 'pago', 'a_pagar'];
const somar = (linhas) => Object.fromEntries(SOMADOS.map((k) => [k, centavos(linhas.reduce((s, g) => s + g[k], 0))]));

// a lista de uma janela: os gastos que somam um total ou os de uma pessoa
function listaGastos(linhas, { valor = null, aoAbrir }) {
  return Lista({
    fonte: fonteLocal(valor ? linhas.map((l) => ({ ...l, valor: l[valor] })) : linhas), medida: ['gasto', 'gastos'], rotuloBusca: 'Buscar pela pessoa',
    somaTexto: valor ? (n) => `${fReais(centavos(n))} no total` : null, colunas: COLUNAS,
    filtros: [{ campo: 'tipo', nome: 'Tipo', todos: 'Todos', opcoes: tiposEm(linhas) }, { campo: 'situacao', nome: 'Situação', todos: 'Todas', opcoes: SITUACAO }],
    aoAbrir,
  });
}

const PLANILHA_PESSOA = [{ campo: 'nome', nome: 'Quem recebe' }, { campo: 'gastos', nome: 'Gastos', tipo: 'numero' }, { campo: 'valor_combinado', nome: 'Combinado (R$)', tipo: 'reais' }, { campo: 'pago', nome: 'Pago (R$)', tipo: 'reais' }, { campo: 'a_pagar', nome: 'A pagar (R$)', tipo: 'reais' }];

// o aviso vem depois de fechar a janela: dentro dela, sairia junto
export async function telaGastos(alvo, ctx, params) {
  const r = await dados.gasto_listar(ctx.acesso);
  const gastos = r.gastos.map(linhaGasto);
  const recarregar = recarregador(telaGastos, alvo, ctx);
  const abrir = (l, b) => janelaGasto({ ctx, gasto: l, mudaSpce: !!r.muda_spce, origem: b, depois: recarregar });
  const abrirLista = (titulo, linhas, origem, valor = null) => abrirJanela({ titulo, conteudo: listaGastos(linhas, { valor, aoAbrir: abrir }), origem });
  const TOTAIS = [['Combinado', 'valor_combinado', 'Tudo o que a campanha combinou pagar.'], ['Pago', 'pago', 'Soma dos pagamentos registrados.'], ['A pagar', 'a_pagar', 'Combinado menos pago.']];
  // por pessoa: o que cada pessoa tem a receber. Gasto sem pessoa não entra na contagem de pessoas
  const semPessoa = gastos.filter((g) => !g.pessoa_id);
  const daPessoa = new Map();
  for (const g of gastos) if (g.pessoa_id) daPessoa.set(g.pessoa_id, [...(daPessoa.get(g.pessoa_id) || []), g]);
  const porPessoa = [...daPessoa].map(([id, dela]) => ({ id, nome: dela[0].nome, gastos: dela.length, ...somar(dela) })).sort((a, b) => b.a_pagar - a.a_pagar);

  function desenhar(q) {
    const pessoa = q.get('por') === 'pessoa';
    const antes = html('<div class="secao antes"></div>');
    const grade = html('<div class="numeros totais"></div>');
    if (gastos.length) antes.append(grade);
    // a cada resposta da lista, os 3 totais dos gastos à vista. Por pessoa, com busca, os gastos das pessoas à vista
    const aoContar = ({ achadas }, filtros) => {
      const filtrado = Object.keys(filtros).length > 0;
      const aVista = !filtrado ? gastos : pessoa ? achadas.flatMap((p) => daPessoa.get(p.id)) : achadas;
      const soma = somar(aVista);
      grade.replaceChildren(...TOTAIS.map(([rotulo, k, descricao]) => Numero({ rotulo, valor: soma[k], medida: 'reais', formatar: fReais, descricao: filtrado ? 'Só os gastos à vista, com os filtros ligados.' : descricao,
        aoClicar: (b) => abrirLista(`${rotulo}: gastos que somam o total`, aVista.filter((g) => g[k] > 0), b, k) })));
    };
    if (pessoa && semPessoa.length) {
      const nota = html(`<p class="apoio" data-sem-pessoa>${esc(plural(semPessoa.length, 'gasto', 'gastos'))} sem pessoa, ${esc(fReais(somar(semPessoa).valor_combinado))} combinados, fora desta lista. </p>`);
      nota.append(botaoAcao('Ver os gastos sem pessoa', '', (b) => abrirLista('Gastos sem pessoa', semPessoa, b), 'bt link'));
      antes.append(nota);
    }
    const comum = { ctx, params: q, aoContar, nome: 'Gastos', busca: 'Buscar pela pessoa', exemploBusca: 'Buscar pessoa', antes,
      visoes: gastos.length ? { nome: 'Como ver os gastos', atual: pessoa ? 'pessoa' : 'gasto', opcoes: [['gasto', 'Cada gasto'], ['pessoa', 'Por pessoa']], sozinha: 'pessoa',
        aoEscolher: (v, filtros = {}) => { const n = new URLSearchParams(v === 'pessoa' ? { por: 'pessoa' } : Object.entries(filtros).filter(([, x]) => x)); ctx.mudarEndereco?.(n); desenhar(n); (alvo.querySelector('[data-filtros]:not([hidden])') || alvo.querySelector(`[data-ver="${v}"]`))?.focus(); } } : null,
      botoes: [botaoAcao('Incluir gasto', 'incluir-gasto', (b) => janelaIncluir({ ctx, origem: b, depois: recarregar }))] }; // quem abre Gastos lança: o banco pede só a permissão de gastos
    alvo.replaceChildren(pessoa ? Painel({ ...comum, ajuda: AJUDAS_GASTOS.gastosPessoa, medida: ['pessoa', 'pessoas'], fixos: { por: 'pessoa' }, linhas: porPessoa,
      // a soma por pessoa só existe nesta tela: o banco não tem esta planilha
      baixar: baixadorLocal({ nome: 'gastos-por-pessoa', titulo: 'Gastos por pessoa', colunas: PLANILHA_PESSOA }),
      colunas: [{ campo: 'nome', nome: 'Pessoa', principal: true }, { campo: 'gastos', nome: 'Gastos', num: true },
        { campo: 'valor_combinado', nome: 'Combinado', num: true, formato: (l) => esc(fReais(l.valor_combinado)) },
        { campo: 'pago', nome: 'Pago', num: true, formato: (l) => esc(fReais(l.pago)) }, { campo: 'a_pagar', nome: 'A pagar', num: true, formato: (l) => esc(fReais(l.a_pagar)) }],
      aoAbrir: (l, b) => abrirLista(`Gastos de ${l.nome}`, gastos.filter((g) => g.pessoa_id === l.id), b),
      vazio: { titulo: 'Nenhum gasto com pessoa', texto: 'Os gastos registrados não dizem quem recebe.' } })
      : Painel({ ...comum, ajuda: AJUDAS_GASTOS.gastos, medida: ['gasto', 'gastos'], linhas: gastos,
        toques: SITUACAO.map(([valor, n]) => ({ campo: 'situacao', valor, nome: n === 'Aprovado' ? 'Aprovados' : n })), escolhas: [{ campo: 'tipo', nome: 'Tipo', opcoes: tiposEm(gastos) }],
        baixar: baixadorLocal({ nome: 'gastos', titulo: 'Gastos', colunas: PLANILHA_GASTOS.colunas, ler: () => dados.planilha(ctx.acesso, 'gastos') }),
        colunas: COLUNAS, aoAbrir: abrir, vazio: { titulo: 'Nenhum gasto ainda', texto: 'Inclua o primeiro gasto: quem recebe, o tipo e o valor combinado.' } }));
  }
  desenhar(params);
}

/* ---------- campos ---------- */
const opcoesTipo = (atual = '') => TIPOS_GASTO.map(([k, n]) => `<option value="${k}" ${k === atual ? 'selected' : ''}>${esc(n)}</option>`).join('');

function janelaIncluir({ ctx, origem, depois }) {
  const form = html(`<form class="secao form-lancar" novalidate>
    <div class="campo"><label for="gs-tipo">Tipo de gasto</label><select id="gs-tipo"><option value="">Escolha o tipo</option>${opcoesTipo()}</select></div></form>`);
  const pessoa = html('<div class="campo"><label for="gs-pessoa">Quem recebe <span class="opc">(opcional)</span></label><p class="dica" id="gs-pessoa-d">Digite o nome e toque na pessoa da rede.</p><input id="gs-pessoa" aria-describedby="gs-pessoa-d"><p class="retorno" aria-live="polite"></p></div>');
  let escolhida = null;
  // sem ver nomes, o perfil não busca pessoa: o gasto entra sem dizer quem recebe
  if (ctx.pode.verDados) {
    form.append(pessoa);
    ligarCombo({
      input: pessoa.querySelector('input'),
      buscar: buscarPessoa(ctx),
      aoEscolher: (it) => { escolhida = it; pessoa.querySelector('.retorno').textContent = it ? `Recebe: ${it.texto}.` : ''; },
    });
  }
  const valor = CampoDinheiro({ rotulo: 'Valor combinado', zero: true, dica: 'Apoio político sem valor fica com 0,00.' });
  form.append(valor.el, html(`<label class="caixa"><input type="checkbox" id="gs-spce"><span>${esc(ROTULO_SPCE)}</span></label>`));
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Incluir gasto</button>');
  form.append(PeJanela(erro, ok));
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

// mudaSpce: o banco com 62 migrações ou mais aceita mudar a marca da prestação de contas
function janelaGasto({ ctx, gasto: g, mudaSpce, origem, depois }) {
  const pagamentos = g.pagamentos || [];
  const corpo = html(`<div class="secao">
    <dl class="ficha-dados"><div><dt>Tipo</dt><dd>${esc(g.tipo_nome || nomeDe(TIPOS_GASTO, g.tipo_gasto))}</dd></div><div><dt>Combinado</dt><dd>${esc(fReais(g.valor_combinado))}</dd></div>
      <div><dt>Pago</dt><dd>${esc(fReais(g.pago))}</dd></div><div><dt>A pagar</dt><dd>${esc(fReais(g.a_pagar))}</dd></div>
      <div><dt>Registrado por</dt><dd>${esc(g.registrado_por || '-')}</dd></div><div><dt>Aprovação</dt><dd>${g.aprovado_em ? `${esc(g.aprovado_por || '')}, em ${esc(fData(g.aprovado_em))}` : 'A aprovar'}</dd></div>
      <div><dt>${esc(ROTULO_SPCE)}</dt><dd data-spce>${g.lancado_spce ? 'Sim' : 'Não'}</dd></div></dl>
    <h3>Pagamentos</h3>${pagamentos.length ? `<div class="parcelas"><table class="tabela compacta"><thead><tr><th scope="col">Data</th><th scope="col">Forma</th><th scope="col" class="num">Valor</th></tr></thead><tbody>${pagamentos.map((p) => `<tr><td class="data" data-rotulo="Data">${esc(fData(p.data))}</td><td data-rotulo="Forma">${esc(nomeDe(FORMAS_PAGAMENTO, p.forma))}</td><td class="num" data-rotulo="Valor">${esc(fReais(p.valor))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="apoio">Nenhum pagamento registrado.</p>'}
    <div class="pe-janela"><p class="retorno erro" role="alert"></p><div class="acoes"></div></div></div>`);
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
  if (mudaSpce) {
    botao(g.lancado_spce ? 'Desmarcar o lançamento' : 'Marcar como lançado', 'bt sec', async (e) => {
      const b = e.currentTarget, lancado_spce = !g.lancado_spce;
      erro.textContent = '';
      b.disabled = true;
      try { await dados.gasto_mudar(ctx.acesso, g.id, { lancado_spce }); j.fechar(); avisar(lancado_spce ? 'Gasto marcado como lançado na prestação de contas.' : 'Gasto desmarcado na prestação de contas.'); depois(); } catch (ex) { b.disabled = false; erro.textContent = ex.message; }
    });
  }
}

function janelaPagamento({ ctx, gasto: g, origem, depois }) {
  const form = html(`<form class="secao" novalidate><p class="apoio">Falta pagar ${esc(fReais(g.a_pagar))}.</p>
    <div class="campo"><label for="pg-data">Data do pagamento</label><input id="pg-data" type="date" value="${hoje()}" max="${hoje()}"></div>
    <div class="campo"><label for="pg-forma">Forma de pagamento</label><select id="pg-forma">${FORMAS_PAGAMENTO.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></div></form>`);
  const valor = CampoDinheiro({ rotulo: 'Valor pago' });
  valor.preencher(g.a_pagar);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Registrar pagamento</button>');
  form.append(valor.el, PeJanela(erro, ok));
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
    try { await dados.pagamento_incluir(ctx.acesso, g.id, { data, valor: v.valor, forma: form.querySelector('#pg-forma').value }); depois(); avisar(`Pagamento de ${fReais(v.valor)} registrado.`); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
}

function janelaCorrigir({ ctx, gasto: g, origem, depois }) {
  const form = html(`<form class="secao" novalidate><p class="apoio">Corrija antes da aprovação. O histórico guarda a mudança.</p>
    <div class="campo"><label for="cg-tipo">Tipo de gasto</label><select id="cg-tipo">${opcoesTipo(g.tipo_gasto)}</select></div></form>`);
  const valor = CampoDinheiro({ rotulo: 'Valor combinado' });
  valor.preencher(g.valor_combinado);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html('<button type="submit" class="bt cheio">Gravar a correção</button>');
  form.append(valor.el, PeJanela(erro, ok));
  abrirJanela({ titulo: 'Corrigir gasto', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = valor.ler();
    if (v.erro) return valor.focar();
    ok.disabled = true;
    try { await dados.gasto_mudar(ctx.acesso, g.id, { tipo_gasto: form.querySelector('#cg-tipo').value, valor_combinado: v.valor }); depois(); avisar('Gasto corrigido.'); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
}
