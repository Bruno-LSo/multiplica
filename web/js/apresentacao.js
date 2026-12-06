/* web/js/apresentacao.js
   Textos que a tela monta com a saída de apresentacao() do banco. Quem decide o que aparece de Partido ou Frente
   é o banco: a tela só mostra o que veio. Na Frente, o banco não manda partido nem número de urna.
   Sem dependência de tela: os testes do Node importam este arquivo. */

// "Deputada Estadual · SP · 99123 · PEX"
export function linhaCandidatura(c = {}) {
  const lugar = c.municipio || (c.ufs || []).join(', ');
  return [c.cargo, lugar, c.numero, c.partido?.sigla].filter(Boolean).join(' · ');
}

// Quem guarda e quem vê o cadastro (PROJETO.md, 8.6). O banco manda pronto em quem_ve depois do login próprio;
// até lá, a tela monta com a candidatura e a organização que convite_abrir já manda.
export function textoQuemVe(conv = {}) {
  if (conv.quem_ve) return conv.quem_ve;
  const a = conv.apresentacao || {};
  const nome = a.candidatura?.nome_urna || a.candidatura?.nome || 'esta candidatura';
  const base = `Quem guarda e quem vê o seu cadastro: a candidatura de ${nome}`;
  if (a.contexto === 'partido' && a.organizacao?.nome) return `${base} e o ${a.organizacao.nome}, que coordena a candidatura.`;
  if (a.contexto === 'frente') return a.organizacao?.nome ? `${base} e ${a.organizacao.nome}, que coordena a candidatura.` : `${base} e a coordenação da candidatura.`;
  return `${base}.`;
}

// Linha de apoio do convite: "Com o apoio de Marta Quintela" na Frente; a marca no Partido.
export function textoOrganizacao(a = {}) {
  if (!a.organizacao?.nome) return '';
  return a.contexto === 'frente' ? `Com o apoio de ${a.organizacao.nome}` : a.organizacao.nome;
}
