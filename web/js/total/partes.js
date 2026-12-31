/* web/js/total/partes.js
   Tudo o que as telas comuns mostram de Gastos: a tela, o cartão de Gestão, a busca, a planilha, o Histórico, a opção do
   perfil, os textos de erro e a ajuda. Esta pasta não entra nos arquivos públicos: na publicação ela vai dentro do Worker, que só a
   entrega com o bilhete do banco (js/a-mais.js, publicacao/parte.mjs). O service worker não a guarda.
   As listas são iguais às cargas banco/cargas/0200_referencia.sql; o teste testes/onda-d.test.mjs confere item por item. */
import { renovarBilhete } from '../a-mais.js';
import { acrescentarFuncoes } from '../dados.js';
import { MENSAGENS } from '../erros.js';
import { EXTRAS } from '../extras.js';
import { fReais } from '../formato.js';
import { TELAS, CASCA, ACOES } from '../rotas-app.js';

// [chave, nome]
export const TIPOS_GASTO = [
  ['coordenacao', 'Coordenação de militância contratada (pessoal de campanha)'],
  ['mobilizacao', 'Mobilização de rua contratada (pessoal de campanha)'],
  ['espaco', 'Aluguel de espaço para comitê ou evento'],
  ['impulsionamento', 'Impulsionamento nas redes sociais'],
  ['transporte', 'Transporte e combustível para agenda'],
  ['material', 'Produção ou distribuição de material de campanha'],
  ['evento', 'Estrutura de evento (som, palco, alimentação)'],
  ['apoio', 'Apoio político sem valor (compromisso de agenda e indicação)'],
  ['outros', 'Outros gastos da campanha'],
];
// [chave, nome] como o banco aceita em pagamento.forma
export const FORMAS_PAGAMENTO = [['pix', 'Pix'], ['transferencia', 'Transferência'], ['boleto', 'Boleto'], ['cheque', 'Cheque'], ['especie', 'Dinheiro em espécie']];

export const AJUDAS_GASTOS = {
  gastos: {
    oque: 'Cada gasto da campanha, com o tipo, quem recebe e o que falta pagar. Só abre para Acesso total e para o perfil a que ele deu a permissão.',
    como: 'Toque em Incluir gasto. Toque no gasto para registrar um pagamento, aprovar, corrigir ou marcar o lançamento na prestação de contas.',
    exemplo: 'Impressão de santinhos, Gráfica Exemplo, R$\u00a03.000,00, a pagar R$\u00a01.000,00.',
  },
  gastosPessoa: {
    oque: 'Os gastos somados por quem recebe.',
    como: 'Toque em uma linha para ver os gastos que formam o total.',
    exemplo: 'Gráfica Exemplo: 2 gastos, R$\u00a05.000,00 combinados.',
  },
};

// o termo da regra eleitoral, igual na planilha, na lista e nas janelas. SPCE é o sistema do TSE que recebe a prestação
export const ROTULO_SPCE = 'Lançado na prestação de contas (SPCE)';
export const PLANILHA_GASTOS = { qual: 'gastos', cartao: 'gastos', nome: 'Gastos', traz: 'Cada gasto com o tipo, quem recebe, o combinado, o pago e o que falta pagar.',
  colunas: [{ campo: 'tipo_nome', nome: 'Tipo' }, { campo: 'pessoa', nome: 'Quem recebe' }, { campo: 'valor_combinado', nome: 'Combinado (R$)', tipo: 'reais' },
    { campo: 'pago', nome: 'Pago (R$)', tipo: 'reais' }, { campo: 'saldo', nome: 'A pagar (R$)', tipo: 'reais' },
    { campo: 'lancado_spce', nome: ROTULO_SPCE }, { campo: 'aprovado_em', nome: 'Aprovado em', tipo: 'data' }, { campo: 'criado_em', nome: 'Incluído em', tipo: 'data' }] };

const FRASES = {
  gasto_incluir: (d, base) => (d.valor_combinado ? `${base} de ${fReais(d.valor_combinado)}` : base),
  gasto_mudar(d, base) { // versão 4: o banco grava antes e depois
    if (d.antes && d.depois && d.antes.lancado_spce !== d.depois.lancado_spce) return d.depois.lancado_spce ? 'marcou um gasto como lançado na prestação de contas' : 'desmarcou o lançamento de um gasto na prestação de contas';
    const v = d.depois ? d.depois.valor_combinado : d.valor_combinado;
    return typeof v === 'number' ? `${base}: valor combinado agora é ${fReais(v)}` : base;
  },
  pagamento_incluir: (d, base) => (d.valor ? `${base} de ${fReais(d.valor)}` : base),
};

