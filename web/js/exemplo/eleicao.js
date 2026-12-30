/* web/js/exemplo/eleicao.js
   Ano da próxima eleição do cargo no modo exemplo. A regra é a de multiplica.eleicao_proxima (migração 80): a tela nunca faz
   esta conta, ela recebe o ano em listas_cadastro(). A prova 62 do banco compara as 2 contas, em todo cargo e em 9 anos.
   Sem dependência de tela: os testes importam este arquivo. */
// eleicao_faixa (migração 85): os anos que a criação e Mudar dados aceitam
export function eleicaoFaixa(dia) {
  const hoje = Number(dia.slice(0, 4));
  return { de: hoje, ate: hoje + 8 };
}
// abrangencia: municipio, uf, pais ou entidade (conselho e eleição interna, sem calendário nacional: vale o ano do dia). dia: AAAA-MM-DD, no horário de Brasília
export function eleicaoProxima(abrangencia, dia) {
  if (abrangencia === 'entidade') return Number(dia.slice(0, 4));
  const resto = abrangencia === 'municipio' ? 0 : 2;
  let ano = Number(dia.slice(0, 4));
  while (ano % 4 !== resto) ano++;
  // o 1º domingo de outubro ainda é dia da eleição do ano
  const domingo = 1 + (7 - new Date(Date.UTC(ano, 9, 1)).getUTCDay()) % 7;
  return dia <= `${ano}-10-0${domingo}` ? ano : ano + 4;
}
