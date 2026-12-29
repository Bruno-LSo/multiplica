/* web/js/telas/baixar-lista.js
   Baixar planilha. As linhas vêm do banco, que registra o download no Histórico. Pessoas e lideranças vêm em páginas de
   10.000 linhas: a janela mostra o progresso e deixa cancelar. No fim, a soma das páginas precisa bater com o total;
   se não bater, a tela diz e não entrega o arquivo. Cada página vira um pedaço do arquivo e é solta na hora.
   O banco para o Histórico em 20.000 linhas: quando corta, o aviso e o nome do arquivo dizem, e o período resolve. */
import dados from '../dados.js';
import { NOME_PRODUTO } from '../config.js';
import { fNum, hoje, plural } from '../formato.js';
import { html } from '../util.js';
import { avisar } from '../componentes/aviso.js';
import { abrirJanela } from '../componentes/janela.js';
import { cabecalhoCsv, linhasCsv, baixar } from '../csv.js';

export const LIMITE_HISTORICO = 20000;

// o aviso que a tela mostra antes de baixar
export const notaDoCorte = (total) => `<span class="nota-corte" data-corte>O arquivo leva as ${fNum(LIMITE_HISTORICO)} linhas mais novas, de ${fNum(total)}. Para as outras, abra o Histórico e baixe por período.</span>`;

const nomeDoArquivo = (nome, linhas, total) => `${NOME_PRODUTO}-${nome}-${hoje()}${total > linhas ? `-cortado-${linhas}-de-${total}` : ''}.csv`;
const falhou = (e) => avisar(`Não foi possível baixar. ${e.message}`);

// linhas que já chegaram inteiras. total maior que elas: o arquivo veio cortado
export function gravarArquivo({ nome, titulo, colunas, linhas, total = linhas.length }) {
  baixar(nomeDoArquivo(nome, linhas.length, total), [cabecalhoCsv(colunas), linhasCsv(colunas, linhas)]);
  avisar(total > linhas.length
    ? `A planilha ${titulo} veio cortada: ${fNum(linhas.length)} linhas de ${fNum(total)}, as mais novas. Baixe por período para ter as outras.`
    : `Planilha ${titulo} baixada, com ${plural(linhas.length, 'linha', 'linhas')}.`);
}

/* Junta as páginas em pedaços de arquivo. pedir(depois) traz { linhas, proxima, total? }; total só na 1ª.
   aoAndar(lidas, total) diz o progresso; parar() cancela. Devolve { partes, lidas, total }, ou null se cancelou. */
export async function juntarPaginas({ pedir, colunas, aoAndar, parar }) {
  const partes = [cabecalhoCsv(colunas)];
  let lidas = 0, total = null, depois = null;
  do {
    const r = await pedir(depois);
    if (parar()) return null;
    total ??= r.total;
    lidas += r.linhas.length;
    partes.push(new Blob([linhasCsv(colunas, r.linhas)])); // o texto da página sai da memória da tela
    depois = r.proxima;
    aoAndar(lidas, total, !depois);
  } while (depois);
  return { partes, lidas, total };
}

