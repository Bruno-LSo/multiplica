/* web/js/telas/simular.js
   Cenários (Simular votos, migrações 23 e 86): cenario_listar, cenario_gravar, cenario_tirar e cenario_calcular. Aliados: aliados.js.
   O banco guarda as entradas e faz a conta. Quatro tipos de cenário: quociente eleitoral, alianças, dobradinha
   e meta de votos. Os votos das listas, do parceiro e da referência são digitados: o banco não tem esses números.
   Cada número grande diz a medida e a base. O que não foi informado aparece como "-".
   Comparar: 2 cenários lado a lado na tela larga e um embaixo do outro na estreita. */
import dados from '../dados.js';
import { fNum, fDecimal, fIndice, fPercentual, mascaraInteiro, lerInteiro, lerDecimal } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { icone } from '../componentes/icones.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { Passos } from '../componentes/passos.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { digitos } from '../regras.js';
import { baixadorLocal } from './baixar-lista.js';
import { AJUDAS } from './ajudas.js';
import { recarregador } from './recarregar.js';

export const TIPOS = [['quociente', 'Quociente eleitoral'], ['aliancas', 'Alianças'], ['dobradinha', 'Dobradinha'], ['meta', 'Meta de votos']];
export const FORCAS = [['forte', 'Forte'], ['media', 'Média'], ['fraca', 'Fraca']];
export const RELACOES = [['mesmo_partido', 'Mesmo partido'], ['federacao', 'Federação'], ['outro_partido', 'Outro partido'], ['sem_partido', 'Sem partido']];
// o valor que a conta usa quando a pessoa não informa outro
const PARTIDA = { forte: 25, media: 15, fraca: 5, transferencia: 20, votos_por_contato: 3, contatos_por_lideranca: 40 };
const FONTE_VAZIA = 'não informada';
// as colunas das 2 planilhas do assunto. A de cenários tem 1 linha por número informado
export const COLUNAS_CENARIO = [{ campo: 'cenario', nome: 'Cenário' }, { campo: 'tipo', nome: 'Tipo' }, { campo: 'informado', nome: 'O que foi informado' }, { campo: 'onde', nome: 'Lista, candidatura ou cidade' }, { campo: 'cod', nome: 'Código IBGE da cidade', tipo: 'id' },
  { campo: 'valor', nome: 'Número', tipo: 'numero' }, { campo: 'medida', nome: 'Medida' }, { campo: 'fonte', nome: 'Fonte' }, { campo: 'criado_em', nome: 'Criado em', tipo: 'data' }, { campo: 'mudado_em', nome: 'Mudado em', tipo: 'data' }];
export const COLUNAS_ALIADO = [{ campo: 'nome', nome: 'Aliado' }, { campo: 'cargo', nome: 'Cargo' }, { campo: 'municipio', nome: 'Cidade' }, { campo: 'uf', nome: 'UF' }, { campo: 'base', nome: 'Votos na última eleição', tipo: 'numero' },
  { nome: 'Força do apoio', valor: (a) => nomeDe(FORCAS, a.forca) }, { nome: 'Relação', valor: (a) => nomeDe(RELACOES, a.relacao) }];
const vazio = (v) => v === null || v === undefined || Number.isNaN(v);

