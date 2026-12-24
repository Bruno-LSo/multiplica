/* web/js/telas/planilhas.js
   Planilhas que o perfil pode baixar (planilha). Cada uma diz o que traz e quantas linhas tem, contadas pelas
   mesmas listas da tela, antes de baixar. O arquivo é CSV com ";", UTF-8 com BOM e identificadores como texto.
   Só as colunas listadas aqui saem: senha, hash e token nunca entram. Na Frente, nem partido nem número. */
import dados from '../dados.js';
import { plural } from '../formato.js';
import { esc, html } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { avisar } from '../componentes/aviso.js';
import { LIMITE_HISTORICO, gravarArquivo, notaDoCorte } from './baixar-lista.js';
import { PESSOAS, LIDERANCAS } from './planilha-pessoas.js';
import { AJUDAS } from './ajudas.js';

// cada planilha: o que traz, quem baixa (destino ou permissão), como contar as linhas e as colunas
export const PLANILHAS = [
  { qual: 'pessoas', daRede: true, nome: 'Pessoas', traz: 'Cada pessoa da rede que o seu perfil vê, com cidade, papel e quem trouxe.',
    contar: (ctx) => dados.pessoas_listar(ctx.acesso, {}, 1).then((r) => r.total), colunas: PESSOAS },
  { qual: 'liderancas', daRede: true, nome: 'Lideranças', traz: 'As lideranças da rede: quem tem 3 indicações diretas ou mais, ou foi marcado.',
    contar: (ctx) => dados.pessoas_listar(ctx.acesso, { chave: 'liderancas' }, 1).then((r) => r.total), colunas: LIDERANCAS },
  { qual: 'numeros', nome: 'Números', traz: 'Os números da tela Hoje, com a medida de cada um.',
    contar: (ctx) => dados.inicio(ctx.acesso).then((r) => (r.numeros || []).length),
    colunas: [{ campo: 'rotulo', nome: 'Número' }, { campo: 'valor', nome: 'Valor', tipo: 'numero' }, { campo: 'medida', nome: 'Medida' }] },
  { qual: 'links', nome: 'Links de convite', traz: 'Cada link com o endereço, o dono, as visitas ao link e as pessoas que entraram.',
    contar: (ctx) => dados.link_listar(ctx.acesso).then((r) => r.length),
    colunas: [{ campo: 'rotulo', nome: 'Nome do link' }, { campo: 'slug', nome: 'Endereço', tipo: 'id' }, { campo: 'tipo', nome: 'Tipo' }, { campo: 'dono_nome', nome: 'Dono' },
      { campo: 'ativo', nome: 'Ativo' }, { campo: 'visitas', nome: 'Visitas ao link', tipo: 'numero' }, { campo: 'cadastros', nome: 'Pessoas que entraram', tipo: 'numero' }] },
  { qual: 'gastos', nome: 'Gastos', traz: 'Cada gasto com o tipo, quem recebe, o combinado, o pago e o que falta pagar.', precisa: 'gastos',
    contar: (ctx) => dados.gasto_listar(ctx.acesso).then((r) => r.totais.gastos),
    colunas: [{ campo: 'tipo_nome', nome: 'Tipo' }, { campo: 'pessoa', nome: 'Quem recebe' }, { campo: 'valor_combinado', nome: 'Combinado (R$)', tipo: 'reais' },
      { campo: 'pago', nome: 'Pago (R$)', tipo: 'reais' }, { campo: 'saldo', nome: 'A pagar (R$)', tipo: 'reais' },
      { campo: 'lancado_spce', nome: 'Lançado no SPCE' }, { campo: 'aprovado_em', nome: 'Aprovado em', tipo: 'data' }, { campo: 'criado_em', nome: 'Incluído em', tipo: 'data' }] },
  { qual: 'equipe', nome: 'Equipe', traz: 'Cada acesso da equipe com o perfil e a situação. Sem senha.', precisa: 'equipe',
    contar: (ctx) => dados.equipe_listar(ctx.acesso).then((r) => r.length),
    colunas: [{ campo: 'nome', nome: 'Nome' }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' }, { campo: 'ativo', nome: 'Ativo' }, { campo: 'criado_em', nome: 'Desde', tipo: 'data' }] },
  { qual: 'historico', nome: 'Histórico', traz: 'Quem fez o quê e quando, do mais novo ao mais antigo.', precisa: 'historico',
    contar: (ctx) => dados.historico_listar(ctx.acesso, {}, 1).then((r) => r.total),
    // as da tela Histórico, lidas só na hora de baixar
    colunas: async () => (await import('./historico.js')).COLUNAS },
];

export const colunasDa = (qual) => PLANILHAS.find((p) => p.qual === qual).colunas;

// O perfil baixa a planilha quando abre a tela que ela resume: equipe e histórico, só Acesso total no banco.
// A de pessoas e a de lideranças saem da Rede, com os filtros; aqui ficam só para o perfil que não abre a Lista.
const temLista = (ctx) => !!ctx.casca?.visoes.some((v) => v.chave === 'lista');
export const planilhasDoPerfil = (ctx) => PLANILHAS.filter((p) => !p.precisa || (ctx.destinos || []).includes(p.precisa))
  .filter((p) => ctx.tipo === 'total' || !['equipe', 'historico', 'gastos'].includes(p.qual))
  .filter((p) => !(ctx.casca?.negadas || []).includes(p.qual))
  .filter((p) => !p.daRede || !temLista(ctx));

export async function telaPlanilhas(alvo, ctx, params) {
  const lista = planilhasDoPerfil(ctx);
  const contas = await Promise.all(lista.map((p) => p.contar(ctx).catch(() => null)));
  const antes = temLista(ctx) ? html('<p class="apoio">A planilha de pessoas e a de lideranças saem da tela Rede, com os filtros que você ligar. <a class="bt link" href="#/rede">Abrir a Rede</a></p>') : null;
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Planilhas', ajuda: AJUDAS.planilhas, medida: ['planilha', 'planilhas'], classe: 'planilhas', antes,
    linhas: lista.map((p, i) => ({ ...p, n: contas[i] })),
    cartao: (p) => {
      const corta = p.qual === 'historico' && p.n > LIMITE_HISTORICO;
      const li = html(`<article class="cartao planilha-item" data-planilha="${p.qual}"><span class="txt"><b>${esc(p.nome)}</b><span class="apoio">${esc(p.traz)}</span>
        <span class="t-legenda" data-linhas="${p.n ?? ''}">${p.n === null ? 'Contagem indisponível agora.' : esc(plural(p.n, 'linha', 'linhas'))}</span>${corta ? notaDoCorte(p.n) : ''}</span></article>`);
      const b = botaoAcao('Baixar', '', async () => {
        b.disabled = true;
        try {
          const [r, colunas] = await Promise.all([dados.planilha(ctx.acesso, p.qual, {}), typeof p.colunas === 'function' ? p.colunas() : p.colunas]);
          gravarArquivo({ nome: p.qual, titulo: p.nome, colunas, linhas: r.linhas || [], total: corta ? p.n : undefined });
        } catch (ex) { avisar(`Não foi possível baixar. ${ex.message}`); } finally { b.disabled = false; }
      }, 'bt sec');
      b.setAttribute('aria-label', `Baixar a planilha ${p.nome}`);
      b.disabled = p.n === 0;
      li.append(b);
      return li;
    },
    vazio: { titulo: 'Nenhuma planilha no seu perfil', texto: 'Peça o acesso a quem coordena a campanha.' } }));
}
