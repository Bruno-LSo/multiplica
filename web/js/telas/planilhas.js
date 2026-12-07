/* web/js/telas/planilhas.js
   Planilhas que o perfil pode baixar (planilha). Cada uma diz o que traz e quantas linhas tem, contadas pelas
   mesmas listas da tela, antes de baixar. O arquivo é CSV com ";", UTF-8 com BOM e identificadores como texto.
   Só as colunas listadas aqui saem: senha, hash e token nunca entram. Na Frente, nem partido nem número. */
import dados from '../dados.js';
import { esc, html, fNum, plural } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { avisar } from '../componentes/aviso.js';
import { montarCsv, baixar } from '../csv.js';
import { AJUDAS } from './ajudas.js';

const PESSOAS = [{ campo: 'nome', nome: 'Nome' }, { campo: 'celular', nome: 'Celular', tipo: 'id' }, { campo: 'email', nome: 'E-mail' },
  { campo: 'municipio', nome: 'Cidade' }, { campo: 'uf', nome: 'UF' }, { campo: 'municipio_cod', nome: 'Código IBGE da cidade', tipo: 'id' },
  { campo: 'papel', nome: 'Papel' }, { campo: 'situacao', nome: 'Celular' }, { campo: 'nivel', nome: 'Nível na rede', tipo: 'numero' },
  { campo: 'indicado_por_nome', nome: 'Quem trouxe' }, { campo: 'diretas', nome: 'Indicações diretas', tipo: 'numero' }, { campo: 'entrada_em', nome: 'Entrada', tipo: 'data' }];

// cada planilha: o que traz, quem baixa (destino ou permissão), como contar as linhas e as colunas
export const PLANILHAS = [
  { qual: 'pessoas', nome: 'Pessoas', traz: 'Cada pessoa da rede que o seu perfil vê, com cidade, papel e quem trouxe.',
    contar: (ctx) => dados.pessoas_listar(ctx.acesso, {}, 1).then((r) => r.total), colunas: PESSOAS },
  { qual: 'liderancas', nome: 'Lideranças', traz: 'As lideranças da rede: quem tem 3 indicações diretas ou mais, ou foi marcado.',
    contar: (ctx) => dados.pessoas_listar(ctx.acesso, { chave: 'liderancas' }, 1).then((r) => r.total), colunas: PESSOAS },
  { qual: 'numeros', nome: 'Números', traz: 'Os números do Início, com a medida de cada um.',
    contar: (ctx) => dados.inicio(ctx.acesso).then((r) => (r.numeros || []).length),
    colunas: [{ campo: 'rotulo', nome: 'Número' }, { campo: 'valor', nome: 'Valor', tipo: 'numero' }, { campo: 'medida', nome: 'Medida' }] },
  { qual: 'links', nome: 'Links de convite', traz: 'Cada link com o endereço, o dono, as visitas e os cadastros.',
    contar: (ctx) => dados.link_listar(ctx.acesso).then((r) => r.length),
    colunas: [{ campo: 'rotulo', nome: 'Nome do link' }, { campo: 'slug', nome: 'Endereço', tipo: 'id' }, { campo: 'tipo', nome: 'Tipo' }, { campo: 'dono_nome', nome: 'Dono' },
      { campo: 'ativo', nome: 'Ativo' }, { campo: 'visitas', nome: 'Visitas', tipo: 'numero' }, { campo: 'cadastros', nome: 'Cadastros', tipo: 'numero' }] },
  { qual: 'gastos', nome: 'Gastos', traz: 'Cada gasto com o tipo, quem recebe, o combinado, o pago e o saldo.', precisa: 'gastos',
    contar: (ctx) => dados.gasto_listar(ctx.acesso).then((r) => (Array.isArray(r) ? r : r.gastos || []).length),
    colunas: [{ campo: 'tipo_nome', nome: 'Tipo' }, { campo: 'pessoa', nome: 'Quem recebe' }, { campo: 'valor_combinado', nome: 'Combinado (R$)', tipo: 'reais' },
      { campo: 'pago', nome: 'Pago (R$)', tipo: 'reais' }, { valor: (l) => l.saldo ?? l.valor_combinado - l.pago, nome: 'Saldo (R$)', tipo: 'reais' },
      { campo: 'lancado_spce', nome: 'Lançado no SPCE' }, { campo: 'aprovado_em', nome: 'Aprovado em', tipo: 'data' }, { campo: 'criado_em', nome: 'Incluído em', tipo: 'data' }] },
  { qual: 'equipe', nome: 'Equipe', traz: 'Cada acesso da equipe com o perfil e a situação. Sem senha.', precisa: 'equipe',
    contar: (ctx) => dados.equipe_listar(ctx.acesso).then((r) => r.length),
    colunas: [{ campo: 'nome', nome: 'Nome' }, { campo: 'email', nome: 'E-mail' }, { campo: 'perfil', nome: 'Perfil' }, { campo: 'ativo', nome: 'Ativo' }, { campo: 'criado_em', nome: 'Desde', tipo: 'data' }] },
  { qual: 'historico', nome: 'Histórico', traz: 'Quem fez o quê e quando, do mais novo ao mais antigo.', precisa: 'historico',
    contar: (ctx) => dados.historico_listar(ctx.acesso, {}, 1).then((r) => r.total),
    colunas: [{ campo: 'quando', nome: 'Quando', tipo: 'data' }, { campo: 'quem', nome: 'Quem' }, { campo: 'acao', nome: 'Ação' }, { campo: 'alvo_tipo', nome: 'Tipo' }] },
];

