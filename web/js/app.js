/* web/js/app.js
   Casca do app: até 4 destinos (Hoje, Rede, Convites, Gestão), a busca (Ctrl K), a conta no canto e a troca de tela com
   View Transitions, com queda para troca simples. O que cada acesso abre sai de rotas-app.js, pelos destinos que
   meus_acessos() manda. Endereço antigo abre o lugar novo.
   A candidatura aberta pela organização mostra a faixa "Você está em" com a volta. Cada tela chega só quando abre.
   Endereço: #/destino?filtros. A tela muda os filtros sem recarregar: mudarEndereco troca o endereço, novoEndereco guarda
   mais 1 passo para o Voltar do navegador. A tela que devolve uma função recebe os parâmetros novos e se atualiza. */
import dados, { aoTerminarSessao } from './dados.js';
import { $, esc, html, rolarAoAlto } from './util.js';
import { icone } from './componentes/icones.js';
import { Navegacao } from './componentes/navegacao.js';
import { Estado, faltaPermissao } from './componentes/estado.js';
import { acessosDaConta, escolherAcesso } from './componentes/escolha-acesso.js';
import { permissoesDe } from './permissoes.js';
import { TELAS, cascaDe, abre, paiDe, lugarNovo, endereco, acoesDe } from './rotas-app.js';
import { EXTRAS } from './extras.js';
import { abrirPartes, esquecerBilhete } from './a-mais.js';
import { fundoVivo, luzDoPonteiro, entrarSecoes, trocarTela } from './efeitos.js';
import { ligarServico, limparAparelho } from './servico.js';
import { voltarFechaJanela } from './componentes/instalar.js';
import { lugarDoToque } from './componentes/janela.js';
import { CHAVE_ACESSO, CHAVE_LIGAR, CHAVE_ORIGEM, NOME_PRODUTO } from './config.js';

