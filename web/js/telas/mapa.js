/* web/js/telas/mapa.js
   Visão Mapa da tela Rede: o mapa real dos municípios, com os mesmos filtros da Lista e 4 medidas.
   As entradas em 7 dias e as lideranças são os filtros do mesmo nome: escolher a medida liga o filtro, e a contagem do alto
   acompanha. "Pessoas por 1.000 habitantes" muda só a conta de cada município, sobre a população que o banco
   guarda. O ano e a fonte dela vêm na mesma resposta (populacao_listar): nada disso fica escrito aqui.
   mapa_dados recebe o filtro inteiro, menos a cidade: ela vem numa linha da resposta. Tocar num município liga o filtro
   Cidade nas 3 visões, e o painel mostra só ele. Os outros ficam no mapa em cor fraca, para trocar com 1 toque.
   A malha de cada UF chega só quando o mapa abre (geo.js). Regiões abre em janela (regioes.js). */
import dados from '../dados.js';
import { fNum, fTaxa, fTaxas, fPercentual, compararNomes, plural } from '../formato.js';
import { esc, html, semMovimento, anunciar } from '../util.js';
import { acender } from '../efeitos.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { carregarUf, ufDoCodigo, limites, caminho, alturaDe, faixas, faixaDe, porMil } from './geo.js';
import { ligado, normalizar } from './rede-estado.js';
import { mapaBase, metricas, populacaoDe } from './rede-dados.js';

// a taxa é conta do mapa, com a população; o nome das outras vem de metricas
const INDICADORES = [
  { chave: 'rede_total', cor: '--multiplica-vivo' },
  { chave: 'por_mil', nome: 'Pessoas por 1.000 habitantes', curto: 'Por 1.000 habitantes', cor: '--ideia', taxa: true },
  { chave: 'novos_7d', filtro: true, cor: '--abraco-vivo' },
  { chave: 'liderancas', filtro: true, cor: '--violeta' },
];
// a medida que o estado da tela pede
const medidaDe = ({ filtro, porMil: taxa }) => INDICADORES.find((i) => (taxa ? i.taxa : i.filtro && ligado(filtro, 'chaves', i.chave))) || INDICADORES[0];
// o que muda no estado ao escolher a medida: ela entra no lugar do grupo que era medida; por 1.000 mantém os filtros
function comMedida(st, ind) {
  if (ind.taxa) return { porMil: true };
  const outros = (st.filtro.chaves || []).filter((c) => !INDICADORES.some((i) => i.chave === c));
  return { filtro: normalizar({ ...st.filtro, chaves: ind.filtro ? [...outros, ind.chave] : outros }), porMil: false };
}
const palavraDe = (filtro) => (ligado(filtro, 'chaves', 'liderancas') ? ['liderança', 'lideranças'] : ['pessoa', 'pessoas']);

let jaAcendeu = false; // os municípios acendem só na primeira vez

// a lista com rolagem diz quantos municípios estão inteiros à vista, e se há mais abaixo
function contarAVista(ul, nota, total) {
  const contar = () => {
    if (!ul.isConnected) return;
    const rola = ul.scrollHeight > ul.clientHeight + 1, q = ul.getBoundingClientRect();
    const n = [...ul.children].filter((li) => { const r = li.getBoundingClientRect(); return r.top >= q.top - 1 && r.bottom <= q.bottom + 1; }).length;
    const fim = ul.scrollTop + ul.clientHeight >= ul.scrollHeight - 1;
    ul.classList.toggle('tem-mais', rola && !fim);
    nota.hidden = !rola;
    nota.textContent = `${fNum(n)} de ${fNum(total)} à vista. ${fim ? 'Fim da lista.' : 'Role a lista para ver mais.'}`;
  };
  ul.addEventListener('scroll', contar, { passive: true });
  new ResizeObserver(contar).observe(ul);
}

