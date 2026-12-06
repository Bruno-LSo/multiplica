/* web/js/app.js
   Casca do app: navegação por perfil (PROJETO.md, seção 4), troca de tela com View Transitions
   e queda para troca simples. Só o Início de cada perfil está pronto; as outras telas mostram o estado vazio.
   Liderança: Início, Minha rede, Convites, Mais. Acesso total: Início, Pessoas, Mapa, Convites, Mais.
   Organização: Candidaturas, Convites, Mais. A permissão de cada destino vem de meus_acessos(). */
import dados from './dados.js';
import { $, esc, html, semMovimento } from './util.js';
import { marcaHtml, botaoTema } from './componentes/tema.js';
import { Navegacao } from './componentes/navegacao.js';
import { Estado } from './componentes/estado.js';
import { inicioTotal, inicioLideranca, candidaturas } from './telas/inicio.js';

const CHAVE_ACESSO = 'multiplica.acesso';
const DESTINOS = {
  inicio: { nome: 'Início', sigla: 'IN' },
  rede: { nome: 'Minha rede', sigla: 'MR', texto: 'Aqui fica quem entrou pelo seu link e quem essas pessoas chamaram.' },
  pessoas: { nome: 'Pessoas', sigla: 'PE', texto: 'Aqui fica a lista de pessoas da rede, com as visões Quem trouxe quem e Lideranças.' },
  mapa: { nome: 'Mapa', sigla: 'MP', texto: 'Aqui fica o mapa com as pessoas por cidade e as regiões da campanha.' },
  convites: { nome: 'Convites', sigla: 'CV', texto: 'Aqui ficam os links de convite, com as visitas e os cadastros de cada dia.' },
  candidaturas: { nome: 'Candidaturas', sigla: 'CA' },
  planilhas: { nome: 'Planilhas', sigla: 'PL', texto: 'Aqui ficam as planilhas que o seu perfil pode baixar.' },
  equipe: { nome: 'Equipe', sigla: 'EQ', texto: 'Aqui ficam os acessos da equipe e os perfis.' },
  gastos: { nome: 'Gastos', sigla: 'GA', texto: 'Aqui ficam os gastos e os pagamentos da campanha.' },
  simular: { nome: 'Simular votos', sigla: 'SV', texto: 'Aqui fica a conta de votos com alianças e metas.' },
  historico: { nome: 'Histórico', sigla: 'HI', texto: 'Aqui fica o registro de quem fez o quê e quando.' },
  ajustes: { nome: 'Ajustes', sigla: 'AJ', texto: 'Aqui ficam os dados da candidatura, a meta e os campos do cadastro.' },
  acessos: { nome: 'Acessos', sigla: 'AC', texto: 'Aqui ficam os acessos da organização e o primeiro acesso de cada candidatura.' },
  marca: { nome: 'Marca', sigla: 'MA', texto: 'Aqui a Frente escolhe o que aparece no convite: a marca, o nome do responsável ou nada.' },
};
const CASCA = {
  lideranca: { destinos: ['inicio', 'rede', 'convites'], mais: ['planilhas'], inicial: 'inicio', tela: inicioLideranca },
  total: { destinos: ['inicio', 'pessoas', 'mapa', 'convites'], mais: ['equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes'], inicial: 'inicio', tela: inicioTotal },
  organizacao: { destinos: ['candidaturas', 'convites'], mais: ['acessos', 'marca', 'historico'], inicial: 'candidaturas', tela: candidaturas },
};
const tipoDe = (a) => (a.tipo === 'organizacao' ? 'organizacao' : a.perfil === 'Liderança' ? 'lideranca' : 'total');

const conteudo = $('#conteudo');
let estado = null;

function mostrar(montar) {
  const fazer = () => { conteudo.replaceChildren(...[].concat(montar())); };
  if (document.startViewTransition && !semMovimento()) return document.startViewTransition(fazer).updateCallbackDone;
  fazer();
  return Promise.resolve();
}

