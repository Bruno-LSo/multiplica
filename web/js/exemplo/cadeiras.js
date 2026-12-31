/* web/js/exemplo/cadeiras.js
   Só no modo exemplo: faz o papel de regra_eleitoral e de cadeiras_distribuir (migração 86). Na aplicação de verdade,
   quem conta é o banco. A prova 70 do banco compara as 2 contas em cenários sorteados. */
export const REGRAS = [{ desde_eleicao: 2024, candidato_quociente: 10, lista_sobras: 80, candidato_sobras: 20,
  fonte: 'Resolução TSE 23.677/2021, arts. 8º, 11 e 12-A, e Código Eleitoral, art. 109',
  fonte_url: 'https://www.tse.jus.br/legislacao/compilada/res/2021/resolucao-no-23-677-de-16-de-dezembro-de-2021' }];
export const regraDe = (ano) => REGRAS.filter((r) => r.desde_eleicao <= ano).at(-1) || REGRAS[0];
export const minimo = (qe, pct) => Math.ceil((qe * pct) / 100);

/* candidatos: 1 item por lista, com os votos nominais do maior para o menor, ou null quando não informados.
   Fases: quociente (art. 8º), exigencias (art. 11, § 2º) e final (art. 11, § 4º). */
export function distribuirCadeiras(votos, vagas, candidatos, regra) {
  const validos = votos.reduce((s, v) => s + v, 0), bruto = validos / vagas;
  const qe = Math.max(1, bruto - Math.floor(bruto) > 0.5 ? Math.ceil(bruto) : Math.floor(bruto));
  const minLista = minimo(qe, regra.lista_sobras), minSobras = minimo(qe, regra.candidato_sobras);
  const qp = votos.map((v) => Math.floor(v / qe));
  const pelo_quociente = qp.map((q, i) => (candidatos[i] ? Math.min(q, candidatos[i].filter((v) => v >= minimo(qe, regra.candidato_quociente)).length) : q));
  const cadeiras = [...pelo_quociente], lugares = qp.map((q) => q + 1);
  const por_cadeira = pelo_quociente.flatMap((q, i) => Array.from({ length: q }, (_, k) => ({ lista: i, fase: 'quociente', media: null, votos_candidato: candidatos[i]?.[k] ?? null })));
  const daVez = (i) => candidatos[i]?.[cadeiras[i]] ?? 0;
  const vence = (i, m) => (votos[i] * lugares[m] - votos[m] * lugares[i]) || (votos[i] - votos[m]) || (daVez(i) - daVez(m));
  let fase = 'exigencias';
  while (por_cadeira.length < vagas) {
    let m = -1;
    votos.forEach((v, i) => {
      if (fase === 'exigencias' && (v < minLista || (candidatos[i] && daVez(i) < minSobras))) return;
      if (m < 0 || vence(i, m) > 0) m = i;
    });
    if (m < 0) { fase = 'final'; continue; }
    por_cadeira.push({ lista: m, fase, media: votos[m] / lugares[m], votos_candidato: candidatos[m]?.[cadeiras[m]] ?? null });
    cadeiras[m]++; lugares[m]++;
  }
  return { validos, qe, qp, pelo_quociente, cadeiras, por_cadeira };
}
