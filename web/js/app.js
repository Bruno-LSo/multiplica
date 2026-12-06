/* web/js/app.js
   Casca do app: navegação por perfil (PROJETO.md, seção 4), troca de tela com View Transitions
   e queda para troca simples. Liderança: Início, Minha rede, Convites, Mais.
   Acesso total: Início, Pessoas, Mapa, Convites, Mais. Organização: Candidaturas, Convites, Mais.
   A permissão de cada destino vem de meus_acessos(). As telas grandes chegam só quando a pessoa abre.
   Endereço: #/destino?filtros. A tela muda os filtros com replaceState, sem recarregar. */
import dados, { aoTerminarSessao } from './dados.js';
import { $, esc, html, semMovimento } from './util.js';
import { marcaHtml, botaoTema } from './componentes/tema.js';
import { Navegacao } from './componentes/navegacao.js';
import { Estado } from './componentes/estado.js';

const CHAVE_ACESSO = 'multiplica.acesso';
const DESTINOS = {
  inicio: { nome: 'Início' },
  minha_rede: { nome: 'Minha rede' },
  pessoas: { nome: 'Pessoas' },
  mapa: { nome: 'Mapa' },
  convites: { nome: 'Convites' },
  candidaturas: { nome: 'Candidaturas' },
  planilhas: { nome: 'Planilhas', texto: 'Aqui ficam as planilhas que o seu perfil pode baixar.' },
  equipe: { nome: 'Equipe', texto: 'Aqui ficam os acessos da equipe e os perfis.' },
  gastos: { nome: 'Gastos', texto: 'Aqui ficam os gastos e os pagamentos da campanha.' },
  simular: { nome: 'Simular votos', texto: 'Aqui fica a conta de votos com alianças e metas.' },
  historico: { nome: 'Histórico', texto: 'Aqui fica o registro de quem fez o quê e quando.' },
  ajustes: { nome: 'Ajustes', texto: 'Aqui ficam os dados da candidatura, a meta e os campos do cadastro.' },
  acessos: { nome: 'Acessos', texto: 'Aqui ficam os acessos da organização e o primeiro acesso de cada candidatura.' },
  marca: { nome: 'Marca', texto: 'Aqui a Frente escolhe o que aparece no convite: a marca, o nome do responsável ou nada.' },
};
const CASCA = {
  lideranca: { destinos: ['inicio', 'minha_rede', 'convites'], mais: ['planilhas'], inicial: 'inicio' },
  total: { destinos: ['inicio', 'pessoas', 'mapa', 'convites'], mais: ['equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes'], inicial: 'inicio' },
  organizacao: { destinos: ['candidaturas', 'convites'], mais: ['acessos', 'marca', 'historico'], inicial: 'candidaturas' },
};
// telas prontas nesta etapa: cada uma carrega o próprio arquivo na primeira vez
const TELAS = {
  inicio: { formato: 'inicio', abrir: async (ctx) => { const m = await import('./telas/inicio.js'); return ctx.tipo === 'lideranca' ? m.inicioLideranca : m.inicioTotal; } },
  candidaturas: { formato: 'cartoes', abrir: async () => (await import('./telas/inicio.js')).candidaturas },
  pessoas: { formato: 'lista', abrir: async () => (await import('./telas/pessoas.js')).telaPessoas },
  minha_rede: { formato: 'lista', abrir: async () => (await import('./telas/pessoas.js')).telaPessoas },
  mapa: { formato: 'cartoes', abrir: async () => (await import('./telas/mapa.js')).telaMapa },
  convites: { formato: 'lista', so: ['total', 'lideranca'], abrir: async () => (await import('./telas/convites.js')).telaConvites },
};
const tipoDe = (a) => (a.tipo === 'organizacao' ? 'organizacao' : a.perfil_tipo === 'lideranca' ? 'lideranca' : 'total');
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
  } else if (tela && (!tela.so || tela.so.includes(ctx.tipo))) {
    await mostrar(() => Estado.carregando(tela.formato));
    const tentar = async () => {
      try {
        const montar = await tela.abrir(ctx);
        if (rotaAtual !== chave) return;
        await montar(conteudo, { ...ctx, destino: chave }, params);
      } catch (e) {
        if (rotaAtual !== chave || e.codigo === 'sessao_invalida' || e.codigo === 'sem_login') return;
        conteudo.replaceChildren(html(`<h1>${esc(d.nome)}</h1>`), Estado.erro({ texto: e.message, tentar: () => { conteudo.replaceChildren(Estado.carregando(tela.formato)); tentar(); } }));
      }
    };
    await tentar();
  } else {
    await mostrar(() => [html(`<h1>${esc(d.nome)}</h1>`), Estado.vazio({ titulo: 'Esta tela chega na próxima etapa', texto: d.texto || 'Esta tela ainda não está pronta.', acao: voltar(casca) })]);
  }
  if (focar) conteudo.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

