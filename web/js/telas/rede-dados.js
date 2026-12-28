/* web/js/telas/rede-dados.js
   O que a tela Rede e a busca pedem ao banco mais de 1 vez, guardado enquanto vale: os municípios com pessoas, as
   regiões, a pessoa do login e a contagem de cada filtro. esquecer() limpa tudo depois de uma mudança.
   Os nomes dos números (metricas) não mudam durante o uso: ficam fora de esquecer(). */
import dados from '../dados.js';
import { compararNomes } from '../formato.js';
import { normalizar } from './rede-estado.js';

let guardado = new Map();
// 1 pedido por nome; o que falha não fica guardado
function uma(nome, pedir) {
  if (!guardado.has(nome)) {
    const dono = guardado;
    const p = pedir();
    dono.set(nome, p);
    p.catch(() => { if (dono.get(nome) === p) dono.delete(nome); });
  }
  return guardado.get(nome);
}
export const esquecer = () => { guardado = new Map(); };

// chave do número -> { rotulo, medida, lista }, como o banco escreve
let nomes = null;
export function metricas() {
  if (!nomes) { nomes = dados.metricas().then((l) => Object.fromEntries(l.map((m) => [m.chave, m]))); nomes.catch(() => { nomes = null; }); }
  return nomes;
}

// mapa_dados de todas as pessoas do perfil: base do mapa, do filtro Cidade e da busca
export const mapaBase = (ctx) => uma(`mapa:${ctx.acesso}`, () => dados.mapa_dados(ctx.acesso, 'rede_total'));
// { ano, fonte, endereco, municipios: { código: população } } de 1 UF, ou nulo no banco sem a função. Não muda durante o uso.
const populacoes = new Map();
export function populacaoDe(ctx, uf) {
  if (!populacoes.has(uf)) {
    const p = dados.populacao_listar(ctx.acesso, uf).catch((e) => { populacoes.delete(uf); if (e.codigo === 'funcao_ausente') return null; throw e; });
    populacoes.set(uf, p);
  }
  return populacoes.get(uf);
}
export const cidadesDaRede = async (ctx) => [...(await mapaBase(ctx)).municipios].sort((a, b) => compararNomes(a.nome, b.nome)).map((m) => [m.cod, `${m.nome} - ${m.uf}`]);
export const regioesDaRede = (ctx) => uma(`regioes:${ctx.acesso}`, () => dados.regiao_listar(ctx.acesso));

// total de pessoas de um filtro, pela mesma função da Lista
const nomeDaConta = (ctx, filtro) => `conta:${ctx.acesso}:${JSON.stringify(Object.entries(normalizar(filtro)).sort())}`;
export const contar = (ctx, filtro) => uma(nomeDaConta(ctx, filtro), () => dados.pessoas_listar(ctx.acesso, normalizar(filtro), 1).then((r) => r.total));
// a Lista já trouxe o total: não pede de novo
export const guardarConta = (ctx, filtro, total) => guardado.set(nomeDaConta(ctx, filtro), Promise.resolve(total));

// A pessoa ligada ao acesso (rede_abrir sem pessoa abre nela), ou null. Não muda durante o uso: fica fora de esquecer().
const pessoas = new Map();
export function minhaPessoa(ctx) {
  // a candidatura aberta pela organização entra sem pessoa (acesso_contexto)
  if (ctx.acesso === ctx.campanha_id) return Promise.resolve(null);
  if (!pessoas.has(ctx.acesso)) {
    const p = dados.rede_abrir(ctx.acesso).then((r) => r.pessoa?.id || null);
    pessoas.set(ctx.acesso, p);
    p.catch(() => pessoas.delete(ctx.acesso));
  }
  return pessoas.get(ctx.acesso);
}

// até n chamadas ao mesmo tempo. parar(): não começa outra.
export async function emLotes(itens, fazer, { n = 4, parar = () => false } = {}) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => { while (i < itens.length && !parar()) await fazer(itens[i++]); }));
}
