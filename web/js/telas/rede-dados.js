/* web/js/telas/rede-dados.js
   O que a tela Rede e a busca pedem ao banco mais de 1 vez, guardado enquanto vale: os municípios com pessoas, as
   regiões, a pessoa do login e a contagem de cada filtro. esquecer() limpa tudo depois de uma mudança. */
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

// mapa_dados de todas as pessoas do perfil: base do mapa, do filtro Cidade e da busca
export const mapaBase = (ctx) => uma(`mapa:${ctx.acesso}`, () => dados.mapa_dados(ctx.acesso, 'rede_total'));
export const cidadesDaRede = async (ctx) => [...(await mapaBase(ctx)).municipios].sort((a, b) => compararNomes(a.nome, b.nome)).map((m) => [m.cod, `${m.nome} - ${m.uf}`]);
export const regioesDaRede = (ctx) => uma(`regioes:${ctx.acesso}`, () => dados.regiao_listar(ctx.acesso));

// total de pessoas de um filtro, pela mesma função da Lista
const nomeDaConta = (ctx, filtro) => `conta:${ctx.acesso}:${JSON.stringify(Object.entries(normalizar(filtro)).sort())}`;
export const contar = (ctx, filtro) => uma(nomeDaConta(ctx, filtro), () => dados.pessoas_listar(ctx.acesso, normalizar(filtro), 1).then((r) => r.total));
// a Lista já trouxe o total: não pede de novo
export const guardarConta = (ctx, filtro, total) => guardado.set(nomeDaConta(ctx, filtro), Promise.resolve(total));

// Perfil sem "ver dados pessoais" recebe as pessoas sem nome. Para ele não há busca por nome: achar 0 ou 1 diria se a
// pessoa está na rede. Quando a busca não acha ninguém, a lista sem filtro diz qual é o caso, 1 vez só.
export async function semNomes(ctx, linhas, buscou = false) {
  if (ctx.semNomes === undefined && !linhas.length && buscou) linhas = (await dados.pessoas_listar(ctx.acesso, {}, 1)).linhas;
  if (ctx.semNomes === undefined && linhas.length) ctx.semNomes = linhas.every((l) => !l.nome);
  return !!ctx.semNomes;
}
// pessoas_listar com texto. A versão 7 do banco recusa a busca desse perfil: vale como "não vê nomes", não como falha.
export async function buscarPessoas(ctx, filtro, pagina = 1) {
  try { return await dados.pessoas_listar(ctx.acesso, filtro, pagina); } catch (e) {
    if (!filtro.texto || e.codigo !== 'sem_permissao') throw e;
    ctx.semNomes = true;
    return { total: 0, linhas: [] };
  }
}

// a fila de pedidos: cada leitura entra no Histórico, então a contagem usa a última
export const contarPedidos = (ctx) => uma(`pedidos:${ctx.acesso}`, () => dados.titular_listar(ctx.acesso).then((r) => r.total ?? r.linhas.length));
export const guardarPedidos = (ctx, n) => guardado.set(`pedidos:${ctx.acesso}`, Promise.resolve(n));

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
