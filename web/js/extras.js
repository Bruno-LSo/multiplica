/* web/js/extras.js
   O que só alguns acessos têm a mais nas telas comuns. Nasce vazio. Quem o preenche é o código que a-mais.js pede ao
   servidor. Sem ele, as telas comuns ficam como estão.
   Sem dependência: os testes do Node importam este arquivo. */
export const EXTRAS = {
  arquivos: {}, icones: {}, resumo: {}, // por chave de tela
  destinos: [], permissoes: [], planilhas: [], // { depois, item }: a posição na lista comum
  acima: [], // (perfil) => true quando ele passa do teto de quem não é Acesso total (permissoes.js)
  historico: { acoes: {}, tipos: [], planilhas: {}, frases: {} },
};
// a lista comum com os itens a mais, cada um depois do seu vizinho. chaveDe lê a chave de um item.
export function comExtras(lista, extras, chaveDe = ([k]) => k) {
  const tudo = [...lista];
  for (const { depois, item } of extras) tudo.splice(tudo.findIndex((x) => chaveDe(x) === depois) + 1, 0, item);
  return tudo;
}
