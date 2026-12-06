/* web/js/telas/mapa.js
   Mapa (Acesso total), com 2 visões no alto: Mapa e Regiões.
   Mapa: mapa_dados por indicador (pessoas, pessoas por 1.000 habitantes, entradas em 7 dias, lideranças).
   Toque no município mostra o nome e o valor e abre a lista da cidade. Os municípios acendem 1 vez ao entrar.
   Cada indicador tem cor fixa na legenda. Abaixo do mapa, a lista das cidades com o valor.
   A malha de cada UF chega só quando o mapa abre (geo.js). Regiões: criar, renomear, incluir e tirar municípios. */
import dados from '../dados.js';
import { esc, html, fNum, plural, semMovimento, anunciar } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { AJUDAS } from './ajudas.js';
import { carregarUf, ufDoCodigo, limites, caminho, alturaDe, faixas, faixaDe } from './geo.js';

const fTaxa = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const INDICADORES = [
  { chave: 'pessoas', nome: 'Pessoas', banco: 'rede_total', filtro: {}, cor: '--multiplica-vivo', medida: ['pessoa', 'pessoas'] },
  { chave: 'por_mil', nome: 'Pessoas por 1.000 habitantes', banco: 'rede_total', filtro: {}, cor: '--ideia', taxa: true, medida: ['pessoa', 'pessoas'] },
  { chave: 'novos_7d', nome: 'Entradas em 7 dias', banco: 'novos_7d', filtro: { chave: 'novos_7d' }, cor: '--abraco-vivo', medida: ['entrada', 'entradas'] },
  { chave: 'liderancas', nome: 'Lideranças', banco: 'liderancas', filtro: { chave: 'liderancas' }, cor: '--violeta', medida: ['liderança', 'lideranças'] },
];
// pessoas por 1.000 habitantes, com 1 casa decimal
export const porMil = (pessoas, populacao) => (populacao > 0 ? (pessoas / populacao) * 1000 : 0);
const textoValor = (ind, v) => (ind.taxa ? `${fTaxa.format(v)} por 1.000 habitantes` : plural(v, ...ind.medida));
const textoFaixa = (ind, [a, b]) => (ind.taxa ? `${fTaxa.format(a)} a ${fTaxa.format(b)}` : a === b ? fNum.format(a) : `${fNum.format(a)} a ${fNum.format(b)}`);

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

