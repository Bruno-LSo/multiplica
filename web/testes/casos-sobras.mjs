/* web/testes/casos-sobras.mjs
   Casos montados à mão da regra das sobras (Resolução TSE 23.677/2021, arts. 8º, 11 e 12-A), com a conta escrita.
   Usados por onda-b22.test.mjs (modo exemplo) e pela prova 70 do banco.
   lista = [nome, votos, votos dos candidatos]. fases = [lista, fase] das cadeiras que não saíram pelo quociente, na ordem. */
const cen = (vagas, ...listas) => ({ vagas, nossa: 0, listas: listas.map(([nome, votos, candidatos]) => ({ nome, votos, ...(candidatos ? { candidatos } : {}) })) });

export const CASOS = [
  // 10.000 votos em 10 vagas: quociente 1.000; mínimos: candidato 100 e 200, lista 800.
  // Quociente partidário: A 5, B 3, C 1. Sobra 1 vaga. Médias: A 5.200/6 = 866,7; B 3.000/4 = 750; C 1.800/2 = 900.
  // O próximo candidato de cada lista tem 200 votos ou mais. A vaga é de C, pela maior média.
  { nome: 'fase das exigências comum', par: cen(10, ['A', 5200, [900, 800, 700, 600, 500, 250]], ['B', 3000, [900, 700, 500, 300]], ['C', 1800, [900, 300]]),
    quociente: 1000, cadeiras: [5, 3, 2], fases: [['C', 'exigencias', 900]] },
  // Os mesmos votos. C tem 80% do quociente, mas o 2º candidato dela tem 150 votos, menos que 200.
  // Fica entre A (866,7) e B (750): a vaga é de A.
  { nome: 'lista com 80% sem candidato de 20%', par: cen(10, ['A', 5200, [900, 800, 700, 600, 500, 250]], ['B', 3000, [900, 700, 500, 300]], ['C', 1800, [900, 150]]),
    quociente: 1000, cadeiras: [6, 3, 1], fases: [['A', 'exigencias', 5200 / 6]] },
  // Os mesmos votos. O próximo de A tem 190, o de B 180 e o de C 150: ninguém tem 200.
  // Fase final, com todas as listas e sem votação mínima: a maior média é a de C, 900.
  { nome: 'ninguém cumpre as exigências', par: cen(10, ['A', 5200, [900, 800, 700, 600, 500, 190]], ['B', 3000, [900, 700, 500, 180]], ['C', 1800, [900, 150]]),
    quociente: 1000, cadeiras: [5, 3, 2], fases: [['C', 'final', 900]] },
  // 3.000 votos em 3 vagas: quociente 1.000 e nenhuma lista chega nele. Mínimos: lista 800, candidato 200.
  // 1ª vaga: A 900 e B 850 cumprem; vence A. 2ª: o próximo de A tem 100; vence B. 3ª: ninguém cumpre.
  // Fase final: A 900/2 = 450; B 850/2 = 425; C 700/1 = 700; D 550/1 = 550. Vence C, com um candidato de 90 votos.
  // Pela regra revogada (os mais votados), D ficaria com 1 vaga: os candidatos dela têm 500 e 40 votos.
  { nome: 'nenhuma lista com quociente', par: cen(3, ['A', 900, [300, 100]], ['B', 850, [250, 100]], ['C', 700, [90, 80]], ['D', 550, [500, 40]]),
    quociente: 1000, cadeiras: [1, 1, 1, 0], fases: [['A', 'exigencias', 900], ['B', 'exigencias', 850], ['C', 'final', 700]] },
  // Os votos do 1º caso. A tem quociente partidário 5, mas só 3 candidatos com 100 votos: 2 vagas vão às sobras.
  // Pelo quociente saem A 3, B 3 e C 1. Restam 3 vagas. A média de A divide por 5 + 1, e não por 3 + 1.
  // 1ª: A não tem candidato de 200; B 3.000/4 = 750; C 1.800/2 = 900. Vence C. 2ª: o próximo de C tem 100; vence B, com 750.
  // 3ª: o próximo de B tem 50; ninguém cumpre. Fase final: A 5.200/6 = 866,7; B 3.000/5 = 600; C 1.800/3 = 600. Vence A.
  { nome: 'vaga do quociente sem candidato de 10%', par: cen(10, ['A', 5200, [2000, 500, 300, 90, 80]], ['B', 3000, [800, 500, 300, 250, 50]], ['C', 1800, [900, 300, 100]]),
    quociente: 1000, cadeiras: [4, 4, 2], fases: [['C', 'exigencias', 900], ['B', 'exigencias', 750], ['A', 'final', 5200 / 6]] },
  // Quociente 1.000. Quociente partidário: B 1, A 3, C 5. Sobra 1 vaga. C não tem mais candidato de 200.
  // B 1.500/2 = 750 e A 3.000/4 = 750: empate de médias. A tem mais votos e fica com a vaga (art. 11, § 6º).
  { nome: 'empate de médias: a lista com mais votos', par: cen(10, ['B', 1500, [700, 600]], ['A', 3000, [900, 700, 500, 300]], ['C', 5500, [2000, 500, 300, 200, 150, 90]]),
    quociente: 1000, cadeiras: [1, 4, 5], fases: [['A', 'exigencias', 750]] },
  // A e B têm 1.500 votos e média 750. O candidato da vez tem 300 votos em A e 400 em B: a vaga é de B (art. 11, § 7º).
  { nome: 'empate de médias e de votos: o candidato com mais votos', par: cen(10, ['A', 1500, [800, 300]], ['B', 1500, [700, 400]], ['C', 7000, [2000, 900, 800, 700, 600, 500, 400, 90]]),
    quociente: 1000, cadeiras: [1, 2, 7], fases: [['B', 'exigencias', 750]] },
  // Sem os votos dos candidatos, a lista conta como se tivesse candidatos com o mínimo: só vale o corte de 80%.
  // 1.000 votos em 1 vaga e 3 listas: quociente 1.000; ninguém chega a 800. Fase final: 400, 350 e 250. Vence A.
  { nome: 'sem candidatos informados e ninguém com 80%', par: cen(1, ['A', 400], ['B', 350], ['C', 250]), quociente: 1000, cadeiras: [1, 0, 0], fases: [['A', 'final', 400]] },
];