async function irPara(chave, focar = true) {
  const { casca, acesso, ctx, nav } = estado;
  const conhecida = chave in DESTINOS;
  if (!conhecida) { location.replace(`#/${casca.inicial}`); return; }
  nav.marcar(chave);
  const d = DESTINOS[chave];
  document.title = `${d.nome} | Multiplica`;
  const permitido = acesso.destinos.includes(chave) && (casca.destinos.includes(chave) || casca.mais.includes(chave));
  if (!permitido) {
    await mostrar(() => [html(`<h1>${esc(d.nome)}</h1>`), Estado.semPermissao({ acao: { rotulo: `Voltar para ${DESTINOS[casca.inicial].nome}`, aoClicar: () => { location.hash = `#/${casca.inicial}`; } } })]);
  } else if (chave === casca.inicial) {
    await mostrar(() => Estado.carregando(chave === 'candidaturas' ? 'cartoes' : 'inicio'));
    const tentar = async () => {
      try { await casca.tela(conteudo, ctx); } catch (e) {
        conteudo.replaceChildren(html(`<h1>${esc(d.nome)}</h1>`), Estado.erro({ texto: e.message, tentar: () => { conteudo.replaceChildren(Estado.carregando('inicio')); tentar(); } }));
      }
    };
    await tentar();
  } else {
    await mostrar(() => [html(`<h1>${esc(d.nome)}</h1>`), Estado.vazio({ titulo: 'Esta tela chega na próxima etapa', texto: d.texto,
      acao: { rotulo: `Voltar para ${DESTINOS[casca.inicial].nome}`, aoClicar: () => { location.hash = `#/${casca.inicial}`; } } })]);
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
  conteudo.replaceChildren(Estado.carregando('inicio'));
  let acessos;
  try {
    if (!(await dados.sessao())) { location.replace('entrar.html'); return; }
    acessos = await dados.meus_acessos();
  } catch (e) {
    conteudo.replaceChildren(Estado.erro({ texto: e.message, tentar: iniciar }));
    return;
  }
  if (!acessos.length) { await sair(); return; }
  const escolhido = acessos.find((a) => a.membro_id === sessionStorage.getItem(CHAVE_ACESSO)) || (acessos.length === 1 ? acessos[0] : null);
  if (!escolhido) { location.replace('entrar.html?escolher=1'); return; }

  const tipo = tipoDe(escolhido);
  const casca = CASCA[tipo];
  const ctx = { membro_id: escolhido.membro_id, campanha_id: escolhido.campanha_id || null, organizacao_id: escolhido.organizacao_id || null };
  const item = (k) => ({ chave: k, ...DESTINOS[k] });
  const mais = casca.mais.filter((k) => escolhido.destinos.includes(k)).map(item);
  mais.push({ criar: (classe) => botaoTema(classe) });
  if (acessos.length > 1) mais.push({ nome: 'Trocar de candidatura', sigla: 'TC', aoClicar: () => { location.href = 'entrar.html?escolher=1'; } });
  mais.push({ nome: 'Sair', sigla: 'SA', aoClicar: sair });

  const contexto = { nome: escolhido.nome, detalhe: `${escolhido.perfil}. ${escolhido.detalhe}` };
  const nav = Navegacao({ destinos: casca.destinos.map(item), mais, contexto });
  $('#app').prepend(nav.menu);
  document.body.append(nav.barra);
  const topo = $('#topo');
  topo.innerHTML = `${marcaHtml('#/')}<p class="contexto"><b>${esc(contexto.nome)}</b><span>${esc(escolhido.perfil)}</span></p>`;
  document.documentElement.dataset.perfil = tipo;

  estado = { casca, acesso: escolhido, ctx, nav };
  const rota = () => irPara(location.hash.replace(/^#\/?/, '') || casca.inicial);
  window.addEventListener('hashchange', () => rota());
  if (!location.hash || location.hash === '#/') history.replaceState(null, '', `#/${casca.inicial}`);
  await irPara(location.hash.replace(/^#\/?/, '') || casca.inicial, false);
}
iniciar();