export async function telaMapa(alvo, ctx, params) {
  const visoes = [['mapa', 'Mapa'], ['regioes', 'Regiões']];
  let visao = params.get('visao') === 'regioes' ? 'regioes' : 'mapa';
  const seletor = html(`<div class="visoes" role="group" aria-label="Visão">${visoes.map(([v, t]) => `<button type="button" class="visao" data-visao="${v}" aria-pressed="${v === visao}">${esc(t)}</button>`).join('')}</div>`);
  const area = html('<div class="visao-area"></div>');
  alvo.replaceChildren(html('<h1>Mapa</h1>'), seletor, area);
  const guardar = (p) => { p.set('visao', visao); ctx.mudarEndereco(p); };
  let entrou = false;
  const desenhar = async (p) => {
    area.replaceChildren(Estado.carregando('cartoes'));
    try {
      if (visao === 'mapa') { await visaoMapa(area, ctx, p, guardar, !entrou); entrou = true; } else await visaoRegioes(area, ctx);
    } catch (e) {
      if (e.codigo === 'sessao_invalida') return;
      area.replaceChildren(Estado.erro({ texto: e.message, tentar: () => desenhar(p) }));
    }
  };
  seletor.addEventListener('click', (e) => {
    const b = e.target.closest('[data-visao]');
    if (!b || b.dataset.visao === visao) return;
    visao = b.dataset.visao;
    seletor.querySelectorAll('[data-visao]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.visao === visao)));
    const p = new URLSearchParams();
    guardar(p);
    desenhar(p);
  });
  await desenhar(params);
}

/* ---------- Mapa ---------- */
async function visaoMapa(area, ctx, params, guardar, acender) {
  const respostas = new Map();
  const doBanco = (ind) => { if (!respostas.has(ind.banco)) respostas.set(ind.banco, dados.mapa_dados(ctx.acesso, ind.banco)); return respostas.get(ind.banco); };
  let ind = INDICADORES.find((i) => i.chave === params.get('indicador')) || INDICADORES[0];
  const base = await doBanco(INDICADORES[0]);
  if (!base.municipios.length) {
    area.replaceChildren(secao('Pessoas por município', AJUDAS.mapa, Estado.vazio({ titulo: 'Ainda não há pessoas no mapa', texto: 'Quando as primeiras pessoas entrarem, cada município aparece aqui com a cor da quantidade.' })));
    return;
  }
  // as UFs que têm pessoas; a malha chega uma UF por vez, só agora
  const ufs = [...new Set(base.municipios.map((m) => m.uf || ufDoCodigo(m.cod)))].sort();
  const malhas = await Promise.all(ufs.map(carregarUf));
  const features = malhas.flatMap((g) => g.features);
  const porCod = new Map(features.map((f) => [f.id, f]));
  const lim = limites(features);
  const W = 1000, H = alturaDe(lim, W);

  const seletor = html(`<div class="indicadores" role="group" aria-label="Indicador do mapa">${INDICADORES.map((i) => `<button type="button" class="visao" data-ind="${i.chave}" aria-pressed="${i === ind}">${esc(i.nome)}</button>`).join('')}</div>`);
  const svg = html(`<svg class="mapa-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa dos municípios"><g>${features.map((f) => `<path d="${caminho(f, lim, W)}" data-cod="${f.id}"></path>`).join('')}</g></svg>`);
  const info = html('<div class="mapa-info cartao" aria-live="polite"><p class="apoio">Toque em um município para ver o nome e o valor.</p></div>');
  const legenda = html('<div class="legenda" aria-label="Legenda"></div>');
  const cidades = html('<div class="mapa-cidades"></div>');
  const quadro = html('<div class="mapa-quadro cartao"></div>');
  quadro.append(svg);
  const grade = html('<div class="mapa-grade"><div class="mapa-esq"></div></div>');
  grade.firstChild.append(quadro, legenda, info);
  grade.append(cidades);
  area.replaceChildren(secao('Pessoas por município', AJUDAS.mapa, seletor, grade));

  let linhas = [], fx = [], escolhido = null;
  const valorDe = (m) => (ind.taxa ? porMil(m.valor, porCod.get(m.cod)?.properties.pop) : m.valor);

  function escolher(cod) {
    escolhido = cod;
    svg.querySelectorAll('path.escolhido').forEach((p) => p.classList.remove('escolhido'));
    const path = svg.querySelector(`path[data-cod="${cod}"]`);
    path?.classList.add('escolhido');
    path?.parentNode.append(path); // fica por cima, com a borda inteira
    const f = porCod.get(cod);
    const l = linhas.find((x) => x.cod === cod);
    const nome = f ? `${f.properties.nome} - ${ufDoCodigo(cod)}` : cod;
    const v = l ? l.v : 0;
    info.innerHTML = `<p><b>${esc(nome)}</b></p><p>${esc(ind.taxa && l ? `${plural(l.valor, 'pessoa', 'pessoas')}, ${textoValor(ind, v)}` : textoValor(ind, v))}</p>`;
    if (l && l.valor > 0) {
      const b = html(`<button type="button" class="bt sec">Ver ${l.valor === 1 ? 'a pessoa' : `as ${fNum.format(l.valor)} pessoas`}</button>`);
      b.addEventListener('click', () => abrirListaPessoas({ ctx, filtro: { ...ind.filtro, municipio: cod }, titulo: `${f?.properties.nome || 'Município'}: ${ind.nome}`, origem: b }));
      info.append(b);
    }
  }

  async function pintar(animar) {
    const r = await doBanco(ind);
    linhas = r.municipios.map((m) => ({ ...m, v: valorDe(m) })).filter((m) => m.v > 0).sort((a, b) => b.v - a.v || a.nome.localeCompare(b.nome, 'pt-BR'));
    fx = faixas(linhas.map((m) => m.v));
    const faixaCod = new Map(linhas.map((m) => [m.cod, faixaDe(m.v, fx)]));
    quadro.style.setProperty('--cor-ind', `var(${ind.cor})`);
    legenda.style.setProperty('--cor-ind', `var(${ind.cor})`);
    let ordem = 0;
    svg.querySelectorAll('path').forEach((p) => {
      const k = faixaCod.get(p.dataset.cod);
      p.setAttribute('class', k == null || k < 0 ? 'f-zero' : `f${k}`);
      if (animar && k >= 0) { p.classList.add('acende'); p.style.setProperty('--i', String(ordem++)); }
    });
    if (animar) setTimeout(() => svg.querySelectorAll('path.acende').forEach((p) => p.classList.remove('acende')), 1200);
    legenda.innerHTML = `<p class="t-legenda"><b>${esc(ind.nome)}</b></p><ul>${fx.map((faixa, i) => `<li><span class="amostra f${i}" aria-hidden="true"></span>${esc(textoFaixa(ind, faixa))}</li>`).join('')}<li><span class="amostra f-zero" aria-hidden="true"></span>Sem valor</li></ul>`;
    cidades.replaceChildren(html(`<h3 class="t-subtitulo">Municípios</h3>`), html(`<p class="apoio">${esc(plural(linhas.length, 'município', 'municípios'))} com valor. Total: ${esc(ind.taxa ? plural(r.total, 'pessoa', 'pessoas') : plural(r.total, ...ind.medida))}.</p>`));
    const ul = html('<ul class="linhas-simples"></ul>');
    for (const m of linhas) {
      const li = html(`<li><button type="button" class="linha-abrir">${esc(m.nome)} - ${esc(m.uf)}</button><span class="valor-cidade">${esc(ind.taxa ? fTaxa.format(m.v) : fNum.format(m.v))}</span></li>`);
      li.querySelector('button').addEventListener('click', () => { escolher(m.cod); info.scrollIntoView({ block: 'nearest', behavior: semMovimento() ? 'auto' : 'smooth' }); });
      ul.append(li);
    }
    cidades.append(ul);
    if (escolhido) escolher(escolhido);
  }

  svg.addEventListener('click', (e) => { const p = e.target.closest('path'); if (p) { escolher(p.dataset.cod); anunciar(info.textContent); } });
  seletor.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ind]');
    if (!b || b.dataset.ind === ind.chave) return;
    ind = INDICADORES.find((i) => i.chave === b.dataset.ind);
    seletor.querySelectorAll('[data-ind]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const p = new URLSearchParams({ indicador: ind.chave });
    guardar(p);
    try { await pintar(false); } catch (ex) { avisar(`Não foi possível carregar o indicador. ${ex.message}`); }
  });
  await pintar(acender && !semMovimento());
}

