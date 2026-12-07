/* web/js/telas/simular.js
   Simular votos (cenario_*, aliado_*, cenario_calcular). O banco guarda as entradas e faz a conta, pela regra do
   protótipo: quociente eleitoral, cadeiras por partido com as sobras, votos esperados da aliança e a meta.
   Cada número grande diz a medida e a base. O que não foi informado aparece como "-".
   Comparar: 2 cenários lado a lado na tela larga e um embaixo do outro na estreita. */
import dados from '../dados.js';
import { esc, html, fNum } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { mascaraInteiro, lerInteiro } from '../regras.js';
import { AJUDAS } from './ajudas.js';

export const FORCAS = [['forte', 'Forte: 25% da base vira voto'], ['media', 'Média: 15% da base vira voto'], ['fraca', 'Fraca: 5% da base vira voto']];
const nomeForca = { forte: 'Forte', media: 'Média', fraca: 'Fraca' };
const n = (v) => (v === null || v === undefined || Number.isNaN(v) ? '-' : fNum.format(v));

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// os números do resultado: valor, medida e a base de cada um
export function linhasResultado(c, r) {
  const meu = r.meu_partido;
  return [
    ['Votos válidos', r.validos || null, 'votos', `soma dos votos dos ${fNum.format((c.partidos || []).length)} partidos do cenário`],
    ['Quociente eleitoral', r.quociente, 'votos por cadeira', r.vagas ? `votos válidos divididos por ${fNum.format(r.vagas)} vagas` : 'informe as vagas'],
    ['Cadeiras do meu partido', meu ? meu.cadeiras : null, 'cadeiras', meu ? `${meu.nome}, de ${fNum.format(r.vagas)} vagas` : 'escolha o seu partido no cenário'],
    ['Falta para a próxima cadeira', meu ? meu.falta_proxima : null, 'votos', meu ? `a mais para ${meu.nome}` : 'escolha o seu partido no cenário'],
    ['Votos esperados da aliança', r.alianca?.aliados?.length ? r.alianca.votos_esperados : null, 'votos', `de ${fNum.format(r.alianca?.aliados?.length || 0)} aliados, pela força de cada um`],
    ['Contatos para a meta', r.meta?.contatos ?? null, 'contatos', r.meta ? `${fNum.format(r.meta.votos)} votos de meta divididos por ${fNum.format(c.votos_por_contato || 0)} votos por contato` : 'informe a meta de votos'],
    ['Lideranças para a meta', r.meta?.liderancas ?? null, 'lideranças', r.meta?.liderancas ? `contatos divididos por ${fNum.format(c.contatos_por_lideranca)} contatos por liderança` : 'informe os contatos por liderança'],
  ];
}

function cartaoResultado(c, r) {
  const el = html(`<article class="cartao resultado" data-cenario="${esc(c.id)}"><h3>${esc(c.nome)}</h3><dl class="grandes"></dl></article>`);
  for (const [rotulo, valor, medida, base] of linhasResultado(c, r)) {
    el.querySelector('dl').append(html(`<div><dt>${esc(rotulo)}</dt><dd><span class="valor">${n(valor)}</span>${valor === null || valor === undefined ? '' : ` <span class="medida">${esc(medida)}</span>`}<span class="base">${esc(base[0].toUpperCase() + base.slice(1))}.</span></dd></div>`));
  }
  if (r.partidos?.length) {
    el.append(html(`<details class="dias-link"><summary>Cadeiras por partido</summary><table class="tabela compacta"><thead><tr><th scope="col">Partido</th><th scope="col" class="num">Votos</th><th scope="col" class="num">Cadeiras</th></tr></thead>
      <tbody>${r.partidos.map((p) => `<tr><td data-rotulo="Partido">${esc(p.nome)}</td><td class="num" data-rotulo="Votos">${n(p.votos)}</td><td class="num" data-rotulo="Cadeiras">${n(p.cadeiras)}</td></tr>`).join('')}</tbody></table></details>`));
  }
  return el;
}

