/* web/js/referencias.js
   Listas de referência do banco que nenhuma função devolve: cargos, tipos de gasto, partidos com candidatura
   em 2026 (TSE) e formas de pagamento. Iguais às cargas banco/cargas/0200_referencia.sql e 0300_partido.sql;
   o teste testes/onda-d.test.mjs confere item por item. */
import { paraBusca } from './regras.js';

// [chave, nome, abrangência]
export const CARGOS = [
  ['presidente', 'Presidente da República', 'pais'],
  ['governador', 'Governador', 'uf'],
  ['senador', 'Senador', 'uf'],
  ['depfed', 'Deputado Federal', 'uf'],
  ['depest', 'Deputado Estadual', 'uf'],
  ['prefeito', 'Prefeito', 'municipio'],
  ['vereador', 'Vereador', 'municipio'],
  ['conselho', 'Conselho profissional (CREA, CONFEA, OAB, CRM e outros)', 'entidade'],
  ['interna', 'Eleição interna (partido, sindicato, associação)', 'entidade'],
];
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
// [sigla, nome, número]
export const PARTIDOS = [
  ['REPUBLICANOS', 'REPUBLICANOS', '10'],
  ['PP', 'PROGRESSISTAS', '11'],
  ['PDT', 'PARTIDO DEMOCRÁTICO TRABALHISTA', '12'],
  ['PT', 'PARTIDO DOS TRABALHADORES', '13'],
  ['MISSÃO', 'PARTIDO MISSÃO', '14'],
  ['MDB', 'MOVIMENTO DEMOCRÁTICO BRASILEIRO', '15'],
  ['PSTU', 'PARTIDO SOCIALISTA  DOS TRABALHADORES UNIFICADO', '16'],
  ['REDE', 'REDE SUSTENTABILIDADE', '18'],
  ['PODE', 'PODEMOS', '20'],
  ['PCB', 'PARTIDO COMUNISTA BRASILEIRO', '21'],
  ['PL', 'PARTIDO LIBERAL', '22'],
  ['CIDADANIA', 'CIDADANIA', '23'],
  ['PRD', 'PARTIDO RENOVACAO DEMOCRATICA', '25'],
  ['DC', 'DEMOCRACIA CRISTÃ', '27'],
  ['PRTB', 'PARTIDO RENOVADOR TRABALHISTA BRASILEIRO', '28'],
  ['PCO', 'PARTIDO DA CAUSA OPERÁRIA', '29'],
  ['NOVO', 'PARTIDO NOVO', '30'],
  ['MOBILIZA', 'MOBILIZAÇÃO NACIONAL', '33'],
  ['DEMOCRATA', 'DEMOCRATA', '35'],
  ['AGIR', 'AGIR', '36'],
  ['PSB', 'PARTIDO SOCIALISTA BRASILEIRO', '40'],
  ['PV', 'PARTIDO VERDE', '43'],
  ['UNIÃO', 'UNIÃO BRASIL', '44'],
  ['PSDB', 'PARTIDO DA SOCIAL DEMOCRACIA BRASILEIRA', '45'],
  ['PSOL', 'PARTIDO SOCIALISMO E LIBERDADE', '50'],
  ['PSD', 'PARTIDO SOCIAL DEMOCRÁTICO', '55'],
  ['PCDOB', 'PARTIDO COMUNISTA DO BRASIL', '65'],
  ['AVANTE', 'AVANTE', '70'],
  ['SOLIDARIEDADE', 'SOLIDARIEDADE', '77'],
  ['UP', 'UNIDADE POPULAR', '80'],
];
// a busca do campo Partido, pela sigla ou pelo nome. A sigla digitada inteira vem primeiro: "PSD" antes de "PSDB"
export const buscarPartido = async (texto) => PARTIDOS.filter(([s, n]) => paraBusca(`${s} ${n}`).includes(paraBusca(texto)))
  .sort((a, b) => (paraBusca(b[0]) === paraBusca(texto)) - (paraBusca(a[0]) === paraBusca(texto))).slice(0, 10).map(([s, n]) => ({ valor: s, texto: s, extra: n }));
// [chave, nome] como o banco aceita em pagamento.forma
export const FORMAS_PAGAMENTO = [['pix', 'Pix'], ['transferencia', 'Transferência'], ['boleto', 'Boleto'], ['cheque', 'Cheque'], ['especie', 'Dinheiro em espécie']];