// O campo já vem com o valor de partida. Se a pessoa não mexeu, o cenário não o grava: a planilha segue com "(valor de partida)".
const informado = (valor, antes, k) => (valor === null || (vazio(antes) && valor === PARTIDA[k]) ? undefined : valor);
// [o que foi informado, número, medida, de quem, código da cidade]
function numerosInformados({ tipo, parametros: p }) {
  const ou = (v, k, nome, medida, onde) => [vazio(v) ? `${nome} (valor de partida)` : nome, v ?? PARTIDA[k], medida, onde];
  if (tipo === 'quociente') return [['Vagas em disputa', p.vagas, 'vagas'], ...(p.listas || []).flatMap((l, i) => [[i === (p.nossa ?? 0) ? 'Votos da sua lista' : 'Votos da lista', l.votos, 'votos', l.nome], ...(l.candidatos || []).map((v) => ['Votos do candidato', v, 'votos', l.nome])])];
  if (tipo === 'aliancas') return [['forte', 'Taxa do apoio forte'], ['media', 'Taxa do apoio médio'], ['fraca', 'Taxa do apoio fraco']].map(([k, nome]) => ou(p.taxas?.[k], k, nome, '% dos votos do aliado'));
  if (tipo === 'dobradinha') return [ou(p.transferencia, 'transferencia', 'Transferência', '% dos votos do parceiro', p.parceiro),
    ...(p.municipios || []).flatMap((m) => [['Nossos votos', m.nossos, 'votos'], ['Votos do parceiro', m.parceiro, 'votos'], ['Eleitores', m.eleitores, 'eleitores']].filter(([, v]) => !vazio(v)).map((x) => [...x, null, m.cod]))];
  return [['Meta de votos', p.votos, 'votos'], ou(p.votos_por_contato, 'votos_por_contato', 'Votos por contato', 'votos por contato'), ou(p.contatos_por_lideranca, 'contatos_por_lideranca', 'Contatos por liderança', 'contatos por liderança'),
    ...(p.referencia || []).map((m) => ['Votação de referência', m.votos, 'votos', null, m.cod])];
}
// as linhas da planilha de cenários
export async function linhasCenario(cenarios) {
  const cods = cenarios.flatMap((c) => [...(c.parametros?.municipios || []), ...(c.parametros?.referencia || [])].map((m) => String(m.cod)));
  const nomes = cods.length ? await (await import('./geo.js')).nomesDosMunicipios(cods) : new Map();
  return cenarios.flatMap((c) => numerosInformados({ ...c, parametros: c.parametros || {} }).map(([informado, valor, medida, onde, cod]) => ({ cenario: c.nome, tipo: nomeDe(TIPOS, c.tipo), informado, onde: onde || nomes.get(String(cod)), cod, valor, medida,
    fonte: c.parametros?.fonte || FONTE_VAZIA, criado_em: c.criado_em, mudado_em: c.mudado_em })));
}
const n = (v) => (vazio(v) ? '-' : fNum(v));
const pct = (v) => (vazio(v) ? '-' : fPercentual(v));

const com = (v, um, varios) => `${n(v)} ${v === 1 ? um : varios}`;
const med = (v, um, varios) => (v === 1 ? um : varios);

