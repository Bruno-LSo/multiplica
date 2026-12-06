/* web/js/telas/lista-pessoas.js
   Lista de pessoas ligada a pessoas_listar: a mesma na tela Pessoas, em Minha rede e na janela que abre de um número.
   fixo: filtro que a lista sempre leva (a chave do número). inicial: filtros que a pessoa pode tirar.
   Ações em volume numa barra única (pessoa_acao). A gravação espera o aviso sumir: "Desfazer" cancela antes.
   O total da lista é o total do banco para o mesmo filtro: o número do cartão e a lista somam igual. */
import dados from '../dados.js';
import { esc, html, fDataHora, plural } from '../util.js';
import { Lista } from '../componentes/lista.js';
import { avisar } from '../componentes/aviso.js';
import { abrirJanela } from '../componentes/janela.js';
import { PAPEIS, SITUACOES, TIPOS_CONTATO, RESULTADOS_CONTATO, PAPEIS_MUDAR, textoDe, rotulo } from './filtros.js';

const POR_PAGINA = 50;

export function baixarCsv(linhas, nome) {
  const cab = ['Nome', 'Celular', 'Cidade', 'UF', 'Papel', 'Situação do celular', 'Entrada', 'Indicada por'];
  const campo = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cab, ...linhas.map((l) => [l.nome, l.celular, l.municipio, l.uf, textoDe(PAPEIS, l.papel), textoDe(SITUACOES, l.situacao), fDataHora.format(new Date(l.entrada_em)), l.indicado_por_nome])]
    .map((r) => r.map(campo).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nome}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// grava a ação depois do aviso; "Desfazer" cancela. depois(): recarregar a tela.
export function gravarComAviso(texto, gravar, depois) {
  avisar(texto, { aoConfirmar: () => gravar().then(() => depois?.()).catch((e) => avisar(`Não foi possível gravar. ${e.message}`)) });
}

// janela curta com selects e um botão; devolve os valores escolhidos
export function escolher({ titulo, campos, rotulo: rotuloBt, origem }) {
  return new Promise((resolver) => {
    const form = html('<form class="secao" novalidate></form>');
    campos.forEach((c, i) => form.append(html(`<div class="campo"><label for="esc-${i}">${esc(c.nome)}</label><select id="esc-${i}" name="${esc(c.campo)}" required><option value="">Escolha</option>${c.opcoes.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></div>`)));
    const erro = html('<p class="retorno erro" role="alert"></p>');
    form.append(erro, html(`<button type="submit" class="bt cheio">${esc(rotuloBt)}</button>`));
    let feito = false;
    const j = abrirJanela({ titulo, estreita: true, conteudo: form, origem, aoFechar: () => { if (!feito) resolver(null); } });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Object.fromEntries(campos.map((c) => [c.campo, form.elements[c.campo].value]));
      const falta = campos.find((c) => !v[c.campo]);
      if (falta) { erro.textContent = `Escolha: ${falta.nome}.`; form.elements[falta.campo].focus(); return; }
      feito = true;
      j.fechar();
      resolver(v);
    });
    form.querySelector('select').focus();
  });
}

export const CAMPOS_CONTATO = [{ campo: 'tipo', nome: 'Como foi o contato', opcoes: TIPOS_CONTATO }, { campo: 'resultado', nome: 'Resultado', opcoes: RESULTADOS_CONTATO }];

