/* web/js/exibicao.js
   A parte de apresentacao.js que só as telas internas usam: as escolhas de exibição da organização, quem muda os
   dados da candidatura e a linha "Nome completo". Fica fora de apresentacao.js para não pesar no convite.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { esc } from './util.js';

// O que aparece da organização (D21, D23): o mesmo texto na Marca e ao criar. A Frente nasce com "nada"; o Partido, com a marca.
const ROTULO = 'O que aparece para os candidatos e no convite';
const NADA = 'Nada: a organização não aparece para os candidatos nem no convite';
const EXIBICOES = {
  frente: [['marca', 'A marca da Frente'], ['responsavel', 'O nome do responsável'], ['nada', NADA]],
  partido: [['marca', 'A marca do Partido'], ['nada', NADA]],
};
const INICIAL = { frente: 'nada', partido: 'marca' };
export const grupoExibicao = (tipo, atual = INICIAL[tipo]) => `<fieldset class="campo grupo-exibicao"><legend>${esc(ROTULO)}</legend><div class="caixas">${
  EXIBICOES[tipo].map(([k, n]) => `<label class="caixa"><input type="radio" name="exibicao" value="${k}" ${k === atual ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>`;

// Ajustes: quem muda partido, cargo, UF, município e número.
export const quemMudaDados = (org) => (org ? 'Quem muda estes dados é a organização.' : 'Quem muda estes dados é a administração.');

// Nome completo só quando é diferente do nome que aparece; o banco só manda a quem pode ver (D22).
export const nomeCompletoDiferente = (l = {}) => (l.nome_completo && l.nome_completo !== l.nome ? l.nome_completo : null);
export const linhaNomeCompleto = (l = {}) => (nomeCompletoDiferente(l) ? `<div><dt>Nome completo</dt><dd>${esc(l.nome_completo)}</dd></div>` : '');