async function baixarEmPaginas({ ctx, qual, filtro, colunas, titulo, nome, origem }) {
  let j = null, parou = false, acabou = false;
  const caixa = html('<div class="secao baixando"><p role="status"></p><progress></progress><div class="acoes"><button type="button" class="bt sec">Cancelar</button></div></div>');
  const texto = caixa.querySelector('p'), barra = caixa.querySelector('progress');
  caixa.querySelector('button').addEventListener('click', () => j.fechar());
  // 1 página só não abre janela
  const aoAndar = (lidas, total, fim) => {
    if (!j && !fim) j = abrirJanela({ titulo: `Baixando a planilha ${titulo}`, conteudo: caixa, estreita: true, origem, aoFechar: () => { if (!acabou) { parou = true; avisar('Download cancelado. Nenhum arquivo foi gravado.'); } } });
    texto.textContent = `${fNum(lidas)} de ${fNum(total)} linhas.`;
    barra.max = total;
    barra.value = lidas;
  };
  try {
    const r = await juntarPaginas({ pedir: (depois) => dados.planilha_pagina(ctx.acesso, qual, filtro, depois), colunas, aoAndar, parar: () => parou });
    if (!r) return;
    acabou = true;
    j?.fechar();
    if (r.lidas !== r.total) {
      avisar(`A planilha ${titulo} não foi gravada: vieram ${fNum(r.lidas)} linhas de ${fNum(r.total)}. A rede mudou durante o download. Baixe de novo.`, { tempo: 20000 });
      return;
    }
    baixar(nomeDoArquivo(nome, r.lidas, r.total), r.partes);
    avisar(`Planilha ${titulo} baixada, com ${plural(r.lidas, 'linha', 'linhas')}.`);
  } catch (e) {
    if (parou) return;
    acabou = true;
    j?.fechar();
    falhou(e);
  }
}

// planilha: um item de PLANILHAS (planilhas.js). filtro: o da tela.
export async function baixarDoBanco({ ctx, planilha: { qual, nome: titulo, colunas, arrumar }, filtro = {}, nome = qual, origem = null }) {
  if (['pessoas', 'liderancas'].includes(qual)) {
    const { PESSOAS, LIDERANCAS } = await import('./planilha-pessoas.js');
    await baixarEmPaginas({ ctx, qual, filtro, titulo, nome, origem, colunas: qual === 'pessoas' ? PESSOAS : LIDERANCAS });
    return;
  }
  try {
    const [r, cols] = await Promise.all([dados.planilha(ctx.acesso, qual, filtro), typeof colunas === 'function' ? colunas() : colunas]);
    gravarArquivo({ nome, titulo, colunas: cols, linhas: arrumar ? await arrumar(r.linhas, ctx) : r.linhas, total: r.total });
  } catch (e) { falhou(e); }
}

// lista de Gestão: as linhas da tela dizem quais linhas do banco entram no arquivo.
// arrumar(linhas): 1 linha do banco vira várias no arquivo (cenários).
// ler(): traz as linhas de uma função que registra o download. Sem ela, o arquivo sai da soma que só a tela faz.
export const baixadorLocal = ({ nome, titulo, colunas, ler = null, arrumar = null, chave = 'id' }) => async (_, linhas) => {
  let saem = linhas;
  if (ler) {
    const daTela = new Set(linhas.map((l) => String(l[chave])));
    saem = (await ler()).linhas.filter((l) => daTela.has(String(l[chave])));
  }
  gravarArquivo({ nome, titulo, colunas: typeof colunas === 'function' ? await colunas() : colunas, linhas: arrumar ? await arrumar(saem) : saem });
};

// período escolhido pela pessoa, para o Histórico que passa do limite. baixar({ desde, ate })
export function janelaPeriodo({ origem, baixar: pedir }) {
  const form = html(`<form class="secao" novalidate><p class="apoio">O arquivo leva só os registros do período.</p>
    <div class="campo"><label for="pr-de">De</label><input id="pr-de" type="date" max="${hoje()}"></div>
    <div class="campo"><label for="pr-ate">Até</label><input id="pr-ate" type="date" value="${hoje()}" max="${hoje()}"></div>
    <div class="pe-janela"><p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Baixar o período</button></div></form>`);
  const j = abrirJanela({ titulo: 'Baixar por período', conteudo: form, estreita: true, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const desde = form.querySelector('#pr-de').value, ate = form.querySelector('#pr-ate').value;
    const erro = form.querySelector('[role="alert"]');
    if (!desde || !ate || desde > ate) { erro.textContent = 'Escolha as 2 datas, com o início antes do fim.'; return; }
    const ok = form.querySelector('[type="submit"]');
    ok.disabled = true;
    try { await pedir({ desde, ate }); j.fechar(); } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
}