async function sair() {
  await dados.sair();
  sessionStorage.removeItem(CHAVE_ACESSO);
  location.href = 'entrar.html';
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
  let acessos;
  try {
    const conta = await dados.conta_minha();
    if (conta.trocar_senha) { location.replace('entrar.html?trocar=1'); return; }
    acessos = await dados.meus_acessos();
  } catch (e) {
    if (e.codigo === 'sessao_invalida' || e.codigo === 'sem_login') return;
    conteudo.replaceChildren(Estado.erro({ texto: e.message, tentar: iniciar }));
    return;
  }
  if (!acessos.length) { await sair(); return; }
  const escolhido = acessos.find((a) => a.acesso === sessionStorage.getItem(CHAVE_ACESSO)) || (acessos.length === 1 ? acessos[0] : null);
  if (!escolhido) { location.replace('entrar.html?escolher=1'); return; }

  const tipo = tipoDe(escolhido);
  const casca = CASCA[tipo];
  const ctx = { acesso: escolhido.acesso, tipo, campanha_id: escolhido.campanha_id || null, organizacao_id: escolhido.organizacao_id || null,
    perfil: escolhido.perfil, destinos: escolhido.destinos, nome: escolhido.nome,
    // a tela troca os filtros do endereço sem recarregar
    mudarEndereco: (params) => { const q = params.toString(); history.replaceState(null, '', `#/${rotaAtual}${q ? '?' + q : ''}`); } };
  const item = (k) => ({ chave: k, ...DESTINOS[k] });
  const mais = casca.mais.filter((k) => escolhido.destinos.includes(k)).map(item);
  mais.push({ criar: (classe) => botaoTema(classe) });
  if (acessos.length > 1) mais.push({ nome: 'Trocar de candidatura', icone: 'trocar', aoClicar: () => { location.href = 'entrar.html?escolher=1'; } });
  mais.push({ nome: 'Sair', icone: 'sair', aoClicar: sair });

  const detalhe = tipo === 'organizacao' ? `${escolhido.perfil}. Organização` : `${escolhido.perfil}. ${escolhido.cargo || 'Candidatura'}`;
  const contexto = { nome: escolhido.nome, detalhe };
  const nav = Navegacao({ destinos: casca.destinos.map(item), mais, contexto });
  $('#app').prepend(nav.menu);
  document.body.append(nav.barra);
  $('#topo').innerHTML = `${marcaHtml('#/')}<p class="contexto"><b>${esc(contexto.nome)}</b><span>${esc(escolhido.perfil)}</span></p>`;
  document.documentElement.dataset.perfil = tipo;

  estado = { casca, acesso: escolhido, ctx, nav };
  window.addEventListener('hashchange', () => irPara(lerRota()));
  if (!location.hash || location.hash === '#/') history.replaceState(null, '', `#/${casca.inicial}`);
  await irPara(lerRota(), false);
}
iniciar();