/* ---------- Regiões ---------- */
async function nomesDosMunicipios(cods) {
  const ufs = [...new Set(cods.map(ufDoCodigo).filter(Boolean))];
  const malhas = await Promise.all(ufs.map((uf) => carregarUf(uf).catch(() => ({ features: [] }))));
  return new Map(malhas.flatMap((g) => g.features.map((f) => [f.id, `${f.properties.nome} - ${ufDoCodigo(f.id)}`])));
}

async function visaoRegioes(area, ctx) {
  const regioes = await dados.regiao_listar(ctx.acesso);
  const recarregar = () => visaoRegioes(area, ctx).catch((e) => area.replaceChildren(Estado.erro({ texto: e.message, tentar: recarregar })));
  const criar = html('<button type="button" class="bt bt-topo">Criar região</button>');
  criar.addEventListener('click', () => janelaNome({ ctx, regioes, origem: criar, depois: recarregar }));
  const lista = html('<div class="regioes"></div>');
  for (const r of regioes) {
    const pai = regioes.find((x) => x.id === r.pai);
    const card = html(`<article class="cartao regiao"><div class="cab"><b>${esc(r.nome)}</b><span class="apoio">${esc(plural(r.municipios.length, 'município', 'municípios'))}${pai ? `. Dentro de ${esc(pai.nome)}` : ''}</span></div>
      <div class="acoes"><button type="button" class="bt sec" data-pessoas>${esc(plural(r.pessoas ?? 0, 'pessoa', 'pessoas'))}</button><button type="button" class="bt sec" data-mun>Municípios</button><button type="button" class="bt sec" data-nome>Renomear</button></div></article>`);
    card.querySelector('[data-pessoas]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { regiao: r.id }, titulo: `Região ${r.nome}`, origem: e.currentTarget }));
    card.querySelector('[data-nome]').addEventListener('click', (e) => janelaNome({ ctx, regiao: r, origem: e.currentTarget, depois: recarregar }));
    card.querySelector('[data-mun]').addEventListener('click', (e) => janelaMunicipios({ ctx, regiao: r, origem: e.currentTarget, depois: recarregar }));
    lista.append(card);
  }
  const corpo = regioes.length ? lista : Estado.vazio({ titulo: 'Nenhuma região ainda', texto: 'Crie a primeira região e inclua os municípios dela.' });
  area.replaceChildren(secao('Regiões', AJUDAS.regioes, criar, corpo));
}

// criar (sem regiao) ou renomear (com regiao)
function janelaNome({ ctx, regiao = null, regioes = [], origem, depois }) {
  const form = html(`<form class="secao" novalidate><div class="campo"><label for="rg-nome">Nome da região</label><input id="rg-nome" maxlength="60" autocomplete="off" value="${esc(regiao?.nome || '')}"></div></form>`);
  if (!regiao && regioes.length) form.append(html(`<div class="campo"><label for="rg-pai">Dentro de <span class="opc">(opcional)</span></label><select id="rg-pai"><option value="">Nenhuma</option>${regioes.map((r) => `<option value="${esc(r.id)}">${esc(r.nome)}</option>`).join('')}</select></div>`));
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt cheio">${regiao ? 'Salvar o nome' : 'Criar região'}</button>`);
  form.append(erro, ok);
  const j = abrirJanela({ titulo: regiao ? 'Renomear região' : 'Criar região', estreita: true, conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = form.querySelector('#rg-nome').value.trim();
    if (nome.length < 2) { erro.textContent = 'Digite o nome da região, com 2 letras ou mais.'; return form.querySelector('#rg-nome').focus(); }
    ok.disabled = true;
    try {
      if (regiao) await dados.regiao_mudar(ctx.acesso, regiao.id, { nome });
      else {
        const paiId = form.querySelector('#rg-pai')?.value || null;
        const pai = regioes.find((r) => r.id === paiId);
        await dados.regiao_criar(ctx.acesso, nome, pai ? pai.nivel + 1 : 0, paiId);
      }
      j.fechar();
      avisar(regiao ? `Região renomeada para ${nome}.` : `Região ${nome} criada. Agora inclua os municípios.`);
      depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#rg-nome').focus();
}

// municípios da região: tirar (com Desfazer) e incluir pela busca
function janelaMunicipios({ ctx, regiao, origem, depois }) {
  let atuais = regiao.municipios.map((m) => m.cod);
  let mudou = false;
  const caixa = html(`<div class="secao"><div class="campo"><label for="rg-busca">Incluir município</label><input id="rg-busca" type="search" autocomplete="off" placeholder="Digite 3 letras do nome"></div>
    <ul class="linhas-simples rg-achados" aria-live="polite"></ul><h3 class="t-subtitulo rg-titulo"></h3><ul class="linhas-simples rg-atuais"></ul></div>`);
  const j = abrirJanela({ titulo: `Municípios: ${regiao.nome}`, conteudo: caixa, origem, aoFechar: () => { if (mudou) depois(); } });
  const achados = caixa.querySelector('.rg-achados');
  let nomes = new Map();

  async function desenharAtuais() {
    nomes = new Map([...nomes, ...(await nomesDosMunicipios(atuais))]);
    caixa.querySelector('.rg-titulo').textContent = `Na região: ${plural(atuais.length, 'município', 'municípios')}`;
    const ul = caixa.querySelector('.rg-atuais');
    ul.innerHTML = atuais.length ? '' : '<li class="apoio">Nenhum município ainda. Use a busca acima.</li>';
    for (const cod of [...atuais].sort((a, b) => (nomes.get(a) || a).localeCompare(nomes.get(b) || b, 'pt-BR'))) {
      const li = html(`<li><span>${esc(nomes.get(cod) || cod)}</span><button type="button" class="bt sec">Tirar</button></li>`);
      li.querySelector('button').addEventListener('click', () => {
        atuais = atuais.filter((c) => c !== cod);
        desenharAtuais();
        avisar(`${nomes.get(cod) || 'Município'} sai da região.`, {
          aoConfirmar: () => dados.regiao_municipio_tirar(ctx.acesso, regiao.id, [cod]).then(() => { mudou = true; })
            .catch((e) => { atuais.push(cod); desenharAtuais(); avisar(`Não foi possível gravar. ${e.message}`); }),
          aoDesfazer: () => { atuais.push(cod); desenharAtuais(); } });
      });
      ul.append(li);
    }
  }

  let espera;
  caixa.querySelector('#rg-busca').addEventListener('input', (e) => {
    clearTimeout(espera);
    const texto = e.target.value.trim();
    if (texto.length < 3) { achados.innerHTML = ''; return; }
    espera = setTimeout(async () => {
      try {
        const r = await dados.municipios_buscar(texto);
        const lista = (r.municipios || []).slice(0, 8);
        achados.innerHTML = lista.length ? '' : '<li class="apoio">Nenhum município com este nome.</li>';
        for (const m of lista) {
          const dentro = atuais.includes(m.cod);
          const li = html(`<li><span>${esc(m.nome)} - ${esc(m.uf)}</span>${dentro ? '<span class="t-legenda">Já está na região</span>' : '<button type="button" class="bt sec">Incluir</button>'}</li>`);
          li.querySelector('button')?.addEventListener('click', async (ev) => {
            ev.currentTarget.disabled = true;
            try {
              await dados.regiao_municipio_incluir(ctx.acesso, regiao.id, [m.cod]);
              mudou = true;
              atuais.push(m.cod);
              nomes.set(m.cod, `${m.nome} - ${m.uf}`);
              li.replaceChildren(html(`<span>${esc(m.nome)} - ${esc(m.uf)}</span>`), html('<span class="t-legenda">Incluído</span>'));
              anunciar(`${m.nome} incluído na região.`);
              desenharAtuais();
            } catch (ex) { ev.currentTarget.disabled = false; avisar(`Não foi possível incluir. ${ex.message}`); }
          });
          achados.append(li);
        }
      } catch (ex) { achados.innerHTML = `<li class="retorno erro">${esc(ex.message)}</li>`; }
    }, 250);
  });
  desenharAtuais();
  caixa.querySelector('#rg-busca').focus();
  return j;
}