// ações em volume por perfil. Liderança registra contato e baixa planilha; Acesso total faz tudo.
function acoesDo(ctx, recarregar) {
  const nome = (n) => plural(n, 'pessoa', 'pessoas');
  const contato = { rotulo: 'Registrar contato feito', executar: async (linhas, limpar) => {
    const v = await escolher({ titulo: 'Registrar contato feito', campos: CAMPOS_CONTATO, rotulo: 'Registrar contato' });
    if (!v) return;
    const ids = linhas.map((l) => l.id);
    limpar();
    gravarComAviso(`Contato registrado para ${nome(ids.length)}.`, () => dados.pessoa_acao(ctx.acesso, ids, 'registrar_contato', v), recarregar);
  } };
  const confirmar = { rotulo: 'Marcar celular confirmado', executar: (linhas, limpar) => {
    const ids = linhas.map((l) => l.id);
    limpar();
    gravarComAviso(`Celular confirmado para ${nome(ids.length)}.`, () => dados.pessoa_acao(ctx.acesso, ids, 'marcar_confirmado'), recarregar);
  } };
  const papel = { rotulo: 'Mudar papel', executar: async (linhas, limpar) => {
    const v = await escolher({ titulo: 'Mudar papel', campos: [{ campo: 'papel', nome: 'Papel novo', opcoes: PAPEIS_MUDAR }], rotulo: 'Mudar papel' });
    if (!v) return;
    const ids = linhas.map((l) => l.id);
    limpar();
    gravarComAviso(`Papel ${textoDe(PAPEIS, v.papel)} para ${nome(ids.length)}.`, () => dados.pessoa_acao(ctx.acesso, ids, 'mudar_papel', v), recarregar);
  } };
  const planilha = { rotulo: 'Baixar planilha', executar: async (linhas, limpar) => {
    try {
      const r = await dados.pessoa_acao(ctx.acesso, linhas.map((l) => l.id), 'baixar_planilha');
      baixarCsv(r.linhas || [], 'pessoas');
      limpar();
      avisar(`Planilha com ${nome(r.afetadas)} baixada.`);
    } catch (e) { avisar(`Não foi possível baixar. ${e.message}`); }
  } };
  return ctx.tipo === 'total' ? [contato, confirmar, papel, planilha] : [contato, planilha];
}

/* opcoes: { regioes, cidades, redes, chaves } em pares [valor, texto], para os filtros visíveis.
   nomes: { campo: { valor: texto } } para os filtros que vêm do endereço (fonte, indicada por, link). */
export function ListaPessoas({ ctx, fixo = {}, inicial = {}, opcoes = {}, nomes = {}, aoMudar = null, aoAbrir = null, completa = false }) {
  let totalBase = null;
  const fonte = async (extra, pagina) => {
    const r = await dados.pessoas_listar(ctx.acesso, { ...fixo, ...extra }, pagina);
    // "4 de 11": o total sem os filtros que a pessoa ligou
    const temExtra = Object.keys(extra).some((k) => !(k in fixo));
    if (temExtra && totalBase == null) totalBase = (await dados.pessoas_listar(ctx.acesso, fixo, 1)).total;
    if (!temExtra) totalBase = r.total;
    return { total: r.total, total_sem_filtro: totalBase, pagina: r.pagina, paginas: Math.max(1, Math.ceil(r.total / (r.por_pagina || POR_PAGINA))), linhas: r.linhas };
  };
  const filtros = [
    { campo: 'situacao', nome: 'Celular', todos: 'Todos', opcoes: SITUACOES },
    { campo: 'papel', nome: 'Papel', todos: 'Todos', opcoes: PAPEIS },
  ];
  if (completa) {
    if (opcoes.regioes?.length) filtros.unshift({ campo: 'regiao', nome: 'Região', todos: 'Todas', opcoes: opcoes.regioes });
    if (opcoes.cidades?.length) filtros.splice(opcoes.regioes?.length ? 1 : 0, 0, { campo: 'municipio', nome: 'Cidade', todos: 'Todas', opcoes: opcoes.cidades });
    if (opcoes.redes?.length) filtros.push({ campo: 'rede', nome: 'Rede social', todos: 'Todas', opcoes: opcoes.redes });
    if (opcoes.chaves?.length && !fixo.chave) filtros.push({ campo: 'chave', nome: 'Número', todos: 'Todas as pessoas', opcoes: opcoes.chaves });
  }
  let lista;
  lista = Lista({
    fonte, filtros, inicial, aoMudar, aoAbrir, rotuloBusca: 'Buscar por nome ou celular',
    rotuloFiltro: (campo, valor) => (campo === 'texto' ? `Nome ou celular: ${valor}` : rotulo(campo, valor, nomes)),
    colunas: [
      { campo: 'nome', nome: 'Nome', principal: true },
      { campo: 'municipio', nome: 'Cidade', formato: (l) => `${esc(l.municipio)} - ${esc(l.uf)}` },
      { campo: 'situacao', nome: 'Celular', formato: (l) => `<span class="situacao ${esc(l.situacao)}">${esc(textoDe(SITUACOES, l.situacao))}</span>` },
      { campo: 'papel', nome: 'Papel', formato: (l) => esc(textoDe(PAPEIS, l.papel)) },
      { campo: 'entrada_em', nome: 'Entrada', formato: (l) => esc(fDataHora.format(new Date(l.entrada_em))) },
      { campo: 'indicado_por_nome', nome: 'Indicada por' },
    ],
    acoes: acoesDo(ctx, () => lista.recarregar()),
  });
  return lista;
}
