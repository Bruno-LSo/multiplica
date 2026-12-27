/* web/js/telas/planilhas.js
   Planilhas que o perfil pode baixar. planilhas_contar diz, em 1 chamada, quais são e quantas linhas cada uma tem.
   O arquivo é CSV com ";", UTF-8 com BOM e identificadores como texto. Todo download vem do banco, que o registra.
   Só as colunas listadas aqui saem: senha, hash e token nunca entram. Na Frente, nem partido nem número. */
import dados from '../dados.js';
import { fPercentual, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { parteDaMeta } from '../regras.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { baixarDoBanco, LIMITE_HISTORICO, notaDoCorte } from './baixar-lista.js';
import { AJUDAS } from './ajudas.js';

const DE_META = [['campanha', 'Candidatura'], ['regiao', 'Região'], ['municipio', 'Cidade'], ['pessoa', 'Rede de uma pessoa']];

// cada planilha: o que traz e as colunas. colunas em função: lidas só na hora de baixar.
// arrumar(linhas): as linhas do banco viram as do arquivo, quando não é 1 para 1; medida: o que o banco conta nela.
// cartao: a chave de gestao_resumo que diz se o perfil abre o assunto. Sem ela, basta abrir a tela Planilhas.
export const PLANILHAS = [
  { qual: 'pessoas', daRede: true, nome: 'Pessoas', traz: 'Cada pessoa da rede que o seu perfil vê, com cidade, papel e quem trouxe.' },
  { qual: 'liderancas', daRede: true, nome: 'Lideranças', traz: 'As lideranças da rede: quem tem 3 indicações diretas ou mais, ou foi marcado.' },
  { qual: 'numeros', nome: 'Números', traz: 'Os números da tela Hoje, com a medida de cada um.',
    colunas: [{ campo: 'rotulo', nome: 'Número' }, { campo: 'valor', nome: 'Valor', tipo: 'numero' }, { campo: 'medida', nome: 'Medida' }] },
  { qual: 'links', nome: 'Links de convite', traz: 'Cada link com o endereço, o dono, as visitas ao link e as pessoas que entraram.',
    colunas: [{ campo: 'rotulo', nome: 'Nome do link' }, { campo: 'slug', nome: 'Endereço', tipo: 'id' }, { campo: 'tipo', nome: 'Tipo' }, { campo: 'dono_nome', nome: 'Dono' },
      { campo: 'ativo', nome: 'Ativo' }, { campo: 'visitas', nome: 'Visitas ao link', tipo: 'numero' }, { campo: 'cadastros', nome: 'Pessoas que entraram', tipo: 'numero' }] },
  { qual: 'gastos', cartao: 'gastos', nome: 'Gastos', traz: 'Cada gasto com o tipo, quem recebe, o combinado, o pago e o que falta pagar.',
    colunas: [{ campo: 'tipo_nome', nome: 'Tipo' }, { campo: 'pessoa', nome: 'Quem recebe' }, { campo: 'valor_combinado', nome: 'Combinado (R$)', tipo: 'reais' },
      { campo: 'pago', nome: 'Pago (R$)', tipo: 'reais' }, { campo: 'saldo', nome: 'A pagar (R$)', tipo: 'reais' },
      { campo: 'lancado_spce', nome: 'Lançado no SPCE' }, { campo: 'aprovado_em', nome: 'Aprovado em', tipo: 'data' }, { campo: 'criado_em', nome: 'Incluído em', tipo: 'data' }] },
  { qual: 'metas', cartao: 'metas', nome: 'Metas', traz: 'Cada meta com as pessoas de hoje, a meta e o prazo.',
    colunas: [{ nome: 'Meta de', valor: (m) => (m.alvo_tipo === 'campanha' ? 'Candidatura inteira' : m.alvo_nome || 'Pessoa da rede') }, { nome: 'Tipo', valor: (m) => nomeDe(DE_META, m.alvo_tipo) },
      { campo: 'atual', nome: 'Pessoas hoje', tipo: 'numero' }, { campo: 'pessoas', nome: 'Meta em pessoas', tipo: 'numero' },
      { nome: 'Parte da meta', valor: (m) => fPercentual(m.pessoas ? parteDaMeta(m.atual, m.pessoas) : 0) }, { campo: 'ate', nome: 'Até', tipo: 'data' }] },
  { qual: 'cenarios', cartao: 'simular', nome: 'Cenários', traz: 'Cada número informado em cada cenário, com a medida e a fonte.', medida: ['cenário', 'cenários'],
    colunas: async () => (await import('./simular.js')).COLUNAS_CENARIO, arrumar: async (ls) => (await import('./simular.js')).linhasCenario(ls) },
  { qual: 'aliados', cartao: 'aliados', nome: 'Aliados', traz: 'Quem apoia a candidatura, com os votos da última eleição e a força do apoio.',
    colunas: async () => (await import('./simular.js')).COLUNAS_ALIADO },
  { qual: 'equipe', cartao: 'equipe', nome: 'Equipe', traz: 'Cada acesso da equipe com o perfil e a situação. Sem senha.',
    colunas: [{ campo: 'nome', nome: 'Nome' }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' }, { campo: 'ativo', nome: 'Ativo' }, { campo: 'criado_em', nome: 'Desde', tipo: 'data' }] },
  { qual: 'perfis', cartao: 'perfis', nome: 'Perfis', traz: 'O que cada perfil abre e pode fazer.',
    colunas: async () => (await import('./equipe.js')).COLUNAS_PERFIL },
  { qual: 'historico', cartao: 'historico', nome: 'Histórico', traz: 'Quem fez o quê e quando, do mais novo ao mais antigo.',
    colunas: async () => (await import('./historico.js')).COLUNAS },
];
export const planilhaDe = (qual) => PLANILHAS.find((p) => p.qual === qual);

// A de pessoas e a de lideranças saem da Rede, com os filtros; aqui ficam só para o perfil que não abre a Lista.
const temLista = (ctx) => ctx.casca.visoes.some((v) => v.chave === 'lista');
export const planilhasDoPerfil = (ctx, baixa) => PLANILHAS.filter((p) => baixa(p) && !(p.daRede && temLista(ctx)));

export async function telaPlanilhas(alvo, ctx, params) {
  const linhas = await dados.planilhas_contar(ctx.acesso);
  const antes = temLista(ctx) ? html('<p class="apoio">A planilha de pessoas e a de lideranças saem da tela Rede, com os filtros que você ligar. <a class="bt link" href="#/rede">Abrir a Rede</a></p>') : null;
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Planilhas', ajuda: AJUDAS.planilhas, medida: ['planilha', 'planilhas'], classe: 'planilhas', antes,
    linhas: planilhasDoPerfil(ctx, (p) => p.qual in linhas),
    cartao: (p) => {
      const n = linhas[p.qual];
      const li = html(`<article class="cartao planilha-item" data-planilha="${p.qual}"><span class="txt"><b>${esc(p.nome)}</b><span class="apoio">${esc(p.traz)}</span>
        <span class="t-legenda" data-linhas="${n}">${esc(plural(n, ...(p.medida || ['linha', 'linhas'])))}</span>${p.qual === 'historico' && n > LIMITE_HISTORICO ? notaDoCorte(n) : ''}</span></article>`);
      const b = botaoAcao('Baixar', '', async () => {
        b.disabled = true;
        await baixarDoBanco({ ctx, planilha: p, origem: b });
        b.disabled = false;
      }, 'bt sec');
      b.setAttribute('aria-label', `Baixar a planilha ${p.nome}`);
      b.disabled = n === 0;
      li.append(b);
      return li;
    },
    vazio: { titulo: 'Nenhuma planilha no seu perfil', texto: 'Peça o acesso a quem coordena a campanha.' } }));
}
