/* web/js/telas/rede.js
   Rede: todas as pessoas num lugar só. 1 cabeçalho fixo (contagem, visão, busca, filtros e Baixar planilha) e 3 visões
   que obedecem aos mesmos filtros: Lista (pessoas.js), Quem trouxe quem (arvore.js) e Mapa (mapa.js).
   O estado inteiro mora em rede-estado.js e vai no endereço: cada mudança é 1 passo do Voltar do navegador.
   A contagem do alto vem de pessoas_listar, com o mesmo filtro. Visão que não aceita um filtro ligado não mostra número:
   diz qual é e o que fazer. O controle que não vale na visão fica desligado, com o motivo escrito nele. */
import dados from '../dados.js';
import { abrePedidos } from '../rotas-app.js';
import { fNum, plural } from '../formato.js';
import { esc, html, anunciar } from '../util.js';
import { icone } from '../componentes/icones.js';
import { Ajuda } from '../componentes/ajuda.js';
import { seguirTopo } from '../componentes/cabecalho.js';
import { Estado } from '../componentes/estado.js';
import { avisar } from '../componentes/aviso.js';
import { escolherNaLista } from '../componentes/escolha-lista.js';
import { AJUDAS } from './ajudas.js';
import { rotulo } from './filtros.js';
import { TOQUES, GRUPOS, lerEstado, escreverEstado, comFiltro, temFiltro, motivo, naoAceitos, nomeDoCampo, indicadorDoMapa } from './rede-estado.js';
import { contar, guardarConta, contarPedidos, guardarPedidos, esquecer, semNomes, cidadesDaRede, regioesDaRede, minhaPessoa } from './rede-dados.js';

const VISOES = {
  lista: async () => (await import('./pessoas.js')).visaoLista,
  pedidos: async () => (await import('./pessoas.js')).visaoPedidos,
  rede: async () => (await import('./arvore.js')).visaoArvore,
  mapa: async () => (await import('./mapa.js')).visaoMapa,
};
const semAcesso = () => Object.assign(new Error('O seu perfil não abre esta visão.'), { codigo: 'sem_permissao' });