export async function telaSimular(alvo, ctx) {
  const [cenarios, aliados] = await Promise.all([dados.cenario_listar(ctx.acesso), dados.aliado_listar(ctx.acesso)]);
  const recarregar = () => telaSimular(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Simular votos</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  const novo = html('<button type="button" class="bt bt-topo">Novo cenário</button>');
  novo.addEventListener('click', () => janelaCenario({ ctx, origem: novo, depois: recarregar }));
  const topo = html('<div class="secao-topo"><h1>Simular votos</h1></div>');
  topo.append(novo);
  const partes = [topo, html('<p class="t-abertura">Contas de votos por cenário. Os votos de cada partido são digitados por você.</p>')];

  if (!cenarios.length) partes.push(Estado.vazio({ titulo: 'Nenhum cenário ainda', texto: 'Crie um cenário com as vagas e os votos de cada partido para ver a conta.' }));
  else {
    // comparar 2 cenários: os 2 primeiros já chegam escolhidos
    const escolha = html(`<div class="filtros comparar"><div class="campo"><label for="cn-a">Cenário 1</label><select id="cn-a"></select></div><div class="campo"><label for="cn-b">Cenário 2</label><select id="cn-b"><option value="">Nenhum</option></select></div></div>`);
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
        const rs = await Promise.all(cs.map((c) => dados.cenario_calcular(ctx.acesso, c)));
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

  const incluir = html('<button type="button" class="bt sec bt-topo">Incluir aliado</button>');
  incluir.addEventListener('click', () => janelaAliado({ ctx, origem: incluir, depois: recarregar }));
  const ul = html('<ul class="linhas-simples cartao aliados"></ul>');
  for (const a of aliados) {
    const li = html(`<li><span class="quem-l"><b>${esc(a.nome)}</b><span>Base de ${n(a.base)} votos. Força ${esc(nomeForca[a.forca] || a.forca)}.</span></span><span class="acoes"><button type="button" class="bt sec" data-mudar>Mudar</button><button type="button" class="bt sec" data-tirar>Tirar</button></span></li>`);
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
function campoInteiro(id, rotulo, valor, dica = '') {
  const el = html(`<div class="campo"><label for="${id}">${esc(rotulo)}</label>${dica ? `<p class="dica" id="${id}-d">${esc(dica)}</p>` : ''}<input id="${id}" inputmode="numeric" autocomplete="off" ${dica ? `aria-describedby="${id}-d"` : ''} value="${valor ? esc(fNum.format(valor)) : ''}" placeholder="0"></div>`);
  const input = el.querySelector('input');
  input.addEventListener('input', () => { input.value = mascaraInteiro(input.value); });
  return { el, input, ler: () => lerInteiro(input.value) };
}

function janelaCenario({ ctx, cenario: c = null, origem, depois }) {
  const form = html(`<form class="secao form-cenario" novalidate><div class="campo"><label for="cn-nome">Nome do cenário</label><input id="cn-nome" maxlength="60" autocomplete="off" value="${esc(c?.nome || '')}" placeholder="Cenário base"></div></form>`);
  const vagas = campoInteiro('cn-vagas', 'Vagas em disputa', c?.vagas, 'Cadeiras da eleição. Deputado Estadual em SP: 94.');
  const partidos = html('<fieldset class="campo"><legend>Votos de cada partido</legend><div class="linhas-partido"></div><button type="button" class="bt sec" data-mais>Incluir partido</button></fieldset>');
  const meu = html('<div class="campo"><label for="cn-meu">O seu partido</label><select id="cn-meu"></select></div>');
  const meta = campoInteiro('cn-meta', 'Meta de votos', c?.meta_votos);
  const vpc = campoInteiro('cn-vpc', 'Votos por contato', c?.votos_por_contato, 'Quantos votos cada contato traz, em média.');
  const cpl = campoInteiro('cn-cpl', 'Contatos por liderança', c?.contatos_por_lideranca, 'Quantos contatos cada liderança cuida.');
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt cheio">${c ? 'Gravar o cenário' : 'Criar cenário'}</button>`);
  form.append(vagas.el, partidos, meu, meta.el, vpc.el, cpl.el, erro, ok);
  const caixa = partidos.querySelector('.linhas-partido');
  const atualizarMeu = () => {
    const nomes = [...caixa.querySelectorAll('[data-nome]')].map((x) => x.value.trim()).filter(Boolean);
    const sel = meu.querySelector('select'), atual = sel.value || c?.meu_partido || '';
    sel.innerHTML = `<option value="">Escolha o partido</option>${nomes.map((x) => `<option ${x === atual ? 'selected' : ''}>${esc(x)}</option>`).join('')}`;
  };
  let k = 0;
  const linha = (p = {}) => {
    const i = ++k;
    const el = html(`<div class="linha-partido"><div class="campo"><label for="cnp-n${i}">Partido</label><input id="cnp-n${i}" data-nome maxlength="40" autocomplete="off" value="${esc(p.nome || '')}"></div>
      <div class="campo"><label for="cnp-v${i}">Votos</label><input id="cnp-v${i}" data-votos inputmode="numeric" autocomplete="off" value="${p.votos ? esc(fNum.format(p.votos)) : ''}" placeholder="0"></div>
      <button type="button" class="bt sec" aria-label="Tirar o partido ${esc(p.nome || '')}">Tirar</button></div>`);
    el.querySelector('[data-votos]').addEventListener('input', (e) => { e.target.value = mascaraInteiro(e.target.value); });
    el.querySelector('[data-nome]').addEventListener('input', atualizarMeu);
    el.querySelector('button').addEventListener('click', () => { el.remove(); atualizarMeu(); });
    caixa.append(el);
  };
  (c?.partidos?.length ? c.partidos : [{}, {}]).forEach(linha);
  partidos.querySelector('[data-mais]').addEventListener('click', () => { linha(); caixa.lastElementChild.querySelector('input').focus(); });
  atualizarMeu();
  const j = abrirJanela({ titulo: c ? `Mudar o cenário ${c.nome}` : 'Novo cenário', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const nome = form.querySelector('#cn-nome').value.trim();
    if (nome.length < 2) { erro.textContent = 'Dê um nome ao cenário.'; return form.querySelector('#cn-nome').focus(); }
    const lista = [...caixa.children].map((x) => ({ nome: x.querySelector('[data-nome]').value.trim(), votos: lerInteiro(x.querySelector('[data-votos]').value) || 0 })).filter((p) => p.nome);
    const d = { id: c?.id, nome, vagas: vagas.ler(), partidos: lista, meu_partido: meu.querySelector('select').value || null,
      meta_votos: meta.ler(), votos_por_contato: vpc.ler(), contatos_por_lideranca: cpl.ler() };
    ok.disabled = true;
    try { await dados.cenario_gravar(ctx.acesso, d); j.fechar(); avisar(`Cenário ${nome} gravado.`); depois(); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#cn-nome').focus();
}

function janelaAliado({ ctx, aliado: a = null, origem, depois }) {
  const form = html(`<form class="secao" novalidate><div class="campo"><label for="al-nome">Nome do aliado</label><input id="al-nome" maxlength="80" autocomplete="off" value="${esc(a?.nome || '')}"></div></form>`);
  const base = campoInteiro('al-base', 'Base de votos', a?.base, 'Votos que o aliado teve ou consegue mobilizar.');
  const forca = html(`<div class="campo"><label for="al-forca">Força do apoio</label><select id="al-forca">${FORCAS.map(([k, t]) => `<option value="${k}" ${k === (a?.forca || 'media') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt cheio">${a ? 'Gravar o aliado' : 'Incluir aliado'}</button>`);
  form.append(base.el, forca, erro, ok);
  const j = abrirJanela({ titulo: a ? `Mudar o aliado ${a.nome}` : 'Incluir aliado', conteudo: form, estreita: true, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = form.querySelector('#al-nome').value.trim();
    if (nome.length < 2) { erro.textContent = 'Digite o nome do aliado.'; return form.querySelector('#al-nome').focus(); }
    const b = base.ler();
    if (b === null) { erro.textContent = 'Digite a base de votos.'; return base.input.focus(); }
    ok.disabled = true;
    try { await dados.aliado_gravar(ctx.acesso, { id: a?.id, nome, base: b, forca: forca.querySelector('select').value }); j.fechar(); avisar(`Aliado ${nome} gravado.`); depois(); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#al-nome').focus();
}