// cada tela carrega o próprio arquivo na primeira vez; formato: o esqueleto enquanto chega
const modulo = (arquivo, nome) => async () => (await import(`./telas/${arquivo}.js`))[nome];
const ARQUIVOS = {
  hoje: { formato: 'inicio', abrir: modulo('inicio', 'telaHoje') },
  rede: { formato: 'lista', abrir: modulo('rede', 'telaRede') },
  convites: { formato: 'lista', abrir: (ctx) => (ctx.tipo === 'organizacao' ? modulo('organizacao', 'telaConvitesOrg')() : modulo('convites', 'telaConvites')()) },
  gestao: { formato: 'cartoes', abrir: modulo('gestao', 'telaGestao') },
  candidaturas: { formato: 'cartoes', abrir: modulo('organizacao', 'telaCandidaturas') },
  planilhas: { formato: 'lista', abrir: modulo('planilhas', 'telaPlanilhas') },
  equipe: { formato: 'lista', abrir: modulo('equipe', 'telaEquipe') },
  acessos: { formato: 'lista', abrir: modulo('equipe', 'telaEquipe') },
  perfis: { formato: 'cartoes', abrir: modulo('equipe', 'telaPerfis') },
  metas: { formato: 'cartoes', abrir: modulo('metas', 'telaMetas') },
  aliados: { formato: 'lista', abrir: modulo('aliados', 'telaAliados') },
  frente: { formato: 'cartoes', abrir: modulo('ajustes', 'telaFrente') },
  simular: { formato: 'cartoes', abrir: modulo('simular', 'telaSimular') },
  historico: { formato: 'lista', abrir: modulo('historico', 'telaHistorico') },
  ajustes: { formato: 'cartoes', abrir: modulo('ajustes', 'telaAjustes') },
  marca: { formato: 'cartoes', abrir: modulo('organizacao', 'telaMarca') },
  organizacoes: { formato: 'inicio', abrir: modulo('plataforma', 'telaOrganizacoes') },
  plataforma_admins: { formato: 'lista', abrir: modulo('plataforma', 'telaAdministradores') },
  plataforma_acessos: { formato: 'lista', abrir: modulo('plataforma', 'telaAcessosPlataforma') },
  plataforma_historico: { formato: 'lista', abrir: modulo('plataforma', 'telaHistoricoPlataforma') },
};
// a casca do app: o que fica na barra e onde. O que a pessoa pode fazer sai de permissoes.js
const tipoDe = (a) => (a.tipo === 'plataforma' ? 'plataforma' : a.tipo === 'organizacao' ? 'organizacao' : a.perfil_tipo === 'lideranca' ? 'lideranca' : 'total');
const lerRota = () => {
  const [caminho, busca = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return lugarNovo(caminho, new URLSearchParams(busca));
};

const conteudo = $('#conteudo');
let estado = null;
let rotaAtual = '';
let vez = 0; // cada troca de tela tem um número, para a de antes parar no meio
let acaoPendente = null; // ação da busca que espera a tela abrir
let telaViva = null; // função da tela aberta que recebe um endereço novo dela mesma

const mostrar = (montar) => trocarTela(conteudo, () => { conteudo.replaceChildren(montar()); });

// cada visita à tela tem a própria caixa: a resposta atrasada da tela de antes escreve numa caixa que já saiu
const novaTela = (...filhos) => { const t = html('<div class="tela"></div>'); t.append(...filhos); return t; };
// chave: a tela pedida. O texto diz por que a tela não abre e a quem pedir.
const semPermissao = (nome, chave = '') => {
  const { inicial, negadas } = estado.casca;
  const texto = negadas.includes(chave) ? `O seu perfil tem ${nome}, mas só o perfil Acesso total abre este assunto. Peça a quem coordena a campanha para trocar o seu perfil por Acesso total.`
    : inicial ? undefined : 'Peça o acesso a quem coordena a campanha.';
  return [html(`<h1>${esc(nome)}</h1>`), Estado.semPermissao({ oQue: inicial ? `a tela ${nome}` : 'nenhuma tela', texto, acao: inicial ? { rotulo: `Voltar para ${TELAS[inicial].nome}`, aoClicar: () => { location.hash = `#/${inicial}`; } } : null })];
};

// "Voltar para Gestão": fica fora do conteúdo, que cada tela redesenha
function mostrarVolta(chave) {
  const pai = paiDe(estado.casca, chave);
  const volta = $('#volta');
  volta.hidden = !pai || pai === chave || !abre(estado.casca, pai);
  if (!volta.hidden) volta.innerHTML = `<a href="#/${pai}">${icone('ramo')}Voltar para ${esc(TELAS[pai].nome)}</a>`;
}

async function irPara({ chave, params }, focar = true) {
  const { casca, ctx, nav } = estado;
  if (!casca.inicial) { conteudo.replaceChildren(novaTela(...semPermissao(NOME_PRODUTO))); return; } // perfil sem nenhuma tela
  if (!(chave in TELAS)) { location.replace(`#/${casca.inicial}`); return; }
  // endereço antigo: o lugar novo entra no lugar dele, sem passo a mais no Voltar do navegador
  const novo = endereco({ chave, params });
  if (location.hash !== novo) history.replaceState(null, '', novo);
  const minha = ++vez;
  telaViva = null;
  rotaAtual = chave;
  nav.marcar(paiDe(casca, chave));
  mostrarVolta(chave);
  document.querySelector('.app > .barra-acao')?.remove(); // a seleção era da lista que saiu
  const { nome } = TELAS[chave];
  document.title = `${nome} | ${NOME_PRODUTO}`;
  if (!abre(casca, chave)) {
    await mostrar(() => novaTela(...semPermissao(nome, chave)));
  } else {
    const { formato, abrir } = EXTRAS.arquivos[chave] || ARQUIVOS[chave];
    const alvo = novaTela(Estado.carregando(formato));
    await mostrar(() => alvo);
    const tentar = async () => {
      try {
        const montar = await abrir(ctx);
        if (vez !== minha) return;
        const viva = await montar(alvo, ctx, params);
        if (vez !== minha) return;
        telaViva = typeof viva === 'function' ? viva : null;
        entrarSecoes(alvo);
      } catch (e) {
        if (vez !== minha || e.codigo === 'sessao_invalida' || e.codigo === 'sem_login') return;
        if (faltaPermissao(e)) { alvo.replaceChildren(...semPermissao(nome, chave)); return; }
        alvo.replaceChildren(html(`<h1>${esc(nome)}</h1>`), Estado.falha(e, () => { alvo.replaceChildren(Estado.carregando(formato)); tentar(); }, `a tela ${nome}`));
      }
    };
    await tentar();
  }
  if (vez !== minha) return;
  if (focar) conteudo.focus({ preventScroll: true });
  rolarAoAlto();
  acionar();
}

// ação escolhida na busca: aciona o botão que a tela já tem
function acionar() {
  const botao = acaoPendente && conteudo.querySelector(`[data-acao="${acaoPendente}"]`);
  acaoPendente = null;
  botao?.click();
}
function irPelaBusca({ tela, visao, params: fixos, botao = null }, params = {}) {
  acaoPendente = botao;
  const novo = endereco({ chave: tela, params: new URLSearchParams({ ...(visao ? { visao } : {}), ...fixos, ...params }) });
  if (location.hash === novo) acionar(); else location.hash = novo;
}

async function sair() {
  await dados.sair();
  esquecerBilhete();
  await limparAparelho();
  location.href = 'entrar.html';
}

function trocarPara(acesso, rota = '') {
  sessionStorage.setItem(CHAVE_ACESSO, acesso);
  sessionStorage.removeItem(CHAVE_ORIGEM);
  location.href = `app.html${rota}`;
  if (rota) location.reload();
}

// candidatura aberta pela organização: a faixa fica junto do topo e leva de volta à organização
function faixaOrganizacao(escolhido, diretos) {
  const origem = diretos.find((a) => a.acesso === sessionStorage.getItem(CHAVE_ORIGEM))
    || diretos.find((a) => a.organizacao_id === escolhido.via_organizacao);
  const nomeOrg = escolhido.organizacao || origem?.nome || 'organização';
  const faixa = html(`<div class="faixa-via" role="region" aria-label="Candidatura aberta pela organização"><p>Você está em <b>${esc(escolhido.nome)}</b>, pela organização <b>${esc(nomeOrg)}</b>.</p></div>`);
  if (origem) {
    const b = html('<button type="button" class="bt sec">Voltar à organização</button>');
    b.addEventListener('click', () => trocarPara(origem.acesso, '#/candidaturas'));
    faixa.append(b);
  }
  return faixa;
}

// computador: nome comum cabe em até 2 linhas dentro do topo, ou em 1 embaixo dele. O que passa disso fica em 1 linha, com
// reticências em cada nome; o texto inteiro fica no título e no leitor de tela
function encolherFaixa(p, noTopo) {
  const computador = matchMedia('(min-width: 1366px)');
  new ResizeObserver(() => {
    p.classList.remove('uma-linha');
    const longa = computador.matches && p.offsetHeight > parseFloat(getComputedStyle(p).lineHeight) * (noTopo.matches ? 2.5 : 1.5);
    p.classList.toggle('uma-linha', longa);
    if (longa) p.title = p.textContent; else p.removeAttribute('title');
  }).observe(p);
}

// o que a busca oferece: telas e visões da casca, ações do perfil e as ações da conta
function itensDaBusca(casca, ctx, daConta) {
  const telas = [...casca.barra, ...casca.gestao, ...casca.soltas].flatMap((k) => {
    const t = TELAS[k];
    const item = { grupo: 'Telas', nome: t.nome, detalhe: casca.gestao.includes(k) ? 'Gestão' : '', icone: t.icone || k, palavras: t.palavras, executar: (fechar) => { fechar(); irPelaBusca({ tela: k }); } };
    return k === 'rede' ? [item, ...[...casca.visoes, ...casca.atalhos].map((v) => ({ grupo: 'Telas', nome: v.nome, detalhe: 'Rede', icone: v.chave === 'mapa' || v.chave === 'regioes' ? 'mapa' : 'rede', palavras: 'pessoas', executar: (fechar) => { fechar(); irPelaBusca({ tela: 'rede', visao: v.chave, params: v.params }); } }))] : [item];
  });
  const acoes = acoesDe(casca, ctx.tipo, ctx.pode).map((a) => ({ grupo: 'Ações', nome: a.nome, detalhe: '', icone: a.icone || TELAS[a.tela].icone || a.tela, palavras: a.palavras, executar: (fechar) => { fechar(); irPelaBusca(a); } }));
  return [...telas, ...acoes, ...daConta];
}

async function iniciar() {
  // sessão que termina no meio do uso volta para a entrada com o aviso
  aoTerminarSessao(async (codigo) => {
    // senha inicial ainda não trocada: abre a troca; sessão terminada: volta à entrada com o aviso
    if (codigo === 'trocar_senha') { location.replace('entrar.html?trocar=1'); return; }
    esquecerBilhete();
    await limparAparelho();
    location.replace('entrar.html?sessao=terminou');
  });
  if (!dados.temSessao()) { location.replace('entrar.html'); return; }
  conteudo.replaceChildren(Estado.carregando('inicio'));
  // o arquivo da tela do endereço vem junto com a conta; se falhar, irPara pede de novo e mostra o erro
  const pedida = lerRota().chave;
  if (pedida !== 'convites') ARQUIVOS[pedida]?.abrir().catch(() => {});
  if (pedida === 'rede') import('./telas/rede-dados.js').then((m) => m.metricas()).catch(() => {});
  let conta, todos;
  try {
    // as 2 juntas. Senha inicial ainda não trocada: ou a conta diz, ou o banco recusa os acessos e aoTerminarSessao leva à troca
    [conta, todos] = await Promise.all([dados.conta_minha(), dados.meus_acessos()]);
    if (conta.trocar_senha) { location.replace('entrar.html?trocar=1'); return; }
  } catch (e) {
    if (['sessao_invalida', 'sem_login', 'trocar_senha'].includes(e.codigo)) return;
    conteudo.replaceChildren(Estado.falha(e, iniciar, 'a sua conta'));
    return;
  }
  // os acessos que a pessoa escolhe; a candidatura aberta pela organização também vale aqui
  const diretos = acessosDaConta(conta, todos);
  if (!diretos.length) { await sair(); return; }
  const guardado = sessionStorage.getItem(CHAVE_ACESSO);
  const escolhido = [...diretos, ...todos].find((a) => a.acesso === guardado) || (diretos.length === 1 ? diretos[0] : null);
  if (!escolhido) { location.replace('entrar.html?escolher=1'); return; }

  const tipo = tipoDe(escolhido);
  const pode = permissoesDe(escolhido);
  // as partes que só este acesso tem chegam antes da casca; sem elas, nenhuma tela diz que existem
  if (pode.mais) {
    try { (await abrirPartes(escolhido.acesso)).ligar(); } catch (e) { conteudo.replaceChildren(Estado.falha(e, () => location.reload(), 'as telas do seu perfil')); return; }
  }
  const casca = cascaDe(tipo, escolhido.destinos, pode);
  const ctx = { acesso: escolhido.acesso, tipo, casca, pode, campanha_id: escolhido.campanha_id || null, organizacao_id: escolhido.organizacao_id || null,
    perfil: escolhido.perfil, destinos: escolhido.destinos, nome: escolhido.nome,
    // nome da organização só para quem é membro dela (meus_acessos); com "nada", a candidatura não recebe
    organizacao: escolhido.organizacao || null,
    // a tela troca os filtros do endereço sem recarregar
    mudarEndereco: (params) => history.replaceState(null, '', endereco({ chave: rotaAtual, params })),
    novoEndereco: (params) => { const novo = endereco({ chave: rotaAtual, params }); if (novo !== location.hash) history.pushState(null, '', novo); } };

  // a conta no canto: Minha conta, tema, Trocar de acesso e Sair, na mesma janela
  const trocarAcesso = (origem = null) => escolherAcesso({ acessos: diretos, atual: escolhido.via_organizacao ? null : escolhido.acesso, origem, aoEscolher: (a) => trocarPara(a.acesso) });
  const telaConta = () => import('./telas/conta.js');
  const daConta = { conta, escolhido, aoMudarNome: (nome) => { conta.nome = nome; nav.nomear(nome); }, trocarAcesso: diretos.length > 1 ? trocarAcesso : null, sair };
  const abrirConta = async (origem) => (await telaConta()).abrirConta({ ...daConta, origem });

  const vePessoas = casca.visoes.some((v) => v.chave === 'lista');
  // 1 busca por vez: com ela aberta, ou com os arquivos dela a caminho, outro pedido só devolve o foco ao campo. A conferência vem
  // antes da espera: depois dela, a pessoa pode ter fechado a 1ª, e a 2ª abriria por cima da tela nova
  let buscaACaminho = false;
  const buscar = async (origem = null) => {
    const campo = $('#busca-tudo');
    if (campo || buscaACaminho) { campo?.focus(); return; }
    buscaACaminho = true;
    let abrirBusca, acoesDaConta;
    try { [{ abrirBusca }, { acoesDaConta }] = await Promise.all([import('./componentes/busca.js'), telaConta()]); } finally { buscaACaminho = false; }
    abrirBusca({
      origem, itens: itensDaBusca(casca, ctx, acoesDaConta(daConta)),
      buscarPessoas: vePessoas ? async (q) => {
        if (!pode.verDados) return { total: 0, linhas: [], aviso: 'O seu perfil não vê nomes, então não busca pessoas.' };
        const r = await dados.pessoas_listar(ctx.acesso, { texto: q }, 1);
        return { total: r.total, linhas: r.linhas.slice(0, 8).map((p) => ({ id: p.id, nome: p.nome || 'Pessoa', detalhe: `${p.municipio} - ${p.uf}` })) };
      } : null,
      aoAbrirPessoa: async (p) => { const naBusca = lugarDoToque(), { abrirFicha } = await import('./telas/ficha.js'); if (naBusca()) abrirFicha({ ctx, id: p.id, voltar: 'Voltar à busca' }); },
      aoVerTodas: (q) => irPelaBusca({ tela: 'rede', visao: 'lista' }, { busca: q }),
      cidades: casca.visoes.length ? async () => (await import('./telas/rede-dados.js')).cidadesDaRede(ctx) : null,
      aoAbrirCidade: (cod) => irPelaBusca({ tela: 'rede', visao: casca.visoes[0].chave }, { cidade: cod }),
    });
  };

  const nav = Navegacao({ destinos: casca.barra.map((k) => ({ chave: k, ...TELAS[k] })),
    contexto: { onde: escolhido.nome, nome: conta.nome, perfil: escolhido.perfil, busca: vePessoas && pode.verDados ? 'Buscar pessoa, cidade ou tela' : 'Buscar tela ou ação' }, aoBuscar: buscar, aoConta: abrirConta });
  const via = escolhido.via_organizacao ? faixaOrganizacao(escolhido, diretos) : null;
  $('#topo').replaceChildren(nav.topo);
  if (via) {
    // de 1366 a 1919 px, e na janela baixa mais larga que isso, dentro do topo; nas outras, embaixo dele
    const comum = matchMedia('(min-width: 1366px) and (max-width: 1919.98px), (min-width: 1920px) and (max-height: 899.98px)');
    const lugarDaFaixa = () => { if (comum.matches) nav.topo.querySelector('.topo-lado').before(via); else $('#topo').append(via); };
    comum.addEventListener('change', lugarDaFaixa);
    lugarDaFaixa();
    encolherFaixa(via.querySelector('p'), comum);
  }
  $('#app').append(nav.barra);
  document.documentElement.dataset.perfil = tipo;
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); buscar(); }
  });

  estado = { casca, ctx, nav };
  const ligar = sessionStorage.getItem(CHAVE_LIGAR);
  sessionStorage.removeItem(CHAVE_LIGAR);
  if (ligar && abre(casca, 'frente')) history.replaceState(null, '', endereco({ chave: 'frente', params: new URLSearchParams({ convite: ligar }) }));
  window.addEventListener('hashchange', async () => {
    const rota = lerRota();
    // a mesma tela com outros filtros (Voltar, busca, link): ela se atualiza no lugar
    if (telaViva && rota.chave === rotaAtual && await telaViva(rota.params)) { acionar(); return; }
    irPara(rota);
  });
  // atalho do ícone (manifest.webmanifest): ?acao= aciona o botão com esse data-acao, 1 vez só
  const doAtalho = new URLSearchParams(location.search).get('acao');
  if (/^[a-z-]+$/.test(doAtalho || '')) { acaoPendente = doAtalho; history.replaceState(null, '', location.pathname + location.hash); }
  if (casca.inicial && (!location.hash || location.hash === '#/')) history.replaceState(null, '', `#/${casca.inicial}`);
  await irPara(lerRota(), false);
}
// tela larga: o conteúdo curto cresce até ocupar a altura. O arquivo só chega quando a janela tem 1366 px ou mais
const larga = matchMedia('(min-width: 1366px)');
const ligarEncher = () => { if (larga.matches) { larga.removeEventListener('change', ligarEncher); import('./componentes/encher.js').then((m) => m.encher(conteudo)).catch(() => larga.addEventListener('change', ligarEncher)); } };
larga.addEventListener('change', ligarEncher);
ligarEncher();
fundoVivo();
luzDoPonteiro();
voltarFechaJanela();
ligarServico();
iniciar();