// os números grandes de cada tipo: rótulo, valor já escrito, medida e a base
function linhasResultado(r) {
  if (r.tipo === 'quociente') {
    const nossa = r.listas?.[r.nossa]?.nome || 'a sua lista';
    return [
      ['Votos válidos', n(r.validos), med(r.validos, 'voto', 'votos'), `${r.listas?.length === 1 ? 'Votos da única lista' : `Soma dos votos das ${n(r.listas?.length || 0)} listas`} do cenário`],
      ['Quociente eleitoral', n(r.quociente), med(r.quociente, 'voto por cadeira', 'votos por cadeira'), `Votos válidos divididos por ${com(r.vagas, 'vaga', 'vagas')}`],
      ['Cadeiras da sua lista', n(r.nossa_cadeiras), med(r.nossa_cadeiras, 'cadeira', 'cadeiras'), `${nossa}, de ${com(r.vagas, 'vaga', 'vagas')}`],
      ['Falta para a próxima cadeira', n(r.falta_proxima), med(r.falta_proxima, 'voto', 'votos'), vazio(r.falta_proxima) ? `${nossa} não chega a ${com(r.proxima_cadeira, 'cadeira', 'cadeiras')} com até 2 quocientes a mais` : `A mais para ${nossa} chegar a ${com(r.proxima_cadeira, 'cadeira', 'cadeiras')}`],
      ['Corte das sobras', n(r.corte_sobras), med(r.corte_sobras, 'voto', 'votos'), `${fDecimal(r.regra.lista_sobras)}% do quociente eleitoral. Lista abaixo disso só entra na fase final`],
    ];
  }
  if (r.tipo === 'aliancas') {
    const qtos = r.aliados?.length || 0;
    return [
      ['Votos esperados da aliança', n(r.total_esperado), med(r.total_esperado, 'voto', 'votos'), `De ${com(qtos, 'aliado', 'aliados')}, pela taxa da força de cada um`],
      ['Base somada dos aliados', n(r.base_somada), med(r.base_somada, 'voto', 'votos'), 'Votos dos aliados na última eleição'],
      ['Aliados fortes', n(r.aliados_fortes), med(r.aliados_fortes, 'aliado', 'aliados'), `De ${com(qtos, 'aliado', 'aliados')}`],
    ];
  }
  if (r.tipo === 'dobradinha') {
    const quem = r.parceiro || 'a candidatura parceira';
    return [
      ['Ganho estimado', n(r.ganho), med(r.ganho, 'voto', 'votos'), `Votos que vêm de ${quem}, com ${fDecimal(r.transferencia)}% de transferência`],
      ['Base comum', pct(r.base_comum), 'dos votos', 'Parte dos votos das 2 candidaturas que está nos mesmos municípios'],
      ['Correlação', vazio(r.correlacao) ? '-' : fIndice(r.correlacao), 'de -1 a 1', vazio(r.correlacao) ? 'Informe os eleitores de todos os municípios para ver a correlação' : 'Votos por eleitor das 2 candidaturas, município a município'],
    ];
  }
  if (r.tipo === 'meta') {
    return [
      ['Contatos necessários', n(r.contatos_necessarios), med(r.contatos_necessarios, 'contato', 'contatos'), `${n(r.votos)} votos de meta divididos por ${fDecimal(r.votos_por_contato)} votos por contato`],
      ['Contatos hoje', n(r.contatos_hoje), med(r.contatos_hoje, 'pessoa', 'pessoas'), 'Pessoas na rede, sem a candidatura'],
      ['Lideranças necessárias', n(r.liderancas_necessarias), med(r.liderancas_necessarias, 'liderança', 'lideranças'), `Contatos divididos por ${fDecimal(r.contatos_por_lideranca)} contatos por liderança`],
      ['Lideranças hoje', n(r.liderancas_hoje), med(r.liderancas_hoje, 'liderança', 'lideranças'), 'Lideranças na rede hoje'],
    ];
  }
  return [];
}