// o perfil baixa a planilha quando abre a tela que ela resume
export const planilhasDoPerfil = (ctx) => PLANILHAS.filter((p) => !p.precisa || (ctx.destinos || []).includes(p.precisa))
  .filter((p) => ctx.tipo === 'total' || !['equipe', 'historico', 'gastos'].includes(p.qual));

export async function telaPlanilhas(alvo, ctx) {
  const lista = planilhasDoPerfil(ctx);
  const contas = await Promise.all(lista.map((p) => p.contar(ctx).catch(() => null)));
  const topo = html('<div class="secao-topo"><h1>Planilhas</h1></div>');
  topo.append(Ajuda('Planilhas', AJUDAS.planilhas));
  if (!lista.length) { alvo.replaceChildren(topo, Estado.vazio({ titulo: 'Nenhuma planilha no seu perfil', texto: 'Peça o acesso a quem coordena a campanha.' })); return; }
  const ul = html('<ul class="planilhas"></ul>');
  lista.forEach((p, i) => {
    const n = contas[i];
    const li = html(`<li class="cartao planilha-item" data-planilha="${p.qual}"><span class="txt"><b>${esc(p.nome)}</b><span class="apoio">${esc(p.traz)}</span>
      <span class="t-legenda" data-linhas="${n ?? ''}">${n === null ? 'Contagem indisponível agora.' : esc(plural(n, 'linha', 'linhas'))}</span></span><button type="button" class="bt sec" ${n === 0 ? 'disabled' : ''}>Baixar</button></li>`);
    li.querySelector('button').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try {
        const r = await dados.planilha(ctx.acesso, p.qual, {});
        const linhas = r.linhas || [];
        const dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
        baixar(`multiplica-${p.qual}-${dia}.csv`, montarCsv(p.colunas, linhas));
        avisar(`Planilha ${p.nome} baixada, com ${fNum.format(linhas.length)} ${linhas.length === 1 ? 'linha' : 'linhas'}.`);
      } catch (ex) { avisar(`Não foi possível baixar. ${ex.message}`); } finally { b.disabled = false; }
    });
    ul.append(li);
  });
  alvo.replaceChildren(topo, html('<p class="t-abertura">Planilhas que o seu perfil pode baixar. Abrem no Excel com acento e zero à esquerda.</p>'), ul);
}