export async function visaoMapa(area, st, tela) {
  const { ctx } = tela;
  const [base, numeros] = await Promise.all([mapaBase(ctx), metricas()]);
  const nomeDa = (i) => i.nome || numeros[i.chave].rotulo;
  if (!base.municipios.length) {
    tela.chegou(0, st.filtro);
    area.replaceChildren(comRegioes(Estado.vazio({ titulo: 'Ainda não há pessoas no mapa', texto: 'Quando as primeiras pessoas entrarem, cada município aparece aqui com a cor da quantidade.' })));
    return null;
  }
  // as UFs que têm pessoas; a malha chega uma UF por vez, só agora
  const ufs = [...new Set(base.municipios.map((m) => m.uf || ufDoCodigo(m.cod)))].sort();
  const [malhas, populacoes] = await Promise.all([Promise.all(ufs.map(carregarUf)), Promise.all(ufs.map((uf) => populacaoDe(ctx, uf)))]);
  const features = malhas.flatMap((g) => g.features);
  // o banco que ainda não tem a função responde nulo: a taxa e a população não aparecem
  const base1 = populacoes.find(Boolean), daBase = base1 ? `${base1.fonte}, ${base1.ano}` : '';
  const habitantes = Object.assign({}, ...populacoes.map((p) => p?.municipios));
  const medidas = INDICADORES.filter((i) => base1 || !i.taxa);
  const porCod = new Map(features.map((f) => [f.id, f]));
  const lim = limites(features);
  const W = 1000, H = alturaDe(lim, W);

  function comRegioes(...filhos) {
    const s = html('<section class="secao" aria-label="Mapa"><div class="mapa-topo"></div></section>');
    const b = html('<button type="button" class="bt sec" data-acao="regioes" aria-haspopup="dialog">Regiões</button>');
    b.addEventListener('click', () => tela.abrirRegioes(b));
    s.firstChild.append(b);
    s.append(...filhos);
    return s;
  }
  const seletor = html(`<div class="indicadores" role="group" aria-label="Medida do mapa">${medidas.map((i) => `<button type="button" class="visao" data-ind="${i.chave}"></button>`).join('')}</div>`);
  // no celular, as mesmas medidas numa escolha só, para o mapa ficar com a tela
  const escolha = html('<label class="campo mapa-medida"><span class="so-leitor">Medida do mapa</span><select></select></label>'), lista = escolha.lastChild;
  lista.append(...medidas.map((i) => new Option(i.curto || nomeDa(i), i.chave)));
  const titulo = html('<h2 class="t-subtitulo"></h2>');
  const svg = html(`<svg class="mapa-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa dos municípios. A lista ao lado traz os mesmos valores."><g>${features.map((f) => `<path d="${caminho(f, lim, W)}" data-cod="${f.id}"><title>${esc(f.properties.nome)}</title></path>`).join('')}</g></svg>`);
  const info = html('<div class="mapa-info cartao" aria-live="polite"></div>');
  const legenda = html('<div class="legenda" role="group" aria-label="Legenda"></div>');
  const cidades = html('<div class="mapa-cidades"></div>');
  const grade = html('<div class="mapa-grade"><div class="mapa-esq"><div class="mapa-quadro cartao"></div></div><div class="mapa-lado"></div></div>');
  const quadro = grade.querySelector('.mapa-quadro');
  quadro.append(svg);
  grade.firstChild.append(legenda);
  grade.lastChild.append(info, cidades);
  const s = comRegioes(titulo, grade);
  s.firstChild.prepend(seletor, escolha);

  let agora = st, vez = 0;
  async function pintar(estado) {
    agora = estado;
    const meu = ++vez;
    const { filtro } = estado, ind = medidaDe(base1 ? estado : { ...estado, porMil: false }), medida = palavraDe(filtro);
    const { municipio: cod = null, ...f } = filtro;
    const filtrado = Object.keys(f).length > 0;
    const r = filtrado ? await dados.mapa_dados(ctx.acesso, 'rede_total', null, f) : await mapaBase(ctx);
    if (meu !== vez) return;
    const pop = (c) => habitantes[c] || 0;
    // município sem população fica na lista, sem taxa: some da cor, não da conta
    const todas = r.municipios.filter((m) => m.valor > 0).map((m) => ({ ...m, v: ind.taxa ? porMil(m.valor, pop(m.cod)) : m.valor })).sort((a, b) => b.v - a.v || compararNomes(a.nome, b.nome));
    const linhas = cod ? todas.filter((m) => m.cod === cod) : todas;
    const soma = linhas.reduce((t, m) => t + m.valor, 0);
    tela.chegou(cod ? soma : r.total, filtro);
    const doFiltro = !filtrado ? '' : Object.keys(f).length === 1 && f.chaves?.length === 1 ? `, no filtro ${tela.nomes.chaves[f.chaves[0]]}` : ', com os filtros ligados';

    seletor.querySelectorAll('[data-ind]').forEach((b) => {
      const i = INDICADORES.find((x) => x.chave === b.dataset.ind);
      b.setAttribute('aria-pressed', String(i === ind));
      b.textContent = nomeDa(i);
    });
    lista.value = ind.chave;
    titulo.textContent = `${nomeDa(ind)}, por município${ind.filtro && f.chaves.length === 1 && Object.keys(f).length === 1 ? '' : doFiltro}`;

    // cores
    const fx = faixas(todas.map((m) => m.v));
    const faixaCod = new Map(todas.map((m) => [m.cod, faixaDe(m.v, fx)]));
    quadro.style.setProperty('--cor-ind', `var(${ind.cor})`);
    legenda.style.setProperty('--cor-ind', `var(${ind.cor})`);
    svg.classList.toggle('com-cidade', !!cod);
    svg.querySelectorAll('path').forEach((p) => { const k = faixaCod.get(p.dataset.cod); p.setAttribute('class', `${k == null || k < 0 ? 'f-zero' : `f${k}`}${p.dataset.cod === cod ? ' escolhido' : ''}`); });
    const escolhido = svg.querySelector('path.escolhido');
    escolhido?.parentNode.append(escolhido); // fica por cima, com a borda inteira
    const naFaixa = ind.taxa && fx.length ? fTaxas(fx[0][1]) : null;
    const textoFaixa = ([a, b]) => (naFaixa ? `${naFaixa(a)} a ${naFaixa(b)}` : a === b ? fNum(a) : `${fNum(a)} a ${fNum(b)}`);
    legenda.innerHTML = `<p class="t-legenda"><b>${esc(ind.taxa ? `Pessoas por 1.000 habitantes. População: ${daBase}` : `${medida[1][0].toUpperCase()}${medida[1].slice(1)} em cada município`)}</b></p><ul>${fx.map((faixa, i) => `<li><span class="amostra f${i}" aria-hidden="true"></span>${esc(textoFaixa(faixa))}</li>`).join('')}<li><span class="amostra f-zero" aria-hidden="true"></span>Nenhuma</li></ul>${cod ? '<p class="t-legenda">Cor fraca: fora do filtro Cidade.</p>' : ''}`;
    if (ind.taxa) legenda.append(Ajuda('Pessoas por 1.000 habitantes', { oque: `As pessoas da rede divididas pela população do município, vezes 1.000. A base é ${daBase}, em todos os municípios.`,
      como: 'Use para comparar cidades de tamanhos diferentes. A base muda quando o IBGE publica um ano novo.', fontes: [[daBase, base1.endereco]] }));

    // painel da cidade
    if (cod) {
      const f = porCod.get(cod), m = linhas[0], n = m?.valor || 0;
      const nome = f ? f.properties.nome : m?.nome || cod;
      tela.nomes.municipio[cod] ||= `${nome} - ${ufDoCodigo(cod)}`;
      info.innerHTML = `<p class="rotulo">Cidade em foco</p><p class="foco-nome"><b>${esc(nome)} - ${esc(ufDoCodigo(cod))}</b></p>
        <p><b>${esc(plural(n, ...medida))}</b>${r.total ? `, ${fPercentual((n / r.total) * 100)} ${r.total === 1 ? 'de 1' : `das ${fNum(r.total)}`} ${esc(r.total === 1 ? medida[0] : medida[1])}${filtrado ? esc(doFiltro) : ' da rede'}` : ''}</p>
        ${base1 ? `<p class="apoio">${pop(cod) ? `${fTaxa(porMil(n, pop(cod)))} ${esc(medida[1])} por 1.000 habitantes. População: ${fNum(pop(cod))} (${esc(daBase)}).` : 'População não encontrada.'}</p>` : ''}<div class="acoes"></div>`;
      if (n) {
        const b = html(`<button type="button" class="bt" data-ver>${n === 1 ? `Ver a ${esc(medida[0])}` : `Ver as ${esc(plural(n, ...medida))}`}</button>`);
        b.addEventListener('click', () => (tela.veLista ? tela.mudar({ visao: 'lista' }) : abrirListaPessoas({ ctx, filtro, titulo: `${nome}: ${nomeDa(ind)}`, origem: b })));
        info.lastChild.append(b);
      }
      const voltar = html('<button type="button" class="bt sec" data-todos>Ver todos os municípios</button>');
      voltar.addEventListener('click', () => tela.ligar('municipio', ''));
      info.lastChild.append(voltar);
    } else info.innerHTML = '<p class="apoio">Toque em um município para ver os números dele. O filtro Cidade liga nas 3 visões.</p>';

    // lista dos municípios
    cidades.replaceChildren(html('<h3 class="t-subtitulo">Municípios</h3>'),
      html(`<p class="apoio" data-soma="${soma}">${esc(plural(linhas.length, 'município', 'municípios'))}. Soma: ${esc(plural(soma, ...medida))}.${ind.taxa ? ' O valor é a taxa por 1.000 habitantes.' : ''}</p>`));
    const ul = html('<ul class="linhas-simples"></ul>');
    for (const m of linhas) {
      const li = html(`<li><button type="button" class="linha-abrir" data-cod="${esc(m.cod)}">${esc(m.nome)} - ${esc(m.uf)}</button><span class="valor-cidade">${ind.taxa ? (pop(m.cod) ? fTaxa(m.v) : 'sem população') : fNum(m.v)}</span></li>`);
      li.querySelector('button').addEventListener('click', () => escolher(m.cod));
      ul.append(li);
    }
    const nota = html('<p class="apoio contagem" data-a-vista hidden></p>');
    cidades.append(ul, nota);
    contarAVista(ul, nota, linhas.length);
  }
  async function escolher(cod) {
    if (cod === agora.filtro.municipio) { tela.ligar('municipio', ''); return; }
    await tela.ligar('municipio', cod);
    anunciar(info.querySelector('.foco-nome')?.textContent || '');
    info.scrollIntoView({ block: 'nearest', behavior: semMovimento() ? 'auto' : 'smooth' });
  }
  svg.addEventListener('click', (e) => { const p = e.target.closest('path'); if (p) escolher(p.dataset.cod); });
  const medir = (chave) => tela.mudar(comMedida(agora, INDICADORES.find((i) => i.chave === chave)));
  seletor.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ind]');
    if (b && b.getAttribute('aria-pressed') !== 'true') medir(b.dataset.ind);
  });
  lista.addEventListener('change', () => medir(lista.value));

  await pintar(st);
  area.replaceChildren(s);
  if (!jaAcendeu) acender(svg.querySelectorAll('path:not(.f-zero)'));
  jaAcendeu = true;
  return async (novo) => {
    const tentar = async () => {
      try { await pintar(novo); if (!s.isConnected) area.replaceChildren(s); } catch (e) { if (e.codigo !== 'sessao_invalida' && agora === novo) { tela.semTotal(e); area.replaceChildren(Estado.falha(e, tentar, 'o mapa')); } }
    };
    await tentar();
  };
}
