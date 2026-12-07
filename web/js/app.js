/* web/js/app.js
   Casca do app: navegação por perfil (PROJETO.md, seção 4), troca de tela com View Transitions
   e queda para troca simples. Liderança: Início, Minha rede, Convites, Mais.
   Acesso total: Início, Pessoas, Mapa, Convites, Mais. Organização: Candidaturas, Convites, Mais.
   Plataforma: Organizações, Acessos, Histórico. A permissão de cada destino vem de meus_acessos().
   A candidatura aberta pela organização mostra a faixa "Você está em" com a volta. Cada tela chega só quando a pessoa abre.
   Minha conta abre pelo nome da pessoa no topo e no menu; o nome novo aparece sem recarregar.
   Endereço: #/destino?filtros. A tela muda os filtros com replaceState, sem recarregar. */
import dados, { aoTerminarSessao } from './dados.js';
import { $, esc, html, semMovimento } from './util.js';
import { marcaHtml, botaoTema } from './componentes/tema.js';
import { Navegacao } from './componentes/navegacao.js';
import { Estado } from './componentes/estado.js';
import { CHAVE_ACESSO, DESTINOS_PLATAFORMA, acessosDaConta, escolherAcesso } from './componentes/escolha-acesso.js';

const CHAVE_ORIGEM = 'multiplica.origem';

