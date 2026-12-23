/* web/js/telas/simular.js
   Simular votos (migração 1703): cenario_listar, cenario_gravar, cenario_tirar, cenario_calcular e aliado_*.
   O banco guarda as entradas e faz a conta. Quatro tipos de cenário: quociente eleitoral, alianças, dobradinha
   e meta de votos. Os votos das listas, do parceiro e da referência são digitados: o banco não tem esses números.
   Cada número grande diz a medida e a base. O que não foi informado aparece como "-".
   Comparar: 2 cenários lado a lado na tela larga e um embaixo do outro na estreita. */
import dados from '../dados.js';
import { esc, html, fNum } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { ligarCombo } from '../campos/combo.js';
import { mascaraInteiro, lerInteiro, digitos } from '../regras.js';
import { AJUDAS } from './ajudas.js';

export const TIPOS = [['quociente', 'Quociente eleitoral'], ['aliancas', 'Alianças'], ['dobradinha', 'Dobradinha'], ['meta', 'Meta de votos']];
export const FORCAS = [['forte', 'Forte'], ['media', 'Média'], ['fraca', 'Fraca']];
export const RELACOES = [['mesmo_partido', 'Mesmo partido'], ['federacao', 'Federação'], ['outro_partido', 'Outro partido'], ['sem_partido', 'Sem partido']];
const nomeDe = (lista, k) => (lista.find(([x]) => x === k) || [])[1] || k;
const vazio = (v) => v === null || v === undefined || Number.isNaN(v);
const n = (v) => (vazio(v) ? '-' : fNum.format(v));
const f1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const f2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v) => (vazio(v) ? '-' : `${f1.format(v)}%`);
// número com vírgula decimal: "0,5" vira 0.5 e "1.000" vira 1000
export const lerDecimal = (s) => { const t = String(s ?? '').trim(); if (!t) return null; const v = Number(t.replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? v : NaN; };

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// os números grandes de cada tipo: rótulo, valor já escrito, medida e a base
export function linhasResultado(r) {
  if (r.tipo === 'quociente') {
    const nossa = r.listas?.[r.nossa]?.nome || 'a sua lista';
    return [
      ['Votos válidos', n(r.validos), 'votos', `Soma dos votos das ${n(r.listas?.length || 0)} listas do cenário`],
      ['Quociente eleitoral', n(r.quociente), 'votos por cadeira', `Votos válidos divididos por ${n(r.vagas)} vagas`],
      ['Cadeiras da sua lista', n(r.nossa_cadeiras), 'cadeiras', `${nossa}, de ${n(r.vagas)} vagas`],
      ['Falta para a próxima cadeira', n(r.falta_proxima), 'votos', vazio(r.falta_proxima) ? `${nossa} não chega a ${n(r.proxima_cadeira)} cadeiras com até 2 quocientes a mais` : `A mais para ${nossa} chegar a ${n(r.proxima_cadeira)} cadeiras`],
      ['Corte das sobras', n(r.corte_sobras), 'votos', 'Lista abaixo de 80% do quociente não disputa as sobras'],
    ];
  }
  if (r.tipo === 'aliancas') {
    const qtos = r.aliados?.length || 0;
    return [
      ['Votos esperados da aliança', n(r.total_esperado), 'votos', `De ${n(qtos)} aliados, pela taxa da força de cada um`],
      ['Base somada dos aliados', n(r.base_somada), 'votos', 'Votos dos aliados na última eleição'],
      ['Aliados fortes', n(r.aliados_fortes), 'aliados', `De ${n(qtos)} aliados`],
    ];
  }
  if (r.tipo === 'dobradinha') {
    const quem = r.parceiro || 'a candidatura parceira';
    return [
      ['Ganho estimado', n(r.ganho), 'votos', `Votos que vêm de ${quem}, com ${f1.format(r.transferencia)}% de transferência`],
      ['Base comum', pct(r.base_comum), 'dos votos', 'Parte dos votos das 2 candidaturas que está nos mesmos municípios'],
      ['Correlação', vazio(r.correlacao) ? '-' : f2.format(r.correlacao), 'de -1 a 1', vazio(r.correlacao) ? 'Informe os eleitores de todos os municípios para ver a correlação' : 'Votos por eleitor das 2 candidaturas, município a município'],
    ];
  }
  if (r.tipo === 'meta') {
    return [
      ['Contatos necessários', n(r.contatos_necessarios), 'contatos', `${n(r.votos)} votos de meta divididos por ${f1.format(r.votos_por_contato)} votos por contato`],
      ['Contatos hoje', n(r.contatos_hoje), 'pessoas', 'Pessoas na rede, sem a candidatura'],
      ['Lideranças necessárias', n(r.liderancas_necessarias), 'lideranças', `Contatos divididos por ${fNum.format(r.contatos_por_lideranca)} contatos por liderança`],
      ['Lideranças hoje', n(r.liderancas_hoje), 'lideranças', 'Lideranças na rede hoje'],
    ];
  }
  return [];
}

// a tabela de apoio de cada tipo, dentro de "Ver o detalhe"
function tabela(titulo, colunas, linhas) {
  if (!linhas.length) return null;
  return html(`<details class="dias-link"><summary>${esc(titulo)}</summary><table class="tabela compacta"><thead><tr>${colunas.map(([nome, num]) => `<th scope="col"${num ? ' class="num"' : ''}>${esc(nome)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map((l) => `<tr>${l.map((v, i) => `<td${colunas[i][1] ? ' class="num"' : ''} data-rotulo="${esc(colunas[i][0])}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`);
}

function detalhes(r) {
  if (r.tipo === 'quociente') {
    return [tabela('Cadeiras por lista', [['Lista'], ['Votos', 1], ['Parte dos votos válidos', 1], ['Cadeiras', 1]],
      (r.listas || []).map((l) => [esc(l.nome), n(l.votos), pct(l.parte), `${n(l.cadeiras)}${l.pelas_sobras ? ` (${n(l.pelas_sobras)} pelas sobras)` : ''}`]))];
  }
  if (r.tipo === 'aliancas') {
    return [tabela('Votos esperados por aliado', [['Aliado'], ['Base', 1], ['Força'], ['Votos esperados', 1]],
      (r.aliados || []).map((a) => [esc(a.nome), n(a.base), esc(nomeDe(FORCAS, a.forca)), n(a.esperado)])),
    tabela('Votos esperados por região', [['Região'], ['Votos esperados', 1]], (r.por_regiao || []).map((g) => [esc(g.nome), n(g.valor)]))];
  }
  if (r.tipo === 'dobradinha') {
    return [tabela('Municípios com mais ganho', [['Cidade'], ['Nossos votos', 1], ['Votos do parceiro', 1], ['Ganho', 1]],
      (r.municipios_top || []).map((m) => [esc(`${m.nome} (${m.uf})`), n(m.nossos), n(m.parceiro), n(m.ganho)])),
    tabela('Ganho por região', [['Região'], ['Ganho', 1]], (r.por_regiao || []).map((g) => [esc(g.nome), n(g.valor)]))];
  }
  if (r.tipo === 'meta') {
    const t = tabela('Meta por região', [['Região'], ['Meta de votos', 1], ['Contatos para a meta', 1], ['Contatos hoje', 1], ['Falta', 1]],
      // contatos hoje fica sem link: o banco conta sem a candidatura, e o filtro da região abre a lista com ela
      (r.por_regiao || []).map((g) => [esc(g.nome), n(g.meta), n(g.contatos_meta), n(g.contatos_hoje), n(g.falta)]));
    const aviso = r.referencia_informada ? null : html('<p class="apoio">Sem a votação de referência, a meta não se divide por região.</p>');
    return [aviso, t];
  }
  return [];
}

function cartaoResultado(c, r) {
  const el = html(`<article class="cartao resultado" data-cenario="${esc(c.id)}" data-tipo="${esc(r.tipo)}"><span class="rotulo">${esc(nomeDe(TIPOS, r.tipo))}</span><h3>${esc(c.nome)}</h3><dl class="grandes"></dl></article>`);
  for (const [rotulo, valor, medida, base] of linhasResultado(r)) {
    el.querySelector('dl').append(html(`<div><dt>${esc(rotulo)}</dt><dd><span class="valor">${esc(valor)}</span>${valor === '-' ? '' : ` <span class="medida">${esc(medida)}</span>`}<span class="base">${esc(base)}.</span></dd></div>`));
  }
  el.append(...detalhes(r).filter(Boolean));
  return el;
}

export async function telaSimular(alvo, ctx) {
  const [cenarios, aliados] = await Promise.all([dados.cenario_listar(ctx.acesso), dados.aliado_listar(ctx.acesso)]);
  const recarregar = () => telaSimular(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Simular votos</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  const novo = html('<button type="button" class="bt bt-topo" data-acao="novo-cenario">Novo cenário</button>');
  novo.addEventListener('click', () => janelaCenario({ ctx, origem: novo, depois: recarregar }));
  const topo = html('<div class="secao-topo"><h1>Simular votos</h1></div>');
  topo.append(novo);
  const partes = [topo, html('<p class="t-abertura">Contas de votos por cenário. Os votos das listas e da referência são digitados por você.</p>')];

  if (!cenarios.length) partes.push(Estado.vazio({ titulo: 'Nenhum cenário ainda', texto: 'Crie um cenário de quociente, alianças, dobradinha ou meta para ver a conta.' }));
  else {
    // comparar 2 cenários: os 2 primeiros já chegam escolhidos
    const escolha = html('<div class="filtros comparar"><div class="campo"><label for="cn-a">Cenário 1</label><select id="cn-a"></select></div><div class="campo"><label for="cn-b">Cenário 2</label><select id="cn-b"><option value="">Nenhum</option></select></div></div>');
    const opcoes = cenarios.map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('');
    escolha.querySelector('#cn-a').innerHTML = opcoes;
    escolha.querySelector('#cn-b').insertAdjacentHTML('beforeend', opcoes);
    if (cenarios[1]) escolha.querySelector('#cn-b').value = cenarios[1].id;
    const lado = html('<div class="lado-a-lado" aria-live="polite"></div>');
    const desenhar = async () => {
      const ids = [escolha.querySelector('#cn-a').value, escolha.querySelector('#cn-b').value].filter(Boolean);
      lado.replaceChildren(Estado.carregando('cartoes'));
      try {
        const cs = ids.map((id) => cenarios.find((c) => c.id === id));
        const rs = await Promise.all(cs.map((c) => dados.cenario_calcular(ctx.acesso, { cenario: c.id })));
        lado.replaceChildren(...cs.map((c, i) => {
          const card = cartaoResultado(c, rs[i]);
          const acoes = html('<div class="acoes"><button type="button" class="bt sec" data-mudar>Mudar cenário</button><button type="button" class="bt sec" data-tirar>Tirar cenário</button></div>');
          acoes.querySelector('[data-mudar]').addEventListener('click', (e) => janelaCenario({ ctx, cenario: c, origem: e.currentTarget, depois: recarregar }));
          acoes.querySelector('[data-tirar]').addEventListener('click', () => {
            card.classList.add('saindo');
            avisar(`Cenário ${c.nome} tirado.`, { aoConfirmar: () => dados.cenario_tirar(ctx.acesso, c.id).then(recarregar).catch((ex) => { card.classList.remove('saindo'); avisar(`Não foi possível gravar. ${ex.message}`); }),
              aoDesfazer: () => card.classList.remove('saindo') });
          });
          card.append(acoes);
          return card;
        }));
      } catch (ex) { lado.replaceChildren(Estado.erro({ texto: ex.message, tentar: desenhar })); }
    };
    escolha.addEventListener('change', desenhar);
    partes.push(secao('Cenários', AJUDAS.cenarios, escolha, lado));
    desenhar();
  }

  const incluir = html('<button type="button" class="bt sec bt-topo" data-acao="incluir-aliado">Incluir aliado</button>');
  incluir.addEventListener('click', () => janelaAliado({ ctx, origem: incluir, depois: recarregar }));
  const ul = html('<ul class="linhas-simples cartao aliados"></ul>');
  for (const a of aliados) {
    const onde = [a.cargo, a.municipio ? `${a.municipio} (${a.uf})` : null].filter(Boolean).join(', ');
    const li = html(`<li><span class="quem-l"><b>${esc(a.nome)}</b><span>${onde ? `${esc(onde)}. ` : ''}Base de ${n(a.base)} votos. Força ${esc(nomeDe(FORCAS, a.forca).toLowerCase())}. ${esc(nomeDe(RELACOES, a.relacao))}.</span></span><span class="acoes"><button type="button" class="bt sec" data-mudar>Mudar</button><button type="button" class="bt sec" data-tirar>Tirar</button></span></li>`);
    li.querySelector('[data-mudar]').addEventListener('click', (e) => janelaAliado({ ctx, aliado: a, origem: e.currentTarget, depois: recarregar }));
    li.querySelector('[data-tirar]').addEventListener('click', () => {
      li.classList.add('saindo');
      avisar(`Aliado ${a.nome} tirado.`, { aoConfirmar: () => dados.aliado_tirar(ctx.acesso, a.id).then(recarregar).catch((ex) => { li.classList.remove('saindo'); avisar(`Não foi possível gravar. ${ex.message}`); }),
        aoDesfazer: () => li.classList.remove('saindo') });
    });
    ul.append(li);
  }
  partes.push(secao('Aliados', AJUDAS.aliados, incluir, aliados.length ? ul : html('<p class="apoio">Nenhum aliado ainda. Inclua quem traz votos para a candidatura.</p>')));
  alvo.replaceChildren(...partes);
}

/* ---------- campos ---------- */
function campoNumero(id, rotulo, valor, { dica = '', decimal = false, opcional = false } = {}) {
  const v = vazio(valor) ? '' : decimal ? f2.format(valor).replace(/,00$/, '') : fNum.format(valor);
  const el = html(`<div class="campo"><label for="${id}">${esc(rotulo)}${opcional ? ' <span class="opc">(opcional)</span>' : ''}</label>${dica ? `<p class="dica" id="${id}-d">${esc(dica)}</p>` : ''}<input id="${id}" inputmode="${decimal ? 'decimal' : 'numeric'}" autocomplete="off" ${dica ? `aria-describedby="${id}-d"` : ''} value="${esc(v)}"></div>`);
  const input = el.querySelector('input');
  if (!decimal) input.addEventListener('input', () => { input.value = mascaraInteiro(input.value); });
  return { el, input, ler: () => (decimal ? lerDecimal(input.value) : lerInteiro(input.value)) };
}

// linhas coladas: código IBGE e os números, separados por ponto e vírgula ou tabulação
export function lerLinhas(texto, campos) {
  return String(texto || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((l, i) => {
    const partes = l.split(/[;\t]/).map((x) => x.trim());
    const cod = digitos(partes[0]);
    if (cod.length !== 7) throw new Error(`Linha ${i + 1}: comece pelo código IBGE da cidade, com 7 números.`);
    const o = { cod };
    campos.forEach(([k, nome, opcional], j) => {
      const v = lerInteiro(partes[j + 1] ?? '');
      if (v === null) { if (!opcional) throw new Error(`Linha ${i + 1}: informe ${nome} em número inteiro.`); return; }
      o[k] = v;
    });
    return o;
  });
}
const escreverLinhas = (lista = [], campos) => lista.map((m) => [m.cod, ...campos.map(([k]) => m[k] ?? '')].join('; ').replace(/(; )+$/, '')).join('\n');

function campoLinhas(id, rotulo, dica, lista, campos, opcional) {
  const el = html(`<div class="campo"><label for="${id}">${esc(rotulo)}${opcional ? ' <span class="opc">(opcional)</span>' : ''}</label><p class="dica" id="${id}-d">${esc(dica)}</p><textarea id="${id}" rows="5" spellcheck="false" aria-describedby="${id}-d">${esc(escreverLinhas(lista, campos))}</textarea></div>`);
  return { el, ler: () => lerLinhas(el.querySelector('textarea').value, campos) };
}

// os campos de cada tipo; ler() devolve os parâmetros do banco ou lança o erro com o texto da tela
const PARAMETROS = {
  quociente(p) {
    const vagas = campoNumero('cn-vagas', 'Vagas em disputa', p.vagas, { dica: 'Cadeiras da eleição. Deputado Estadual em SP: 94.' });
    const caixa = html('<fieldset class="campo"><legend>Votos de cada lista</legend><div class="linhas-partido"></div><button type="button" class="bt sec" data-mais>Incluir lista</button></fieldset>');
    const minha = html('<div class="campo"><label for="cn-nossa">A sua lista</label><select id="cn-nossa"></select></div>');
    const linhas = caixa.querySelector('.linhas-partido');
    let k = 0, escolhida = null;
    const atualizar = () => {
      const sel = minha.querySelector('select'), atual = sel.value || escolhida;
      sel.innerHTML = `<option value="">Escolha a lista</option>${[...linhas.children].filter((x) => x.querySelector('[data-nome]').value.trim()).map((x) => `<option value="${x.dataset.linha}" ${x.dataset.linha === atual ? 'selected' : ''}>${esc(x.querySelector('[data-nome]').value.trim())}</option>`).join('')}`;
    };
    const linha = (l = {}) => {
      const i = ++k;
      const el = html(`<div class="linha-partido" data-linha="${i}"><div class="campo"><label for="cnp-n${i}">Lista</label><input id="cnp-n${i}" data-nome maxlength="80" autocomplete="off" value="${esc(l.nome || '')}"></div>
        <div class="campo"><label for="cnp-v${i}">Votos</label><input id="cnp-v${i}" data-votos inputmode="numeric" autocomplete="off" value="${vazio(l.votos) ? '' : esc(fNum.format(l.votos))}" placeholder="0"></div>
        <button type="button" class="bt sec" aria-label="Tirar a lista ${esc(l.nome || '')}">Tirar</button></div>`);
      el.querySelector('[data-votos]').addEventListener('input', (e) => { e.target.value = mascaraInteiro(e.target.value); });
      el.querySelector('[data-nome]').addEventListener('input', atualizar);
      el.querySelector('button').addEventListener('click', () => { el.remove(); atualizar(); });
      linhas.append(el);
      return el;
    };
    const iniciais = p.listas?.length ? p.listas : [{}, {}];
    iniciais.forEach((l, i) => { const el = linha(l); if (p.listas?.length && i === (p.nossa ?? 0)) escolhida = el.dataset.linha; });
    caixa.querySelector('[data-mais]').addEventListener('click', () => { linha().querySelector('input').focus(); });
    atualizar();
    return {
      els: [vagas.el, caixa, minha],
      ler() {
        if (!vagas.ler()) throw new Error('Digite as vagas em disputa.');
        const vivas = [...linhas.children].filter((x) => x.querySelector('[data-nome]').value.trim());
        if (!vivas.length) throw new Error('Inclua ao menos 1 lista com nome e votos.');
        const nossa = vivas.findIndex((x) => x.dataset.linha === minha.querySelector('select').value);
        if (nossa < 0) throw new Error('Escolha a sua lista.');
        return { vagas: vagas.ler(), nossa, listas: vivas.map((x) => ({ nome: x.querySelector('[data-nome]').value.trim(), votos: lerInteiro(x.querySelector('[data-votos]').value) ?? 0 })) };
      },
    };
  },
  aliancas(p) {
    const t = p.taxas || {};
    const campos = [['forte', 'Taxa do apoio forte', 25], ['media', 'Taxa do apoio médio', 15], ['fraca', 'Taxa do apoio fraco', 5]]
      .map(([k, rotulo, padrao]) => [k, campoNumero(`cn-tx-${k}`, `${rotulo}, em %`, t[k] ?? padrao, { decimal: true })]);
    return {
      els: [html('<p class="apoio">A conta usa os aliados da seção Aliados. A taxa diz quanto da base de cada aliado vira voto.</p>'), ...campos.map(([, c]) => c.el)],
      ler() {
        const taxas = {};
        for (const [k, c] of campos) { const v = c.ler(); if (v === null) continue; if (Number.isNaN(v) || v < 0 || v > 100) throw new Error('Informe as taxas de 0 a 100.'); taxas[k] = v; }
        return { taxas };
      },
    };
  },
  dobradinha(p) {
    const parceiro = html(`<div class="campo"><label for="cn-parceiro">Candidatura parceira <span class="opc">(opcional)</span></label><input id="cn-parceiro" maxlength="80" autocomplete="off" value="${esc(p.parceiro || '')}"></div>`);
    const tx = campoNumero('cn-tx', 'Transferência, em %', p.transferencia ?? 20, { decimal: true, dica: 'Parte dos votos do parceiro que vem para a candidatura onde ele é mais forte.' });
    const CAMPOS = [['nossos', 'os nossos votos'], ['parceiro', 'os votos do parceiro'], ['eleitores', 'os eleitores', true]];
    const mun = campoLinhas('cn-municipios', 'Votos por cidade', '1 linha por cidade: código IBGE; nossos votos; votos do parceiro; eleitores (opcional). Pode colar da planilha.', p.municipios, CAMPOS, false);
    return {
      els: [parceiro, tx.el, mun.el],
      ler() {
        const t = tx.ler();
        if (Number.isNaN(t) || (t !== null && (t < 0 || t > 100))) throw new Error('Informe a transferência de 0 a 100.');
        const municipios = mun.ler();
        if (!municipios.length) throw new Error('Cole ao menos 1 linha de votos por cidade.');
        const o = { municipios };
        if (t !== null) o.transferencia = t;
        const nome = parceiro.querySelector('input').value.trim();
        if (nome) o.parceiro = nome;
        return o;
      },
    };
  },
  meta(p) {
    const votos = campoNumero('cn-votos', 'Meta de votos', p.votos);
    const vpc = campoNumero('cn-vpc', 'Votos por contato', p.votos_por_contato ?? 3, { decimal: true, dica: 'Quantos votos cada contato traz, em média. De 0,5 a 1.000.' });
    const cpl = campoNumero('cn-cpl', 'Contatos por liderança', p.contatos_por_lideranca ?? 40, { decimal: true, dica: 'Quantos contatos cada liderança cuida.' });
    const ref = campoLinhas('cn-referencia', 'Votação de referência por cidade', '1 linha por cidade: código IBGE; votos. Serve para dividir a meta por região.', p.referencia || [], [['votos', 'os votos']], true);
    return {
      els: [votos.el, vpc.el, cpl.el, ref.el],
      ler() {
        if (!votos.ler()) throw new Error('Digite a meta de votos.');
        const o = { votos: votos.ler() };
        const a = vpc.ler(), b = cpl.ler();
        if (Number.isNaN(a) || (a !== null && (a < 0.5 || a > 1000))) throw new Error('Votos por contato vai de 0,5 a 1.000.');
        if (Number.isNaN(b) || (b !== null && (b < 1 || b > 100000))) throw new Error('Contatos por liderança vai de 1 a 100.000.');
        if (a !== null) o.votos_por_contato = a;
        if (b !== null) o.contatos_por_lideranca = b;
        const linhas = ref.ler();
        if (linhas.length) o.referencia = linhas;
        return o;
      },
    };
  },
};

function janelaCenario({ ctx, cenario: c = null, origem, depois }) {
  const form = html(`<form class="secao form-cenario" novalidate>
    <div class="campo"><label for="cn-nome">Nome do cenário</label><input id="cn-nome" maxlength="60" autocomplete="off" value="${esc(c?.nome || '')}" placeholder="Cenário base"></div>
    <div class="campo"><label for="cn-tipo">Tipo de conta</label><select id="cn-tipo">${TIPOS.map(([k, t]) => `<option value="${k}" ${k === (c?.tipo || 'quociente') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div data-parametros></div></form>`);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt cheio">${c ? 'Gravar o cenário' : 'Criar cenário'}</button>`);
  form.append(erro, ok);
  const caixa = form.querySelector('[data-parametros]');
  let atual;
  const montar = () => {
    const tipo = form.querySelector('#cn-tipo').value;
    atual = PARAMETROS[tipo](tipo === c?.tipo ? c.parametros || {} : {});
    caixa.replaceChildren(...atual.els);
  };
  form.querySelector('#cn-tipo').addEventListener('change', montar);
  montar();
  const j = abrirJanela({ titulo: c ? `Mudar o cenário ${c.nome}` : 'Novo cenário', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const nome = form.querySelector('#cn-nome').value.trim();
    if (nome.length < 3) { erro.textContent = 'Dê ao cenário um nome de 3 a 60 caracteres.'; return form.querySelector('#cn-nome').focus(); }
    let parametros;
    try { parametros = atual.ler(); } catch (ex) { erro.textContent = ex.message; return; }
    ok.disabled = true;
    try {
      await dados.cenario_gravar(ctx.acesso, { id: c?.id, tipo: form.querySelector('#cn-tipo').value, nome, parametros });
      j.fechar(); avisar(`Cenário ${nome} gravado.`); depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#cn-nome').focus();
}

function janelaAliado({ ctx, aliado: a = null, origem, depois }) {
  const form = html(`<form class="secao" novalidate>
    <div class="campo"><label for="al-nome">Nome do aliado</label><input id="al-nome" maxlength="80" autocomplete="off" value="${esc(a?.nome || '')}"></div>
    <div class="campo"><label for="al-cargo">Cargo <span class="opc">(opcional)</span></label><input id="al-cargo" maxlength="40" autocomplete="off" value="${esc(a?.cargo || '')}" placeholder="Vereador"></div>
    <div class="campo"><label for="al-cidade">Cidade <span class="opc">(opcional)</span></label><input id="al-cidade" autocomplete="off" value="${esc(a?.municipio || '')}"><p class="retorno" aria-live="polite"></p></div></form>`);
  const base = campoNumero('al-base', 'Votos na última eleição', a?.base, { dica: 'Votos que o aliado teve ou consegue mobilizar.' });
  const forca = html(`<div class="campo"><label for="al-forca">Força do apoio</label><select id="al-forca">${FORCAS.map(([k, t]) => `<option value="${k}" ${k === (a?.forca || 'media') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`);
  const relacao = html(`<div class="campo"><label for="al-relacao">Relação com a candidatura</label><select id="al-relacao">${RELACOES.map(([k, t]) => `<option value="${k}" ${k === (a?.relacao || 'mesmo_partido') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt cheio">${a ? 'Gravar o aliado' : 'Incluir aliado'}</button>`);
  form.append(base.el, forca, relacao, erro, ok);
  let cidade = a?.municipio_cod || null;
  const cid = form.querySelector('#al-cidade');
  ligarCombo({
    input: cid,
    buscar: async (q) => (await dados.municipios_buscar(q)).municipios.map((m) => ({ valor: m.cod, texto: m.nome, extra: m.uf })),
    aoEscolher: (it) => { cidade = it?.valor || null; form.querySelector('.retorno:not(.erro)').textContent = it ? `Escolhida: ${it.texto} (${it.extra}).` : ''; },
  });
  const j = abrirJanela({ titulo: a ? `Mudar o aliado ${a.nome}` : 'Incluir aliado', conteudo: form, estreita: true, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const nome = form.querySelector('#al-nome').value.trim();
    if (nome.length < 3) { erro.textContent = 'Digite o nome do aliado, com 3 caracteres ou mais.'; return form.querySelector('#al-nome').focus(); }
    if (cid.value.trim() && !cidade) { erro.textContent = 'Escolha a cidade na lista.'; return cid.focus(); }
    if (!cid.value.trim()) cidade = null;
    const b = base.ler();
    if (b === null) { erro.textContent = 'Digite os votos do aliado na última eleição.'; return base.input.focus(); }
    ok.disabled = true;
    try {
      await dados.aliado_gravar(ctx.acesso, { id: a?.id, nome, cargo: form.querySelector('#al-cargo').value.trim() || null, municipio: cidade, base: b,
        forca: forca.querySelector('select').value, relacao: relacao.querySelector('select').value });
      j.fechar(); avisar(`Aliado ${nome} gravado.`); depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#al-nome').focus();
}