// a-mais.js já pediu este arquivo junto com os outros: abrir Gastos não espera nem pede bilhete. Se faltar, pede de novo, com bilhete novo
let tela = null;
const pedirTela = () => (tela ||= import('./gastos.js').catch(() => renovarBilhete().then(() => import('./gastos.js'))).then((m) => m.telaGastos).catch((e) => { tela = null; throw e; }));

let ligado = false;
export function ligar() {
  if (ligado) return;
  ligado = true;
  TELAS.gastos = { nome: 'Gastos', precisa: ['gastos'], pode: 'mais', texto: 'Combinado, pago e a pagar, em reais.' };
  CASCA.total.gestao.splice(CASCA.total.gestao.indexOf('aliados') + 1, 0, 'gastos');
  ACOES.splice(ACOES.findIndex((a) => a.botao === 'incluir-pessoa'), 0, { nome: 'Incluir gasto', tela: 'gastos', botao: 'incluir-gasto', palavras: 'pagamento despesa' });
  acrescentarFuncoes({ gasto_listar: ['p_acesso'], gasto_incluir: ['p_acesso', 'p_dados'], gasto_aprovar: ['p_acesso', 'p_gasto'], gasto_mudar: ['p_acesso', 'p_gasto', 'p_dados'],
    pagamento_incluir: ['p_acesso', 'p_gasto', 'p_dados'] }, ['gasto_listar']);
  Object.assign(MENSAGENS, {
    tipo_gasto_invalido: 'Escolha o tipo de gasto na lista.',
    forma_invalida: 'Escolha a forma de pagamento na lista.',
    arquivo_invalido: 'O endereço do arquivo tem até 300 caracteres.',
    gasto_ja_aprovado: 'Este gasto já foi aprovado. Só a marca da prestação de contas muda.',
    quem_registra_nao_aprova: 'Quem registrou o gasto não pode aprovar. Peça a outra pessoa da equipe.',
    pagamento_acima_do_combinado: (texto) => texto || 'A soma dos pagamentos passaria do valor combinado.',
    combinado_abaixo_do_pago: (texto) => texto || 'O valor combinado não fica abaixo do que já foi pago.',
    perfil_financeiro_restrito: 'Quem vê só a própria rede ou só a própria região não recebe a permissão de gastos. Tire uma das 2.',
  });
  EXTRAS.arquivos.gastos = { formato: 'inicio', abrir: pedirTela };
  EXTRAS.icones.gastos = '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17"/><circle cx="16" cy="14.5" r="1.3"/>';
  EXTRAS.resumo.gastos = (x) => [fReais(x.valor), 'a pagar'];
  EXTRAS.acima.push((p) => p.financeiro); // só o Acesso total dá
  EXTRAS.destinos.push({ depois: 'equipe', item: ['gastos', 'Gastos'] });
  // so: só o Acesso total dá; semArea: não combina com quem vê só uma parte da rede
  EXTRAS.permissoes.push({ depois: 'editar', item: ['financeiro', 'Ver e lançar gastos', 'Deixa abrir Gastos, incluir gasto, registrar pagamento e aprovar gasto de outra pessoa. Só quem tem Acesso total dá esta permissão, e o Histórico registra.', { soTotal: true, semArea: true, destino: 'gastos' }] });
  EXTRAS.planilhas.push({ depois: 'links', item: PLANILHA_GASTOS });
  Object.assign(EXTRAS.historico.acoes, { gasto_incluir: 'incluiu um gasto', gasto_mudar: 'corrigiu um gasto', gasto_aprovar: 'aprovou um gasto', pagamento_incluir: 'registrou um pagamento' });
  EXTRAS.historico.tipos.push({ depois: 'perfil', item: ['gasto', 'Gasto'] });
  EXTRAS.historico.planilhas.gastos = 'de gastos';
  Object.assign(EXTRAS.historico.frases, FRASES);
}
