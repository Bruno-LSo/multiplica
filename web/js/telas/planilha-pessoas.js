/* web/js/telas/planilha-pessoas.js
   A planilha de pessoas e a de lideranças, com as mesmas colunas em todo lugar: o botão da Rede (com os filtros), as
   pessoas marcadas na Lista e a tela Planilhas. Toda célula passa por csv.js, que protege contra fórmula. */
import { montarCsv, baixar } from '../csv.js';
import { PAPEIS, SITUACOES, textoDe } from './filtros.js';

const quando = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
export const PESSOAS = [{ campo: 'nome', nome: 'Nome' }, { campo: 'celular', nome: 'Celular', tipo: 'id' }, { campo: 'email', nome: 'E-mail' },
  { campo: 'municipio', nome: 'Cidade' }, { campo: 'uf', nome: 'UF' }, { campo: 'municipio_cod', nome: 'Código IBGE da cidade', tipo: 'id' },
  { nome: 'Papel', valor: (l) => textoDe(PAPEIS, l.papel) }, { nome: 'Situação do celular', valor: (l) => textoDe(SITUACOES, l.situacao) },
  { campo: 'nivel', nome: 'Nível na rede', tipo: 'numero' }, { campo: 'indicado_por_nome', nome: 'Quem trouxe' },
  { campo: 'diretas', nome: 'Indicações diretas', tipo: 'numero' }, { nome: 'Entrada', valor: (l) => (l.entrada_em ? quando.format(new Date(l.entrada_em)).replace(',', '') : '') }];
export const LIDERANCAS = [...PESSOAS, { campo: 'rede', nome: 'Pessoas na rede', tipo: 'numero' }];

export const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
export function baixarPessoas(linhas, qual = 'pessoas') {
  baixar(`multiplica-${qual}-${hoje()}.csv`, montarCsv(qual === 'liderancas' ? LIDERANCAS : PESSOAS, linhas));
}
