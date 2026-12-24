/* web/js/telas/planilha-pessoas.js
   A planilha de pessoas e a de lideranças, com as mesmas colunas em todo lugar: o botão da Rede (com os filtros), as
   pessoas marcadas na Lista e a tela Planilhas. Toda célula passa por csv.js, que protege contra fórmula. */
import { montarCsv, baixar } from '../csv.js';
import { hoje, fDataHoraPlanilha } from '../formato.js';
import { PAPEIS, SITUACOES } from './filtros.js';
import { nomeDe } from '../util.js';

export const PESSOAS = [{ campo: 'nome', nome: 'Nome' }, { campo: 'celular', nome: 'Celular', tipo: 'id' }, { campo: 'email', nome: 'E-mail' },
  { campo: 'municipio', nome: 'Cidade' }, { campo: 'uf', nome: 'UF' }, { campo: 'municipio_cod', nome: 'Código IBGE da cidade', tipo: 'id' },
  { nome: 'Papel', valor: (l) => nomeDe(PAPEIS, l.papel) }, { nome: 'Situação do celular', valor: (l) => nomeDe(SITUACOES, l.situacao) },
  { campo: 'nivel', nome: 'Nível na rede', tipo: 'numero' }, { campo: 'indicado_por_nome', nome: 'Quem trouxe' },
  { campo: 'diretas', nome: 'Indicações diretas', tipo: 'numero' }, { nome: 'Entrada', valor: (l) => fDataHoraPlanilha(l.entrada_em) }];
export const LIDERANCAS = [...PESSOAS, { campo: 'rede', nome: 'Pessoas na rede', tipo: 'numero' }];

export function baixarPessoas(linhas, qual = 'pessoas') {
  baixar(`multiplica-${qual}-${hoje()}.csv`, montarCsv(qual === 'liderancas' ? LIDERANCAS : PESSOAS, linhas));
}