// confere 1 resposta de cenario_calcular contra o caso
export function diferencas(r, c) {
  const nomes = c.par.listas.map((l) => l.nome), sobras = r.por_cadeira.filter((x) => x.fase !== 'quociente');
  const erros = [];
  const igual = (a, b, o) => { if (JSON.stringify(a) !== JSON.stringify(b)) erros.push(`${o}: ${JSON.stringify(a)}, esperado ${JSON.stringify(b)}`); };
  igual(r.quociente, c.quociente, 'quociente');
  igual(r.listas.map((l) => l.cadeiras), c.cadeiras, 'cadeiras');
  igual(sobras.map((x) => [nomes[x.lista], x.fase]), c.fases.map(([l, f]) => [l, f]), 'fases');
  sobras.forEach((x, i) => { if (Math.abs(x.media - (c.fases[i]?.[2] ?? NaN)) > 1e-6) erros.push(`média ${x.media}`); });
  igual(r.por_cadeira.length, c.par.vagas, 'total de cadeiras');
  return erros;
}

// cenários sorteados, com e sem candidatos, sempre os mesmos
export function sorteados(quantos) {
  let s = 20261231;
  const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); };
  return Array.from({ length: quantos }, (_, k) => {
    const n = 2 + rnd(8), teto = [900, 40000, 3000000][k % 3];
    return { vagas: 1 + rnd(94), nossa: rnd(n), listas: Array.from({ length: n }, (_, i) => {
      const votos = 1 + rnd(teto), candidatos = [];
      let resta = votos;
      for (let j = rnd(4) ? rnd(40) : 0; j > 0 && resta > 0; j--) { const v = rnd(Math.ceil(resta / (1 + rnd(12)))); candidatos.push(v); resta -= v; }
      return { nome: `Lista ${i}`, votos, ...(candidatos.length ? { candidatos } : {}) };
    }) };
  });
}
