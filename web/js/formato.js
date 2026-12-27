/* web/js/formato.js
   O único lugar que escreve número, percentual, reais, data e hora, e que lê número digitado. Tela, planilha e busca chamam daqui.
   Data e hora saem no fuso de Brasília, o mesmo que o banco usa para contar as entradas do dia: 23h30 é o mesmo dia no
   celular, no gráfico e na planilha. testes/formato.test.mjs falha se outra tela formatar por conta própria.
   Sem dependência de tela: os testes do Node importam este arquivo. O convite público não carrega este arquivo. */
import { colarReais, digitos } from './regras.js';

const numero = (opcoes) => { const f = new Intl.NumberFormat('pt-BR', opcoes); return (n) => f.format(n); };
const casas = (min, max = min) => ({ minimumFractionDigits: min, maximumFractionDigits: max });

/* ---------- número ---------- */
export const fNum = numero();
export const plural = (n, um, varios) => `${fNum(n)} ${n === 1 ? um : varios}`;
// número que a pessoa digitou com vírgula: até 2 casas
export const fDecimal = numero(casas(0, 2));
// índice de -1 a 1
export const fIndice = numero(casas(2));
const umaCasa = numero(casas(1));
const doisAlgarismos = numero({ maximumSignificantDigits: 2 });
// taxa: 1 casa a partir de 1; abaixo disso, 2 algarismos (0,017), para cidade grande não virar 0,0
export const fTaxa = (v) => (v > 0 && v < 1 ? doisAlgarismos : umaCasa)(v);
// 2 taxas lado a lado que são diferentes não saem com o mesmo texto: entram mais casas, até 4
const maisCasas = [2, 3, 4].map((n) => numero(casas(n)));
export function fTaxas(a, b) {
  const f = a === b || fTaxa(a) !== fTaxa(b) ? fTaxa : maisCasas.find((x) => x(a) !== x(b)) || maisCasas.at(-1);
  return [f(a), f(b)];
}
// percentual com 1 casa. O arredondamento não engana nas pontas: só dá 100,0% com tudo e só dá 0,0% com nada.
export function fPercentual(v) {
  if (v > 0 && v < 0.05) return 'menos de 0,1%';
  return `${umaCasa(v < 100 ? Math.min(v, 99.9) : v)}%`;
}

/* ---------- reais ---------- */
const duasCasas = numero(casas(2));
export const fReais = (n) => colarReais(`R$ ${duasCasas(n ?? 0)}`);
// célula de valor na planilha: sem ponto de milhar e sem R$, para o Excel somar
export const fReaisPlanilha = numero({ ...casas(2), useGrouping: false });
export const centavos = (n) => Math.round((n || 0) * 100) / 100;

/* ---------- data e hora ---------- */
const FUSO = 'America/Sao_Paulo';
const data = (opcoes, idioma = 'pt-BR') => { const f = new Intl.DateTimeFormat(idioma, { timeZone: FUSO, ...opcoes }); return (quando) => f.format(new Date(quando)); };
const DIA = { day: '2-digit', month: '2-digit' }, HORA = { hour: '2-digit', minute: '2-digit' };
const SO_DIA = /^\d{4}-\d{2}-\d{2}$/;
// o dia de um instante, como aaaa-mm-dd
export const diaDe = data({}, 'en-CA');
export const hoje = () => diaDe(Date.now());
// dd/mm/aaaa. Serve ao dia (aaaa-mm-dd) e ao instante: o banco manda o instante em UTC, e às 22h o dia de lá já é o seguinte.
export const fData = (quando) => (quando ? (SO_DIA.test(quando) ? quando : diaDe(quando)).split('-').reverse().join('/') : '');
export const fDia = (dia) => fData(dia).slice(0, 5); // dd/mm
export const fDataHora = data({ ...DIA, ...HORA }); // dd/mm, hh:mm
export const fDataHoraFrase = (quando) => fDataHora(quando).replace(', ', ' às ');
const comAno = data({ ...DIA, year: 'numeric', ...HORA });
export const fDataHoraPlanilha = (quando) => (quando ? comAno(quando).replace(',', '') : '');

/* ---------- lista e ordem ---------- */
const emLista = new Intl.ListFormat('pt-BR');
export const fLista = (nomes) => emLista.format(nomes); // "Equipe, Gastos e Perfis"
const alfabeto = new Intl.Collator('pt-BR');
export const compararNomes = (a, b) => alfabeto.compare(a || '', b || '');

/* ---------- campo de número: a máscara enquanto digita e a leitura ---------- */
const semZeros = (entrada, maximo) => digitos(entrada).replace(/^0+(?=\d)/, '').slice(0, maximo);
// inteiro: 2400000 vira 2.400.000
export const mascaraInteiro = (entrada) => { const d = semZeros(entrada, 12); return d ? fNum(Number(d)) : ''; };
export const lerInteiro = (entrada) => { const d = digitos(entrada); return d ? Number(d) : null; };
// "0,5" vira 0.5 e "1.000" vira 1000; vazio é null e texto que não é número é NaN
export const lerDecimal = (entrada) => { const t = String(entrada ?? '').trim(); if (!t) return null; const v = Number(t.replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
// reais: a pessoa digita só números e o campo mostra 1.250,50 (os 2 últimos são os centavos). Grava o número 1250.5.
export const mascaraReais = (entrada) => { const d = semZeros(entrada, 11); return d ? duasCasas(Number(d) / 100) : ''; };
export function normReais(entrada, { zero = false } = {}) {
  const d = digitos(entrada);
  if (!d) return { erro: 'Digite o valor em reais.' };
  const v = Number(d) / 100;
  if (!zero && v <= 0) return { erro: 'O valor precisa ser maior que zero.' };
  return { valor: v, rotulo: fReais(v) };
}