export async function telaRede(alvo, ctx, params) {
  const { visoes, atalhos } = ctx.casca;
  const lider = ctx.tipo === 'lideranca';
  const veLista = visoes.some((v) => v.chave === 'lista');
  const vePedidos = abrePedidos(ctx.casca, ctx.tipo, ctx.destinos, params);
  esquecer(); // cada visita à tela conta de novo
  const permitido = (p) => (!p.get('visao') || visoes.some((v) => v.chave === p.get('visao'))) && (p.get('pedidos') !== '1' || vePedidos);
  if (!permitido(params)) throw semAcesso();
  let st = lerEstado(params, visoes);
  let eu = null; // a pessoa do login, para o filtro Minha rede
  const nomes = { municipio: {}, regiao: {}, rede: {}, chave: { ...GRUPOS }, fonte: {}, indicado_por: {}, sub_rede_de: {}, link: {} };

  /* ---------- cabeçalho ---------- */
  const toque = (id, nome) => `<button type="button" class="toque" data-toque="${id}" aria-pressed="false">${esc(nome)}</button>`;
  const topo = html(`<header class="rede-topo" aria-label="Rede: contagem, visão e filtros">
    <div class="rede-linha-1"><h1 aria-live="polite"><span class="so-leitor">Rede: </span><span class="contagem"><small>Contando as pessoas</small></span></h1>
      <label class="rede-busca">${icone('busca')}<span class="so-leitor">Buscar por nome ou celular</span><input type="search" autocomplete="off" enterkeyhint="search" placeholder="Buscar por nome ou celular"></label>
      <div class="visoes" role="group" aria-label="Visão">${visoes.map((v) => `<button type="button" class="visao" data-visao="${v.chave}" aria-pressed="false">${esc(v.nome)}</button>`).join('')}</div>
      <div class="rede-fim">${veLista ? `<button type="button" class="bt sec" data-baixar>${icone('baixar')}<span class="txt">Baixar planilha</span></button>` : ''}</div></div>
    <div class="rede-filtros" role="group" aria-label="Filtros">${veLista ? toque('minha', 'Minha rede') : ''}${TOQUES.map((t) => toque(t.id, t.nome)).join('')}${vePedidos ? toque('pedidos', 'Pedidos de exclusão') : ''}
      <span class="toque-duplo" data-escolha="municipio"></span>${lider ? '' : '<span class="toque-duplo" data-escolha="regiao"></span>'}<button type="button" class="toque" data-mais aria-haspopup="dialog">Mais filtros</button>
      <span class="chips" aria-label="Outros filtros ativos"></span><button type="button" class="bt link" data-limpar hidden>Limpar filtros</button></div></header>`);
  const area = html('<div class="visao-area"></div>');
  const rede = html('<div class="rede"></div>');
  rede.append(topo, area);
  alvo.replaceChildren(rede);
  const $ = (s) => topo.querySelector(s);
  const campoBusca = $('.rede-busca input'), faixa = $('.rede-filtros');
  $('[data-toque="minha"]')?.toggleAttribute('hidden', !lider);
  seguirTopo(rede);

  const ajuda = () => {
    const [t, a] = st.pedidos ? ['Pedidos de exclusão', AJUDAS.pedidos] : st.visao === 'rede' ? ['Quem trouxe quem', AJUDAS.quemTrouxe] : st.visao === 'mapa' ? ['Mapa', AJUDAS.mapa]
      : st.filtro.chave === 'liderancas' ? ['Lideranças', AJUDAS.liderancas] : ['Lista de pessoas', AJUDAS.lista];
    $('.bt-ajuda')?.remove();
    $('.rede-fim').append(Ajuda(t, a));
  };
  const textoDoFiltro = (campo, valor) => rotulo(campo, valor, nomes);
  // o controle da visão: ligado, e o motivo quando ela não aceita o campo
  function pintar(b, nome, { ligado, porque, x = true }) {
    // filtro ligado continua tocável: é por ali que ele sai
    const trava = !ligado && !!porque;
    b.setAttribute('aria-pressed', String(!!ligado));
    b.setAttribute('aria-disabled', String(trava));
    b.innerHTML = `${esc(nome)}${ligado && x ? '<span class="x" aria-hidden="true">×</span>' : ''}${trava ? `<span class="porque">${esc(porque)}</span>` : ''}`;
  }

  function desenharTopo() {
    const { visao, filtro, pedidos } = st;
    topo.querySelectorAll('[data-visao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.visao === visao)));
    for (const t of TOQUES) pintar($(`[data-toque="${t.id}"]`), t.nome, { ligado: filtro[t.campo] === t.valor, porque: motivo(visao, t.campo, { ...filtro, [t.campo]: undefined }) });
    const minha = $('[data-toque="minha"]');
    if (minha && lider) { pintar(minha, 'Minha rede', { ligado: true, x: false }); minha.setAttribute('aria-disabled', 'true'); minha.append(html('<span class="porque">sempre ligado no seu perfil</span>')); }
    else if (minha) pintar(minha, 'Minha rede', { ligado: !!eu && filtro.sub_rede_de === eu, porque: motivo(visao, 'sub_rede_de') });
    if (vePedidos) pintar($('[data-toque="pedidos"]'), 'Pedidos de exclusão', { ligado: pedidos, porque: motivo(visao, 'pedidos') });
    for (const caixa of topo.querySelectorAll('[data-escolha]')) {
      const campo = caixa.dataset.escolha, valor = filtro[campo], nome = nomeDoCampo(campo);
      if (!caixa.firstChild) {
        caixa.append(html(`<button type="button" class="toque" data-abre-escolha="${campo}" aria-haspopup="dialog"></button>`), html(`<button type="button" class="tirar" data-tirar="${campo}"><span aria-hidden="true">×</span></button>`));
      }
      const [abre, tirar] = caixa.children;
      pintar(abre, valor ? textoDoFiltro(campo, valor) : nome, { ligado: !!valor, porque: motivo(visao, campo), x: false });
      caixa.classList.toggle('ligado', !!valor);
      tirar.hidden = !valor;
      tirar.setAttribute('aria-label', valor ? `Tirar o filtro ${textoDoFiltro(campo, valor)}` : '');
    }
    // o que está ligado e não tem controle próprio à vista vira etiqueta
    const comControle = (c, v) => c === 'texto' || (c === 'municipio') || (c === 'regiao' && !lider) || TOQUES.some((t) => t.campo === c && t.valor === v) || (c === 'sub_rede_de' && v === eu && !lider);
    const chips = $('.chips');
    const antes = chips.contains(document.activeElement);
    chips.replaceChildren(...Object.entries(filtro).filter(([c, v]) => !comControle(c, v)).map(([c, v]) => html(`<span class="chip">${esc(textoDoFiltro(c, v))}<button type="button" data-tirar="${c}" aria-label="Tirar o filtro ${esc(textoDoFiltro(c, v))}">×</button></span>`)));
    chips.hidden = !chips.children.length;
    $('[data-limpar]').hidden = !temFiltro(st);
    if (document.activeElement !== campoBusca) campoBusca.value = filtro.texto || '';
    // a busca que não vale fica desligada, a não ser que haja texto para apagar
    const semBusca = motivo(visao, 'texto');
    campoBusca.disabled = !!semBusca && !filtro.texto;
    campoBusca.placeholder = semBusca ? `Busca: ${semBusca}` : 'Buscar por nome ou celular';
    const baixar = $('[data-baixar]');
    if (baixar) { baixar.disabled = pedidos; baixar.querySelector('.txt').textContent = pedidos ? 'Pedidos não têm planilha' : 'Baixar planilha'; }
    ajuda();
    faixa.scrollLeft = 0; // os ligados ficam no começo da faixa
    if (antes) $('[data-mais]').focus();
  }

  // quem não vê nomes também não busca por nome: o total de 0 ou 1 diria se a pessoa está na rede
  function tirarBusca() {
    $('.rede-busca').hidden = true;
    if (st.filtro.texto) mudar(comFiltro(st, 'texto', ''), { trocarPasso: true });
  }

  /* ---------- contagem ---------- */
  let vezConta = 0;
  const conta = $('.contagem');
  const daRede = lider ? ' da sua rede' : '';
  function mostrarConta(n, total) {
    conta.removeAttribute('aria-busy');
    conta.innerHTML = st.pedidos ? `<span class="total" data-total="${n}">${fNum(n)}</span> <small>${n === 1 ? 'pedido aberto' : 'pedidos abertos'}</small>`
      : `<span class="total" data-total="${n}">${fNum(n)}</span> <small data-base="${total}">${temFiltro(st) ? `de ${esc(plural(total, 'pessoa', 'pessoas'))}${daRede}` : `${n === 1 ? 'pessoa' : 'pessoas'}${daRede}`}</small>`;
  }
  // quem só abre o Mapa não recebe a lista: a contagem sai do próprio mapa_dados
  const contarNoMapa = async (f) => { const r = await dados.mapa_dados(ctx.acesso, indicadorDoMapa(f)); return f.municipio ? r.municipios.find((m) => m.cod === f.municipio)?.valor || 0 : r.total; };
  const quantas = (f) => (veLista ? contar(ctx, f) : contarNoMapa(f));
  async function atualizarConta(daVisao) {
    const meu = ++vezConta;
    conta.setAttribute('aria-busy', 'true');
    try {
      // a Lista e a fila trazem o próprio total; as outras visões pedem a conta
      const [n, total] = await Promise.all([daVisao || (st.pedidos ? contarPedidos(ctx) : quantas(st.filtro)), st.pedidos ? 0 : temFiltro(st) ? quantas({}) : null]);
      if (meu === vezConta) mostrarConta(n, total ?? n);
    } catch (e) {
      if (meu !== vezConta) return;
      conta.removeAttribute('aria-busy');
      conta.innerHTML = '<small>A contagem não carregou.</small> <button type="button" class="bt link" data-recontar>Tentar de novo</button>';
      conta.querySelector('button').addEventListener('click', () => { esquecer(); viva = null; desenhar(); });
    }
  }

  /* ---------- visão ---------- */
  let pedido = 0, recusada = false, viva = null; // { chave, atualizar }: a visão desenhada que sabe se atualizar
  const chaveDaVisao = () => (st.visao === 'lista' && st.pedidos ? 'pedidos' : st.visao);
  const acoes = {
    ctx, veLista, nomes,
    mudar: (novo) => mudar({ ...st, ...novo }),
    ligar: (campo, valor) => mudar(comFiltro(st, campo, valor)),
    limpar: () => mudar({ ...st, filtro: {}, pedidos: false }),
    verRede: (id) => mudar({ ...st, visao: 'rede', pedidos: false, filtro: { sub_rede_de: id } }),
    mudou,
    // o total que veio na resposta da Lista ou da fila. filtro: o que ela pediu; resposta de filtro antigo não conta.
    chegou: (n, filtro) => {
      if (filtro) guardarConta(ctx, filtro, n); else guardarPedidos(ctx, n);
      if (filtro ? filtro !== st.filtro : !st.pedidos) return;
      if (espera) espera.ok(n); else atualizarConta(Promise.resolve(n));
      espera = null;
    },
    semNomes: tirarBusca,
    semTotal: (e) => { espera?.nao(e); espera = null; },
  };
  // a Lista e a fila trazem o próprio total: a contagem espera por elas, sem outra chamada
  let espera = null;
  function esperar(chave) {
    espera = null;
    if (!['lista', 'pedidos'].includes(chave)) { atualizarConta(); return; }
    atualizarConta(new Promise((ok, nao) => { espera = { ok, nao }; }));
  }
  async function desenhar() {
    const meu = ++pedido, chave = chaveDaVisao();
    esperar(chave);
    const ruins = naoAceitos(st.visao, st);
    if (ruins.length) { viva = null; area.replaceChildren(bloqueio(ruins)); return; }
    if (viva?.chave === chave) { await viva.atualizar(st); return; }
    viva = null;
    // cada pedido desenha numa caixa própria: a resposta atrasada de outra visão não aparece
    const caixa = html('<div class="visao-area"></div>');
    caixa.append(Estado.carregando(chave === 'mapa' ? 'cartoes' : 'lista'));
    area.replaceChildren(caixa);
    try {
      const montar = await VISOES[chave]();
      if (meu !== pedido) return;
      const atualizar = await montar(caixa, st, acoes);
      if (meu === pedido && atualizar) viva = { chave, atualizar };
    } catch (e) {
      if (e.codigo === 'sessao_invalida' || meu !== pedido) return;
      acoes.semTotal(e);
      if (chave === 'pedidos' && e.codigo === 'sem_permissao') { // o perfil criado chegou pelo endereço, e o banco não abre a fila para ele
        recusada = true;
        rede.replaceChildren(html('<h1>Rede</h1>'), Estado.semPermissao({ texto: e.message, acao: { rotulo: 'Voltar para Hoje', aoClicar: () => { location.hash = '#/hoje'; } } }));
        return;
      }
      caixa.replaceChildren(Estado.erro({ texto: e.message, tentar: desenhar }));
    }
  }
  // a visão não aceita um filtro ligado: diz qual, sem número que ignore o filtro
  function bloqueio(ruins) {
    const visao = visoes.find((v) => v.chave === st.visao).nome;
    const lista = ruins.map((c) => (c === 'pedidos' ? 'Pedidos de exclusão' : textoDoFiltro(c, st.filtro[c])));
    const el = Estado.vazio({ selo: visao, titulo: lista.length === 1 ? 'Esta visão ainda não aceita o filtro ligado' : 'Esta visão ainda não aceita os filtros ligados',
      texto: `${lista.join('. ')}. O número no alto continua certo para os filtros ligados.` });
    const caixa = html('<div class="acoes"></div>');
    const tirar = html(`<button type="button" class="bt">${lista.length === 1 ? 'Tirar este filtro' : 'Tirar estes filtros'}</button>`);
    tirar.addEventListener('click', () => mudar({ ...st, pedidos: st.pedidos && !ruins.includes('pedidos'), filtro: Object.fromEntries(Object.entries(st.filtro).filter(([c]) => !ruins.includes(c))) }));
    caixa.append(tirar);
    if (veLista) { const ver = html('<button type="button" class="bt sec">Ver na Lista</button>'); ver.addEventListener('click', () => mudar({ ...st, visao: 'lista' })); caixa.append(ver); }
    el.append(caixa);
    return el;
  }

  // nomes que só o banco sabe: cidade, região, pessoa, rede social
  async function buscarNomes() {
    const f = st.filtro, faltam = [];
    const pares = (campo, pedir) => { if (f[campo] && !nomes[campo][f[campo]]) faltam.push(pedir().then((l) => Object.assign(nomes[campo], Object.fromEntries(l)))); };
    pares('municipio', async () => {
      const l = await cidadesDaRede(ctx);
      if (l.some(([cod]) => cod === f.municipio)) return l;
      // cidade sem ninguém da rede: o nome vem da malha do estado
      const { carregarUf, ufDoCodigo } = await import('./geo.js');
      const g = await carregarUf(ufDoCodigo(f.municipio));
      return [[f.municipio, `${g.features.find((x) => x.id === f.municipio)?.properties.nome || f.municipio} - ${ufDoCodigo(f.municipio)}`]];
    });
    if (!lider) pares('regiao', async () => (await regioesDaRede(ctx)).map((r) => [r.id, r.nome]));
    pares('rede', async () => ((await dados.listas_cadastro()).redes || []).map((r) => [r.chave, r.nome]));
    pares('chave', async () => (await dados.metricas()).map((m) => [m.chave, m.rotulo]));
    for (const c of ['fonte', 'indicado_por', 'sub_rede_de']) pares(c, async () => [[f[c], (await dados.pessoa_abrir(ctx.acesso, f[c])).nome || 'pessoa escolhida']]);
    if (!faltam.length) return;
    await Promise.allSettled(faltam);
    if (st.filtro === f) desenharTopo();
  }

  // troca o estado: guarda 1 passo no endereço (ou troca o de agora, enquanto a pessoa digita) e redesenha
  function mudar(novo, { trocarPasso = false } = {}) {
    const soMunicipioNoMapa = st.visao === 'mapa' && novo.visao === 'mapa';
    st = novo;
    (trocarPasso ? ctx.mudarEndereco : ctx.novoEndereco)(escreverEstado(st));
    desenharTopo();
    buscarNomes();
    if (!soMunicipioNoMapa) window.scrollTo(0, 0);
    return desenhar();
  }
  // uma ação gravou: as contas guardadas não valem mais. A Lista à vista se recarrega sozinha; o resto, por aqui.
  // A ação com "Desfazer" grava segundos depois: a lista de onde ela saiu pode já não estar na tela.
  function mudou(listaRecarrega = false) {
    esquecer();
    if (!area.isConnected) return;
    if (listaRecarrega) { esperar('lista'); return; }
    viva = null;
    desenhar();
  }

  /* ---------- controles ---------- */
  topo.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.getAttribute('aria-disabled') === 'true') { anunciar(b.textContent); return; }
    const { visao, toque: id, tirar, abreEscolha: campo } = b.dataset;
    if (visao) { if (visao !== st.visao) mudar({ ...st, visao }); return; }
    if (tirar) { mudar(comFiltro(st, tirar, '')); $(`[data-abre-escolha="${tirar}"]`)?.focus(); return; }
    if (id === 'pedidos') { mudar(st.pedidos ? { ...st, pedidos: false } : { ...st, visao: 'lista', pedidos: true, filtro: {} }); return; }
    if (id === 'minha') { mudar(comFiltro(st, 'sub_rede_de', st.filtro.sub_rede_de === eu ? '' : eu)); return; }
    if (id) { const t = TOQUES.find((x) => x.id === id); mudar(comFiltro(st, t.campo, st.filtro[t.campo] === t.valor ? '' : t.valor)); return; }
    if (campo) {
      const cidade = campo === 'municipio';
      const valor = await escolherNaLista({ titulo: cidade ? 'Filtrar por cidade' : 'Filtrar por região', rotulo: cidade ? 'Cidade com pessoas na rede' : 'Região', atual: st.filtro[campo], origem: b,
        pedir: async () => { const l = cidade ? await cidadesDaRede(ctx) : (await regioesDaRede(ctx)).map((r) => [r.id, r.nome]); Object.assign(nomes[campo], Object.fromEntries(l)); return l; },
        vazio: cidade ? 'Ainda não há cidade com pessoas na rede.' : 'Nenhuma região ainda. Crie a primeira no Mapa, em Regiões.' });
      if (valor && valor !== st.filtro[campo]) mudar(comFiltro(st, campo, valor));
      return;
    }
    if ('mais' in b.dataset) {
      const { abrirMaisFiltros } = await import('./mais-filtros.js');
      abrirMaisFiltros({ st, nomes, origem: b, aplicar: (filtro) => mudar({ ...st, pedidos: false, filtro }) });
      return;
    }
    if ('limpar' in b.dataset) { mudar({ ...st, filtro: {}, pedidos: false }); $('[data-mais]').focus(); return; }
    if ('baixar' in b.dataset) baixar(b);
  });
  async function baixar(b) {
    b.disabled = true;
    const qual = st.filtro.chave === 'liderancas' ? 'liderancas' : 'pessoas';
    try {
      const [r, { baixarPessoas }] = await Promise.all([dados.planilha(ctx.acesso, qual, st.filtro), import('./planilha-pessoas.js')]);
      const linhas = r.linhas || [];
      baixarPessoas(linhas, qual);
      avisar(`Planilha baixada, com ${plural(linhas.length, 'pessoa', 'pessoas')}${temFiltro(st) ? ' e os filtros da tela' : ''}.`);
    } catch (e) { avisar(`Não foi possível baixar. ${e.message}`); } finally { b.disabled = st.pedidos; }
  }
  // a digitação inteira é 1 passo só do Voltar
  let relogio, digitando = false;
  const buscar = () => { clearTimeout(relogio); const texto = campoBusca.value.trim(); if (texto === (st.filtro.texto || '')) return; mudar(comFiltro(st, 'texto', texto), { trocarPasso: digitando }); digitando = true; };
  campoBusca.addEventListener('input', () => { clearTimeout(relogio); relogio = setTimeout(buscar, 250); });
  campoBusca.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } });
  campoBusca.addEventListener('blur', () => { buscar(); digitando = false; });

  // Regiões abre por cima do Mapa; o pedido sai do endereço depois de atendido
  async function abrirRegioes(como, origem = null) {
    const { janelaRegioes } = await import('./regioes.js');
    janelaRegioes({ ctx, origem, criar: como === 'criar', aoMudar: () => { nomes.regiao = {}; mudou(); buscarNomes(); } });
  }
  acoes.abrirRegioes = (origem) => abrirRegioes('1', origem);

  async function abrir(p) {
    st = lerEstado(p, visoes);
    // endereço com um nome: antes de contar, confere se o perfil pode buscar
    if (st.filtro.texto && veLista && await semNomes(ctx, [], true).catch(() => false)) st = comFiltro(st, 'texto', '');
    if (document.activeElement === campoBusca) campoBusca.value = st.filtro.texto || '';
    ctx.mudarEndereco(p.has('visao') || temFiltro(st) ? escreverEstado(st) : p);
    desenharTopo();
    buscarNomes();
    // Minha rede só existe para quem tem pessoa ligada: o banco diz quem é
    if (!lider && veLista && !eu) minhaPessoa(ctx).then((id) => { eu = id; if (id) { $('[data-toque="minha"]').hidden = false; desenharTopo(); } }, () => {});
    await desenhar();
    if (p.has('regioes') && atalhos.some((a) => a.chave === 'regioes')) abrirRegioes(p.get('regioes'));
  }
  await abrir(params);
  // Voltar, busca e link com a tela aberta
  return async (p) => { if (recusada || !permitido(p)) return false; clearTimeout(relogio); await abrir(p); return true; };
}