// a tabela de apoio de cada tipo: o título abre e fecha, com a mesma seta da árvore de Quem trouxe quem
function tabela(titulo, colunas, linhas) {
  if (!linhas.length) return null;
  const el = html(`<details class="dias-link"><summary aria-expanded="false">${icone('ramo')}${esc(titulo)}</summary><table class="tabela compacta"><thead><tr>${colunas.map(([nome, num]) => `<th scope="col"${num ? ' class="num"' : ''}>${esc(nome)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map((l) => `<tr>${l.map((v, i) => `<td${colunas[i][1] ? ' class="num"' : i ? '' : ' class="principal"'} data-rotulo="${esc(colunas[i][0])}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`);
  el.addEventListener('toggle', () => el.firstElementChild.setAttribute('aria-expanded', String(el.open)));
  return el;
}

export const FASES = [['quociente', 'Quociente partidário'], ['exigencias', 'Sobras, com exigências'], ['final', 'Sobras, fase final']];
// 1 linha por cadeira. As do quociente, que a lista leva em sequência, ficam juntas: "1 a 15"
export function linhasPorCadeira(r, comCandidato) {
  const grupos = [];
  r.por_cadeira.forEach((x, i) => {
    const g = grupos.at(-1);
    if (g && x.fase === 'quociente' && g.fase === x.fase && g.lista === x.lista) { g.ate = i + 1; g.menor = x.votos_candidato; } else grupos.push({ ...x, de: i + 1, ate: i + 1, menor: x.votos_candidato });
  });
  return grupos.map((g) => [g.de === g.ate ? n(g.de) : `${n(g.de)} a ${n(g.ate)}`, esc(r.listas[g.lista].nome), nomeDe(FASES, g.fase), vazio(g.media) ? '-' : n(Math.round(g.media)),
    ...(comCandidato ? [g.de === g.ate || g.menor === g.votos_candidato ? n(g.votos_candidato) : `${n(g.votos_candidato)} a ${n(g.menor)}`] : [])]);
}

function detalhes(r) {
  if (r.tipo === 'quociente') {
    const cadeiras = tabela('Cadeiras por lista', [['Lista'], ['Votos', 1], ['Parte dos votos válidos', 1], ['Cadeiras', 1]],
        r.listas.map((l) => [esc(l.nome), n(l.votos), pct(l.parte), `${n(l.cadeiras)}${l.pelas_sobras ? ` (${n(l.pelas_sobras)} pelas sobras)` : ''}`]));
    if (!r.por_cadeira) return [cadeiras];  // banco com menos de 86 migrações: não diz a fase
    const supostas = r.listas.filter((l) => !l.candidatos_informados).length, tem = supostas < r.listas.length;
    return [html(`<p class="apoio" data-suposto>${supostas ? `${tem ? `Sem votos de candidatos em ${com(supostas, 'lista', 'listas')}` : 'Sem votos de candidatos'}: a conta supõe que ${supostas === 1 ? 'a lista tem' : 'elas têm'} candidatos com o mínimo de votos. ` : ''}Mínimo do candidato: ${com(r.minimo_quociente, 'voto', 'votos')} no quociente e ${n(r.minimo_sobras)} nas sobras com exigências.</p>`),
      cadeiras,
      tabela('Fase de cada cadeira', [['Cadeira'], ['Lista'], ['Fase'], ['Média', 1], ...(tem ? [['Votos do candidato', 1]] : [])], linhasPorCadeira(r, tem))];
  }
  if (r.tipo === 'aliancas') {
    return [tabela('Votos esperados por aliado', [['Aliado'], ['Votos na última eleição', 1], ['Força'], ['Votos esperados', 1]],
      (r.aliados || []).map((a) => [esc(a.nome), n(a.base), esc(nomeDe(FORCAS, a.forca)), n(a.esperado)])),
    tabela('Votos esperados por região', [['Região'], ['Votos esperados', 1]], (r.por_regiao || []).map((g) => [esc(g.nome), n(g.valor)]))];
  }
  if (r.tipo === 'dobradinha') {
    return [tabela(`${r.municipios_top?.length === 10 ? 'Os 10 municípios' : 'Municípios'} com mais ganho`, [['Cidade'], ['Nossos votos', 1], ['Votos do parceiro', 1], ['Ganho em votos', 1]],
      (r.municipios_top || []).map((m) => [esc(`${m.nome} (${m.uf})`), n(m.nossos), n(m.parceiro), n(m.ganho)])),
    tabela('Ganho por região', [['Região'], ['Ganho em votos', 1]], (r.por_regiao || []).map((g) => [esc(g.nome), n(g.valor)]))];
  }
  if (r.tipo === 'meta') {
    const t = tabela('Meta por região', [['Região'], ['Meta de votos', 1], ['Contatos para a meta', 1], ['Contatos hoje', 1], ['Contatos que faltam', 1]],
      // contatos hoje fica sem link: o banco conta sem a candidatura, e o filtro da região abre a lista com ela
      (r.por_regiao || []).map((g) => [esc(g.nome), n(g.meta), n(g.contatos_meta), n(g.contatos_hoje), vazio(g.falta) ? '-' : n(Math.max(0, g.falta))]));
    const aviso = r.referencia_informada ? null : html('<p class="apoio">Sem a votação de referência, a meta não se divide por região.</p>');
    return [aviso, t];
  }
  return [];
}

function cartaoResultado(c, r) {
  const el = html(`<article class="cartao resultado" data-cenario="${esc(c.id)}" data-tipo="${esc(r.tipo)}"><span class="rotulo">${esc(nomeDe(TIPOS, r.tipo))}</span><h3>${esc(c.nome)}</h3><dl class="grandes"></dl></article>`);
  for (const [rotulo, valor, medida, base] of linhasResultado(r)) {
    const linha = html(`<div><dt>${esc(rotulo)}</dt><dd><span class="valor">${esc(valor)}</span>${valor === '-' ? '' : ` <span class="medida">${esc(medida)}</span>`}<span class="base">${esc(base)}.</span></dd></div>`);
    if (rotulo === 'Corte das sobras') linha.querySelector('dt').append(Ajuda('Corte das sobras', AJUDAS.sobras));
    el.querySelector('dl').append(linha);
  }
  if (r.tipo === 'quociente') el.append(html(`<p class="apoio" data-fonte>Fonte das vagas e dos votos: ${esc(c.parametros?.fonte || FONTE_VAZIA)}</p>`));
  el.append(...detalhes(r).filter(Boolean));
  return el;
}

// quantos cenários entram na comparação
const LIMITE = 2;
export async function telaSimular(alvo, ctx, params) {
  const cenarios = await dados.cenario_listar(ctx.acesso);
  const muda = ctx.pode.editar;
  const recarregar = recarregador(telaSimular, alvo, ctx);
  // comparar: os 2 primeiros já chegam escolhidos; marcar outro tira o mais antigo da comparação
  let marcados = cenarios.slice(0, LIMITE).map((c) => c.id);
  const lado = html('<div class="lado-a-lado" aria-live="polite"></div>');
  let vez = 0;
  const comparar = async () => {
    const meu = ++vez;
    painel.querySelectorAll('[data-comparar]').forEach((x) => { x.checked = marcados.includes(x.value); });
    if (!marcados.length) { lado.replaceChildren(Estado.vazio({ selo: 'Comparação', titulo: 'Nenhum cenário na comparação', texto: 'Marque 1 ou 2 cenários na lista para ver a conta.' })); return; }
    lado.replaceChildren(Estado.carregando('cartoes'));
    try {
      const cs = marcados.map((id) => cenarios.find((c) => c.id === id));
      const rs = await Promise.all(cs.map((c) => dados.cenario_calcular(ctx.acesso, { cenario: c.id })));
      if (meu === vez) lado.replaceChildren(...cs.map((c, i) => cartaoResultado(c, rs[i])));
    } catch (ex) { if (meu === vez) lado.replaceChildren(Estado.falha(ex, comparar, 'a comparação')); }
  };
  const painel = Painel({ ctx, params, nome: 'Cenários', ajuda: AJUDAS.cenarios, medida: ['cenário', 'cenários'], busca: 'Buscar pelo nome', classe: 'cenarios',
    linhas: cenarios, escolhas: [{ campo: 'tipo', nome: 'Tipo', opcoes: TIPOS }],
    botoes: muda ? [botaoAcao('Novo cenário', 'novo-cenario', (b) => janelaCenario({ ctx, origem: b, depois: recarregar }))] : [],
    baixar: baixadorLocal({ nome: 'cenarios', titulo: 'Cenários', colunas: COLUNAS_CENARIO, arrumar: linhasCenario, ler: () => dados.planilha(ctx.acesso, 'cenarios') }),
    cartao: (c) => {
      const el = html(`<article class="cartao cenario-item"><label class="caixa"><input type="checkbox" data-comparar value="${esc(c.id)}" ${marcados.includes(c.id) ? 'checked' : ''}><span><b>${esc(c.nome)}</b><span class="apoio">${esc(nomeDe(TIPOS, c.tipo))}</span></span></label><div class="acoes"></div></article>`);
      el.querySelector('input').addEventListener('change', (e) => {
        marcados = e.target.checked ? [...marcados, c.id].slice(-LIMITE) : marcados.filter((id) => id !== c.id);
        comparar();
      });
      if (muda) el.querySelector('.acoes').append(
        botaoAcao('Mudar cenário', '', (b) => janelaCenario({ ctx, cenario: c, origem: b, depois: recarregar }), 'bt sec'),
        botaoAcao('Tirar cenário', '', () => {
          el.classList.add('saindo');
          gravarComAviso(`Cenário ${c.nome} tirado.`, () => dados.cenario_tirar(ctx.acesso, c.id), { depois: recarregar, voltar: () => el.classList.remove('saindo') });
        }, 'bt sec'));
      return el;
    },
    vazio: { titulo: 'Nenhum cenário ainda', texto: muda ? 'Crie um cenário de quociente, alianças, dobradinha ou meta para ver a conta.' : 'Quem tem a permissão Mudar dados cria o primeiro.' } });
  const partes = [painel];
  if (cenarios.length) {
    const s = html('<section class="secao"><div class="secao-topo"><h2>Comparação</h2></div><p class="apoio">Marque 1 ou 2 cenários na lista. Os votos das listas e da referência são digitados por você.</p></section>');
    s.append(lado);
    partes.push(s);
  }
  alvo.replaceChildren(...partes);
  if (cenarios.length) comparar();
}

/* ---------- campos ---------- */
export function campoNumero(id, rotulo, valor, { dica = '', decimal = false, opcional = false, ajuda = null } = {}) {
  const v = vazio(valor) ? '' : decimal ? fDecimal(valor) : fNum(valor);
  const el = html(`<div class="campo"><label for="${id}">${esc(rotulo)}${opcional ? ' <span class="opc">(opcional)</span>' : ''}</label>${dica ? `<p class="dica" id="${id}-d">${esc(dica)}</p>` : ''}<input id="${id}" inputmode="${decimal ? 'decimal' : 'numeric'}" autocomplete="off" ${dica ? `aria-describedby="${id}-d"` : ''} value="${esc(v)}"></div>`);
  const input = el.querySelector('input');
  if (ajuda) { const topo = html('<div class="rotulo-ajuda"></div>'), rot = el.querySelector('label'); rot.before(topo); topo.append(rot, Ajuda(rotulo, ajuda)); }
  if (!decimal) input.addEventListener('input', () => { input.value = mascaraInteiro(input.value); });
  return { el, input, ler: () => (decimal ? lerDecimal(input.value) : lerInteiro(input.value)) };
}

// linhas coladas: código IBGE e os números, separados por ponto e vírgula ou tabulação
function lerLinhas(texto, campos) {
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

// votos dos candidatos de 1 lista, colados de uma planilha ou digitados. Vazio: a lista vai sem eles
function lerCandidatos(linha) {
  const nome = linha.querySelector('[data-nome]').value.trim();
  const candidatos = linha.querySelector('[data-candidatos]').value.split(/[;\s]+/).filter(Boolean).map((x) => {
    if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(x)) throw new Error(`Votos dos candidatos da lista ${nome}: "${x}" não é número inteiro.`);
    return lerInteiro(x);
  });
  if (candidatos.length > 200) throw new Error(`A lista ${nome} aceita até 200 candidatos.`);
  return candidatos.length ? { candidatos } : {};
}

// os campos de cada tipo; ler() devolve os parâmetros do banco ou lança o erro com o texto da tela
const PARAMETROS = {
  quociente(p) {
    const vagas = campoNumero('cn-vagas', 'Vagas em disputa', p.vagas, { dica: 'Cadeiras da eleição. Deputado Estadual em SP: 94.' });
    const caixa = html('<fieldset class="campo"><legend>Votos de cada lista</legend><div class="linhas-partido"></div><button type="button" class="bt sec" data-mais>Incluir lista</button></fieldset>');
    const fonte = html(`<div class="campo"><label for="cn-fonte">Fonte <span class="opc">(opcional)</span></label><p class="dica" id="cn-fonte-d">De onde vieram as vagas e os votos. Exemplo: TSE, resultado de 2022.</p><input id="cn-fonte" maxlength="160" autocomplete="off" aria-describedby="cn-fonte-d" value="${esc(p.fonte || '')}"></div>`);
    const minha = html('<div class="campo"><label for="cn-nossa">A sua lista</label><select id="cn-nossa"></select></div>');
    caixa.querySelector('legend').append(' ', Ajuda('Votos dos candidatos', AJUDAS.votosCandidatos));
    const linhas = caixa.querySelector('.linhas-partido');
    let k = 0, escolhida = null;
    const atualizar = () => {
      const sel = minha.querySelector('select'), atual = sel.value || escolhida;
      sel.innerHTML = `<option value="">Escolha a lista</option>${[...linhas.children].filter((x) => x.querySelector('[data-nome]').value.trim()).map((x) => `<option value="${x.dataset.linha}" ${x.dataset.linha === atual ? 'selected' : ''}>${esc(x.querySelector('[data-nome]').value.trim())}</option>`).join('')}`;
    };
    const linha = (l = {}) => {
      const i = ++k;
      const el = html(`<div class="linha-partido" data-linha="${i}"><div class="campo"><label for="cnp-n${i}">Lista</label><input id="cnp-n${i}" data-nome maxlength="80" autocomplete="off" value="${esc(l.nome || '')}"></div>
        <div class="campo"><label for="cnp-v${i}">Votos</label><input id="cnp-v${i}" data-votos inputmode="numeric" autocomplete="off" value="${vazio(l.votos) ? '' : esc(fNum(l.votos))}" placeholder="0"></div>
        <button type="button" class="bt sec" aria-label="Tirar a lista ${esc(l.nome || '')}">Tirar</button>
        <details class="dias-link" ${l.candidatos?.length ? 'open' : ''}><summary>Votos dos candidatos (opcional)</summary><div class="campo"><label class="so-leitor" for="cnp-c${i}">Votos dos candidatos desta lista</label><p class="dica" id="cnp-c${i}-d">Só os votos, 1 por linha ou separados por ponto e vírgula. Sem nome.</p><textarea id="cnp-c${i}" data-candidatos rows="3" spellcheck="false" inputmode="text" aria-describedby="cnp-c${i}-d">${esc((l.candidatos || []).map(fNum).join('; '))}</textarea></div></details></div>`);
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
      els: [vagas.el, caixa, minha, fonte],
      ler() {
        if (!vagas.ler()) throw new Error('Digite as vagas em disputa.');
        const vivas = [...linhas.children].filter((x) => x.querySelector('[data-nome]').value.trim());
        if (!vivas.length) throw new Error('Inclua ao menos 1 lista com nome e votos.');
        const nossa = vivas.findIndex((x) => x.dataset.linha === minha.querySelector('select').value);
        if (nossa < 0) throw new Error('Escolha a sua lista.');
        const deOnde = fonte.querySelector('input').value.trim();
        return { ...(deOnde ? { fonte: deOnde } : {}), vagas: vagas.ler(), nossa, listas: vivas.map((x) => ({ nome: x.querySelector('[data-nome]').value.trim(), votos: lerInteiro(x.querySelector('[data-votos]').value) ?? 0, ...lerCandidatos(x) })) };
      },
    };
  },
  aliancas(p) {
    const t = p.taxas || {};
    const campos = [['forte', 'Taxa do apoio forte'], ['media', 'Taxa do apoio médio'], ['fraca', 'Taxa do apoio fraco']]
      .map(([k, rotulo]) => [k, campoNumero(`cn-tx-${k}`, `${rotulo}, em %`, t[k] ?? PARTIDA[k], { decimal: true, ajuda: AJUDAS.taxaApoio })]);
    return {
      els: [html('<p class="apoio">A conta usa a lista de Gestão, Aliados. A taxa diz quanto da base de cada aliado vira voto.</p>'), ...campos.map(([, c]) => c.el)],
      ler() {
        const taxas = {};
        for (const [k, c] of campos) { const v = c.ler(); if (v === null) continue; if (Number.isNaN(v) || v < 0 || v > 100) throw new Error('Informe as taxas de 0 a 100.'); if (informado(v, t[k], k) !== undefined) taxas[k] = v; }
        return { taxas };
      },
    };
  },
  dobradinha(p) {
    const parceiro = html(`<div class="campo"><label for="cn-parceiro">Candidatura parceira <span class="opc">(opcional)</span></label><input id="cn-parceiro" maxlength="80" autocomplete="off" value="${esc(p.parceiro || '')}"></div>`);
    const tx = campoNumero('cn-tx', 'Transferência, em %', p.transferencia ?? PARTIDA.transferencia, { decimal: true, ajuda: AJUDAS.transferencia, dica: 'Parte dos votos do parceiro que vem para a candidatura onde ele é mais forte.' });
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
        if (informado(t, p.transferencia, 'transferencia') !== undefined) o.transferencia = t;
        const nome = parceiro.querySelector('input').value.trim();
        if (nome) o.parceiro = nome;
        return o;
      },
    };
  },
  meta(p) {
    const votos = campoNumero('cn-votos', 'Meta de votos', p.votos);
    const vpc = campoNumero('cn-vpc', 'Votos por contato', p.votos_por_contato ?? PARTIDA.votos_por_contato, { decimal: true, ajuda: AJUDAS.votosPorContato, dica: 'Quantos votos cada contato traz, em média. De 0,5 a 1.000.' });
    const cpl = campoNumero('cn-cpl', 'Contatos por liderança', p.contatos_por_lideranca ?? PARTIDA.contatos_por_lideranca, { decimal: true, ajuda: AJUDAS.contatosPorLideranca, dica: 'Quantos contatos cada liderança cuida.' });
    const ref = campoLinhas('cn-referencia', 'Votação de referência por cidade', '1 linha por cidade: código IBGE; votos. Serve para dividir a meta por região.', p.referencia || [], [['votos', 'os votos']], true);
    return {
      els: [votos.el, vpc.el, cpl.el, ref.el],
      ler() {
        if (!votos.ler()) throw new Error('Digite a meta de votos.');
        const o = { votos: votos.ler() };
        const a = vpc.ler(), b = cpl.ler();
        if (Number.isNaN(a) || (a !== null && (a < 0.5 || a > 1000))) throw new Error('Votos por contato vai de 0,5 a 1.000.');
        if (Number.isNaN(b) || (b !== null && (b < 1 || b > 100000))) throw new Error('Contatos por liderança vai de 1 a 100.000.');
        if (informado(a, p.votos_por_contato, 'votos_por_contato') !== undefined) o.votos_por_contato = a;
        if (informado(b, p.contatos_por_lideranca, 'contatos_por_lideranca') !== undefined) o.contatos_por_lideranca = b;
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
    </form>`);
  const caixa = html('<div class="passo-caixa" data-parametros></div>');
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt">${c ? 'Gravar o cenário' : 'Criar cenário'}</button>`);
  const nomeEl = form.querySelector('#cn-nome');
  const els = [...form.children];
  Passos(form, { erro, enviar: ok, livre: !!c, passos: [
    { nome: 'Nome e tipo', els, conferir: () => (nomeEl.value.trim().length < 3 ? ['Dê ao cenário um nome de 3 a 60 caracteres.', nomeEl] : null) },
    { nome: 'Números', els: [caixa], conferir: () => { try { atual.ler(); return null; } catch (ex) { return [ex.message, null]; } } }] });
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
    const parametros = atual.ler();
    ok.disabled = true;
    try {
      await dados.cenario_gravar(ctx.acesso, { id: c?.id, tipo: form.querySelector('#cn-tipo').value, nome, parametros });
      j.fechar(); avisar(`Cenário ${nome} gravado.`); depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#cn-nome').focus();
}
