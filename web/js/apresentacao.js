/* web/js/apresentacao.js
   O único lugar da web que decide o que aparece da organização e do nome de uma pessoa. Quem decide de fato é o banco:
   a tela só mostra o que veio. Organização: apresentacao() devolve organizacao nula quando o Partido ou a Frente
   escolheu "nada" (D21, D23); meus_acessos só traz o nome da organização para quem é membro dela.
   Na Frente, o banco não manda partido nem número de urna. Nome: o banco manda em nome o nome que aparece e, onde
   pode, nome_completo (D22). A web não monta nome.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { esc } from './util.js';

// "Deputada Estadual · SP · 99123 · PEX"
export function linhaCandidatura(c = {}) {
  const lugar = c.municipio || (c.ufs || []).join(', ');
  return [c.cargo, lugar, c.numero, c.partido?.sigla].filter(Boolean).join(' · ');
}

// Nome da organização que esta tela pode mostrar, ou nulo. a: saída de apresentacao(); acesso: linha de meus_acessos.
export const organizacaoVisivel = ({ a = null, acesso = null } = {}) => a?.organizacao?.nome || acesso?.organizacao || null;

// Quem guarda e quem vê o cadastro (PROJETO.md, 8.6). O banco manda pronto em quem_ve, já sem a organização com "nada".
// Sem quem_ve, a tela monta com a candidatura e a organização que convite_abrir manda.
export function textoQuemVe(conv = {}) {
  if (conv.quem_ve) return conv.quem_ve;
  const a = conv.apresentacao || {};
  const nome = a.candidatura?.nome_urna || a.candidatura?.nome || 'esta candidatura';
  const base = `Quem guarda e quem vê o seu cadastro: a candidatura de ${nome}`;
  const org = organizacaoVisivel({ a });
  if (a.contexto === 'partido' && org) return `${base} e o ${org}, que coordena a candidatura.`;
  if (a.contexto === 'frente') return org ? `${base} e ${org}, que coordena a candidatura.` : `${base} e a coordenação da candidatura.`;
  return `${base}.`;
}

// Linha de apoio do convite: "Com o apoio de Marta Quintela" na Frente; a marca no Partido; nada sem organização.
export function textoOrganizacao(a = {}) {
  const org = organizacaoVisivel({ a });
  if (!org) return '';
  return a.contexto === 'frente' ? `Com o apoio de ${org}` : org;
}

// O que aparece da organização (D21, D23): as escolhas de cada tipo, com o mesmo texto na Marca e ao criar.
// A Frente nasce com "nada"; o Partido, com a marca.
export const ROTULO_EXIBICAO = 'O que aparece para os candidatos e no convite';
const TEXTO_NADA = 'Nada: a organização não aparece para os candidatos nem no convite';
export const EXIBICOES = {
  frente: [['marca', 'A marca da Frente'], ['responsavel', 'O nome do responsável'], ['nada', TEXTO_NADA]],
  partido: [['marca', 'A marca do Partido'], ['nada', TEXTO_NADA]],
};
export const EXIBICAO_INICIAL = { frente: 'nada', partido: 'marca' };
export const grupoExibicao = (tipo, atual = EXIBICAO_INICIAL[tipo]) => `<fieldset class="campo grupo-exibicao"><legend>${esc(ROTULO_EXIBICAO)}</legend><div class="caixas">${
  EXIBICOES[tipo].map(([k, n]) => `<label class="caixa"><input type="radio" name="exibicao" value="${k}" ${k === atual ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>`;

// Ajustes: quem muda partido, cargo, UF, município e número.
export const quemMudaDados = (org) => (org ? 'Quem muda estes dados é a organização.' : 'Quem muda estes dados é a administração.');

// Nome completo só quando é diferente do nome que aparece; o banco só manda a quem pode ver (D22).
export const nomeCompletoDiferente = (l = {}) => (l.nome_completo && l.nome_completo !== l.nome ? l.nome_completo : null);
// Linha "Nome completo" da ficha e das janelas.
export const linhaNomeCompleto = (l = {}) => (nomeCompletoDiferente(l) ? `<div><dt>Nome completo</dt><dd>${esc(l.nome_completo)}</dd></div>` : '');
