/* web/js/telas/geo.js
   Malha dos municípios: carrega web/dados/geo/<UF>.json só quando o mapa pede, e desenha em SVG
   com uma projeção de Mercator simples (sem biblioteca). Cada município tem nome e população: do Censo 2022,
   ou da estimativa do IBGE quando a malha traz o ano (município criado depois do Censo e os que cederam área a ele).
   As contas de escala e de faixas não dependem da tela: os testes do Node importam este arquivo. */

// os 2 primeiros dígitos do código IBGE dizem a UF
const UF_DO_CODIGO = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' };
export const ufDoCodigo = (cod) => UF_DO_CODIGO[String(cod).slice(0, 2)] || null;

const cache = new Map();
export function carregarUf(uf) {
  if (!cache.has(uf)) {
    cache.set(uf, fetch(new URL(`../../dados/geo/${uf}.json`, import.meta.url)).then((r) => {
      if (!r.ok) throw new Error(`Não foi possível carregar o mapa de ${uf}.`);
      return r.json();
    }).catch((e) => { cache.delete(uf); throw e; }));
  }
  return cache.get(uf);
}

// código IBGE → "Campinas - SP". Sem a malha, o código fica sem nome
export async function nomesDosMunicipios(cods) {
  const ufs = [...new Set(cods.map(ufDoCodigo).filter(Boolean))];
  const malhas = await Promise.all(ufs.map((uf) => carregarUf(uf).catch(() => ({ features: [] }))));
  return new Map(malhas.flatMap((g) => g.features.map((f) => [f.id, `${f.properties.nome} - ${ufDoCodigo(f.id)}`])));
}

const merc = ([lon, lat]) => [lon, -Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI)];
const aneis = (g) => (g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []);

// limites projetados de um conjunto de municípios
export function limites(features) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of features) for (const anel of aneis(f.geometry)) for (const p of anel) {
    const [x, y] = merc(p);
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

const decimo = (n) => Math.round(n * 10) / 10;
// caminho SVG do município, já na escala do quadro de largura w
export function caminho(f, lim, w) {
  const k = w / (lim.x1 - lim.x0);
  return aneis(f.geometry).map((anel) => 'M' + anel.map((p) => { const [x, y] = merc(p); return `${decimo((x - lim.x0) * k)},${decimo((y - lim.y0) * k)}`; }).join('L') + 'Z').join('');
}
export const alturaDe = (lim, w) => Math.ceil((w * (lim.y1 - lim.y0)) / (lim.x1 - lim.x0));

// até 5 faixas de valor acima de zero, do menor para o maior. [de, até], com "até" incluído.
// Contagem: faixas inteiras de mesmo tamanho (1 a 10, 11 a 20). Taxa: faixas iguais de 0 ao maior valor.
export function faixas(valores, n = 5) {
  const v = valores.filter((x) => x > 0);
  if (!v.length) return [];
  const max = Math.max(...v);
  if (v.every(Number.isInteger)) {
    const passo = Math.ceil(max / n);
    return Array.from({ length: Math.ceil(max / passo) }, (_, i) => [i * passo + 1, Math.min(max, (i + 1) * passo)]);
  }
  return Array.from({ length: n }, (_, i) => [(max * i) / n, (max * (i + 1)) / n]);
}
export const faixaDe = (valor, fx) => (valor > 0 ? fx.findIndex(([, b]) => valor <= b + 1e-9) : -1);

// pessoas por 1.000 habitantes (a tela mostra com 1 casa decimal)
export const porMil = (pessoas, populacao) => (populacao > 0 ? (pessoas / populacao) * 1000 : 0);
