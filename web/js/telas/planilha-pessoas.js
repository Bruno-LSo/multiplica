/* web/js/telas/planilha-pessoas.js
   A planilha de pessoas e a de lideranças, com as mesmas colunas em todo lugar: o botão da Rede (com os filtros), as
   pessoas marcadas na Lista e a tela Planilhas. Toda célula passa por csv.js, que protege contra fórmula. */
import { cabecalhoCsv, linhasCsv, baixar } from '../csv.js';
import { NOME_PRODUTO } from '../config.js';
import { hoje, fDataHoraPlanilha } from '../formato.js';
import { PAPEIS, SITUACOES } from './filtros.js';
import { nomeDe } from '../util.js';
import { podeMensagem, quemTrouxe } from '../regras.js';
import { baixarDoBanco } from './baixar-lista.js';
import { planilhaDe } from './planilhas.js';

export const PESSOAS = [{ campo: 'nome', nome: 'Nome' }, { campo: 'celular', nome: 'Celular', tipo: 'id' }, { campo: 'email', nome: 'E-mail' },
  { campo: 'municipio', nome: 'Cidade' }, { campo: 'uf', nome: 'UF' }, { campo: 'municipio_cod', nome: 'Código IBGE da cidade', tipo: 'id' },
  { campo: 'segmento', nome: 'Área de atuação' }, { nome: 'Papel', valor: (l) => nomeDe(PAPEIS, l.papel) }, { nome: 'Situação do celular', valor: (l) => nomeDe(SITUACOES, l.situacao) },
  { nome: 'Autorizou mensagens', valor: (l) => ({ true: 'Sim', false: 'Não' })[podeMensagem(l)] || 'Não informado' },
  { campo: 'nivel', nome: 'Nível na rede', tipo: 'numero' }, { nome: 'Quem trouxe', valor: quemTrouxe },
  { campo: 'diretas', nome: 'Indicações diretas', tipo: 'numero' }, { nome: 'Entrada', valor: (l) => fDataHoraPlanilha(l.entrada_em) }];
export const LIDERANCAS = [...PESSOAS, { campo: 'rede', nome: 'Pessoas na rede', tipo: 'numero' }];

// a lista da Rede, com os filtros da tela
export const baixarPessoas = ({ ctx, qual, filtro, origem }) => baixarDoBanco({ ctx, planilha: planilhaDe(qual), filtro, origem });
// só as marcadas: pessoa_acao já trouxe as linhas e registrou
export const baixarSelecionadas = (linhas) => baixar(`${NOME_PRODUTO}-pessoas-selecionadas-${hoje()}.csv`, [cabecalhoCsv(PESSOAS), linhasCsv(PESSOAS, linhas)]);
