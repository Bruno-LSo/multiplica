/* web/js/telas/baixar-lista.js
   Baixar a planilha de uma lista de Gestão, com os filtros da tela. O arquivo traz as linhas que a tela conta.
   qual: a planilha do banco (planilha), que registra o download no Histórico. Sem ela, o arquivo sai do que a tela já leu.
   O banco para o Histórico em 20.000 linhas: quando corta, o aviso e o nome do arquivo dizem quantas vieram. */
import dados from '../dados.js';
import { fNum, plural } from '../util.js';
import { avisar } from '../componentes/aviso.js';
import { montarCsv, baixar } from '../csv.js';
import { hoje } from './planilha-pessoas.js';

export const LIMITE_HISTORICO = 20000;

// o aviso que a tela mostra antes de baixar
export const notaDoCorte = (total) => `<span class="nota-corte" data-corte>O arquivo leva as ${fNum.format(LIMITE_HISTORICO)} linhas mais novas, de ${fNum.format(total)}. Para baixar todas, filtre o Histórico por ação ou tipo e baixe em partes.</span>`;

// "multiplica-equipe-2026-12-23.csv"; cortado: "multiplica-historico-2026-12-23-cortado-20000-de-23456.csv"
export const nomeDoArquivo = (nome, linhas, total) => `multiplica-${nome}-${hoje()}${total > linhas ? `-cortado-${linhas}-de-${total}` : ''}.csv`;

export function gravarArquivo({ nome, titulo, colunas, linhas, total = linhas.length }) {
  const arquivo = nomeDoArquivo(nome, linhas.length, total);
  baixar(arquivo, montarCsv(colunas, linhas));
  avisar(total > linhas.length
    ? `A planilha ${titulo} veio cortada: ${fNum.format(linhas.length)} linhas de ${fNum.format(total)}, as mais novas. Use um filtro e baixe em partes.`
    : `Planilha ${titulo} baixada, com ${plural(linhas.length, 'linha', 'linhas')}.`);
}

// lista local: as linhas da tela dizem quais linhas do banco entram no arquivo
export const baixadorLocal = ({ ctx, nome, titulo, colunas, qual = null, chave = 'id' }) => async (_, linhas) => {
  let saem = linhas;
  if (qual) {
    const r = await dados.planilha(ctx.acesso, qual, {});
    const daTela = new Set(linhas.map((l) => String(l[chave])));
    saem = (r.linhas || []).filter((l) => daTela.has(String(l[chave])));
  }
  gravarArquivo({ nome, titulo, colunas, linhas: saem });
};