const DESTINOS = {
  inicio: { nome: 'Início' },
  minha_rede: { nome: 'Minha rede' },
  pessoas: { nome: 'Pessoas' },
  mapa: { nome: 'Mapa' },
  convites: { nome: 'Convites' },
  candidaturas: { nome: 'Candidaturas' },
  planilhas: { nome: 'Planilhas' },
  equipe: { nome: 'Equipe' },
  gastos: { nome: 'Gastos' },
  simular: { nome: 'Simular votos' },
  historico: { nome: 'Histórico' },
  ajustes: { nome: 'Ajustes' },
  acessos: { nome: 'Acessos' },
  marca: { nome: 'Marca' },
  organizacoes: { nome: 'Organizações', icone: 'candidaturas' },
  plataforma_acessos: { nome: 'Acessos', icone: 'acessos' },
  plataforma_historico: { nome: 'Histórico', icone: 'historico' },
};
const CASCA = {
  lideranca: { destinos: ['inicio', 'minha_rede', 'convites'], mais: ['planilhas'], inicial: 'inicio' },
  total: { destinos: ['inicio', 'pessoas', 'mapa', 'convites'], mais: ['equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes'], inicial: 'inicio' },
  organizacao: { destinos: ['candidaturas', 'convites'], mais: ['acessos', 'marca', 'historico'], inicial: 'candidaturas' },
  plataforma: { destinos: DESTINOS_PLATAFORMA, mais: [], inicial: 'organizacoes' },
};
// cada tela carrega o próprio arquivo na primeira vez
const modulo = (arquivo, nome) => async () => (await import(`./telas/${arquivo}.js`))[nome];
const TELAS = {
  inicio: { formato: 'inicio', abrir: async (ctx) => { const m = await import('./telas/inicio.js'); return ctx.tipo === 'lideranca' ? m.inicioLideranca : m.inicioTotal; } },
  candidaturas: { formato: 'cartoes', abrir: modulo('organizacao', 'telaCandidaturas') },
  pessoas: { formato: 'lista', abrir: modulo('pessoas', 'telaPessoas') },
  minha_rede: { formato: 'lista', abrir: modulo('pessoas', 'telaPessoas') },
  mapa: { formato: 'cartoes', abrir: modulo('mapa', 'telaMapa') },
  convites: { formato: 'lista', abrir: (ctx) => (ctx.tipo === 'organizacao' ? modulo('organizacao', 'telaConvitesOrg')() : modulo('convites', 'telaConvites')()) },
  planilhas: { formato: 'lista', abrir: modulo('planilhas', 'telaPlanilhas') },
  equipe: { formato: 'lista', abrir: modulo('equipe', 'telaEquipe') },
  acessos: { formato: 'lista', abrir: modulo('equipe', 'telaEquipe') },
  gastos: { formato: 'inicio', abrir: modulo('gastos', 'telaGastos') },
  simular: { formato: 'cartoes', abrir: modulo('simular', 'telaSimular') },
  historico: { formato: 'lista', abrir: modulo('historico', 'telaHistorico') },
  ajustes: { formato: 'cartoes', abrir: modulo('ajustes', 'telaAjustes') },
  marca: { formato: 'cartoes', abrir: modulo('organizacao', 'telaMarca') },
  organizacoes: { formato: 'inicio', abrir: modulo('plataforma', 'telaOrganizacoes') },
  plataforma_acessos: { formato: 'lista', abrir: modulo('plataforma', 'telaAcessosPlataforma') },
  plataforma_historico: { formato: 'lista', abrir: modulo('plataforma', 'telaHistoricoPlataforma') },
};
const tipoDe = (a) => (a.tipo === 'plataforma' ? 'plataforma' : a.tipo === 'organizacao' ? 'organizacao' : a.perfil_tipo === 'lideranca' ? 'lideranca' : 'total');
const lerRota = () => {
  const [caminho, busca = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { chave: caminho, params: new URLSearchParams(busca) };
};

const conteudo = $('#conteudo');
let estado = null;
let rotaAtual = '';

function mostrar(montar) {
  const fazer = () => { conteudo.replaceChildren(...[].concat(montar())); };
  if (document.startViewTransition && !semMovimento()) return document.startViewTransition(fazer).updateCallbackDone;
  fazer();
  return Promise.resolve();
}

const voltar = (casca) => ({ rotulo: `Voltar para ${DESTINOS[casca.inicial].nome}`, aoClicar: () => { location.hash = `#/${casca.inicial}`; } });

async function irPara({ chave, params }, focar = true) {
  const { casca, acesso, ctx, nav } = estado;
  if (!(chave in DESTINOS)) { location.replace(`#/${casca.inicial}`); return; }
  rotaAtual = chave;
  nav.marcar(chave);
  const d = DESTINOS[chave];
  document.title = `${d.nome} | Multiplica`;
  const permitido = acesso.destinos.includes(chave) && (casca.destinos.includes(chave) || casca.mais.includes(chave));
  const tela = TELAS[chave];
  if (!permitido) {
    await mostrar(() => [html(`<h1>${esc(d.nome)}</h1>`), Estado.semPermissao({ acao: voltar(casca) })]);
  } else {
    await mostrar(() => Estado.carregando(tela.formato));
    const tentar = async () => {
      try {
        const montar = await tela.abrir(ctx);
        if (rotaAtual !== chave) return;
        await montar(conteudo, { ...ctx, destino: chave }, params);
      } catch (e) {
        if (rotaAtual !== chave || e.codigo === 'sessao_invalida' || e.codigo === 'sem_login') return;
        if (e.codigo === 'sem_permissao') { conteudo.replaceChildren(html(`<h1>${esc(d.nome)}</h1>`), Estado.semPermissao({ acao: voltar(casca) })); return; }
        conteudo.replaceChildren(html(`<h1>${esc(d.nome)}</h1>`), Estado.erro({ texto: e.message, tentar: () => { conteudo.replaceChildren(Estado.carregando(tela.formato)); tentar(); } }));
      }
    };
    await tentar();
  }
  if (focar) conteudo.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

async function sair() {
  await dados.sair();
  sessionStorage.removeItem(CHAVE_ACESSO);
  sessionStorage.removeItem(CHAVE_ORIGEM);
  location.href = 'entrar.html';
}

function trocarPara(acesso, rota = '') {
  sessionStorage.setItem(CHAVE_ACESSO, acesso);
  sessionStorage.removeItem(CHAVE_ORIGEM);
  location.href = `app.html${rota}`;
  if (rota) location.reload();
}

// candidatura aberta pela organização: a faixa fica fixa no alto e leva de volta à organização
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
  $('#conteudo').before(faixa);
}

async function iniciar() {
  // sessão que termina no meio do uso volta para a entrada com o aviso
  aoTerminarSessao((codigo) => {
    // senha inicial ainda não trocada: abre a troca; sessão terminada: volta à entrada com o aviso
    if (codigo === 'trocar_senha') { location.replace('entrar.html?trocar=1'); return; }
    sessionStorage.removeItem(CHAVE_ACESSO); location.replace('entrar.html?sessao=terminou');
  });
  if (!dados.temSessao()) { location.replace('entrar.html'); return; }
  conteudo.replaceChildren(Estado.carregando('inicio'));
  let conta, todos;
  try {
    conta = await dados.conta_minha();
    if (conta.trocar_senha) { location.replace('entrar.html?trocar=1'); return; }
    todos = await dados.meus_acessos();
  } catch (e) {
    if (e.codigo === 'sessao_invalida' || e.codigo === 'sem_login') return;
    conteudo.replaceChildren(Estado.erro({ texto: e.message, tentar: iniciar }));
    return;
  }
  // os acessos que a pessoa escolhe; a candidatura aberta pela organização também vale aqui
  const diretos = acessosDaConta(conta, todos);
  if (!diretos.length) { await sair(); return; }
  const guardado = sessionStorage.getItem(CHAVE_ACESSO);
  const escolhido = [...diretos, ...todos].find((a) => a.acesso === guardado) || (diretos.length === 1 ? diretos[0] : null);
  if (!escolhido) { location.replace('entrar.html?escolher=1'); return; }

  const tipo = tipoDe(escolhido);
  const casca = CASCA[tipo];
  const ctx = { acesso: escolhido.acesso, tipo, campanha_id: escolhido.campanha_id || null, organizacao_id: escolhido.organizacao_id || null,
    perfil: escolhido.perfil, perfilTipo: escolhido.perfil_tipo || null, destinos: escolhido.destinos, nome: escolhido.nome,
    // nome da organização só para quem é membro dela (meus_acessos); com "nada", a candidatura não recebe
    organizacao: escolhido.organizacao || null,
    // a tela troca os filtros do endereço sem recarregar
    mudarEndereco: (params) => { const q = params.toString(); history.replaceState(null, '', `#/${rotaAtual}${q ? '?' + q : ''}`); } };
  // Marca vale para o Partido e para a Frente (D21); o resumo da organização já serve à tela Candidaturas
  const destinos = escolhido.destinos;
  if (tipo === 'organizacao') {
    try {
      let resumo = await dados.organizacao_resumo(escolhido.acesso);
      ctx.tomarResumo = () => { const r = resumo; resumo = null; return r; };
    } catch { /* a tela Candidaturas pede de novo e mostra o erro */ }
  }
  const acesso = escolhido;
  const item = (k) => ({ chave: k, ...DESTINOS[k] });
  const mais = casca.mais.filter((k) => destinos.includes(k)).map(item);
  // Minha conta: o nome novo troca o texto do topo e do menu, sem recarregar
  const mudarNome = (nome) => { conta.nome = nome; document.querySelectorAll('[data-nome-conta]').forEach((el) => { el.textContent = nome; }); sufixo(); };
  // o topo não repete o perfil quando a conta tem o mesmo nome dele
  const sufixo = () => { const el = document.querySelector('#topo [data-perfil-topo]'); if (el) el.hidden = conta.nome === escolhido.perfil; };
  const abrirConta = async (origem) => (await import('./telas/conta.js')).abrirMinhaConta({ conta, origem, aoMudarNome: mudarNome });
  mais.push({ nome: 'Minha conta', icone: 'conta', aoClicar: (e) => abrirConta(e.currentTarget) });
  mais.push({ criar: (classe) => botaoTema(classe) });
  if (diretos.length > 1) mais.push({ nome: 'Trocar de acesso', icone: 'trocar', aoClicar: () => escolherAcesso({ acessos: diretos, atual: escolhido.via_organizacao ? null : escolhido.acesso, aoEscolher: (a) => trocarPara(a.acesso) }) });
  mais.push({ nome: 'Sair', icone: 'sair', aoClicar: sair });

  const detalhe = tipo === 'plataforma' ? 'Administração da plataforma' : tipo === 'organizacao' ? `${escolhido.perfil}. Organização` : `${escolhido.perfil}. ${escolhido.cargo || 'Candidatura'}`;
  const contexto = { nome: escolhido.nome, detalhe, conta: { nome: conta.nome, aoClicar: abrirConta } };
  const nav = Navegacao({ destinos: casca.destinos.filter((k) => destinos.includes(k)).map(item), mais, contexto });
  $('#app').prepend(nav.menu);
  document.body.append(nav.barra);
  $('#topo').innerHTML = `${marcaHtml('#/')}<button type="button" class="contexto" aria-haspopup="dialog" title="Minha conta"><b>${esc(contexto.nome)}</b><span><span data-nome-conta>${esc(conta.nome)}</span><span data-perfil-topo>. ${esc(escolhido.perfil)}</span></span></button>`;
  sufixo();
  $('#topo .contexto').addEventListener('click', (e) => abrirConta(e.currentTarget));
  document.documentElement.dataset.perfil = tipo;
  if (escolhido.via_organizacao) faixaOrganizacao(escolhido, diretos);

  estado = { casca, acesso, ctx, nav };
  window.addEventListener('hashchange', () => irPara(lerRota()));
  if (!location.hash || location.hash === '#/') history.replaceState(null, '', `#/${casca.inicial}`);
  await irPara(lerRota(), false);
}
iniciar();
