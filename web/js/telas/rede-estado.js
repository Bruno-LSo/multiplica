/* web/js/telas/rede-estado.js
   O estado da tela Rede, num lugar só: a visão, os filtros, a fila de pedidos e a medida do mapa. Vai inteiro no
   endereço (#/rede?visao=lista&cidade=...), para o Voltar do navegador desfazer a última mudança.
   Lista, Quem trouxe quem e Mapa aceitam o mesmo filtro no banco. Os grupos somam: chaves é uma lista.
   A fila de pedidos é da Lista: sair dela desliga a fila.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { CAMPOS, doEndereco, paraEndereco, limpar } from './filtros.js';

// filtros de 1 toque: o campo e o valor que cada um liga. chave: o número do banco (metricas) que dá o nome
export const TOQUES = [
  { id: 'liderancas', chave: 'liderancas', campo: 'chaves', valor: 'liderancas' },
  { id: 'novos', chave: 'novos_7d', campo: 'chaves', valor: 'novos_7d' },
  { id: 'confirmar', chave: 'pendentes', campo: 'situacao', valor: 'pendente' },
  { id: 'chamar', chave: 'sem_contato', campo: 'chaves', valor: 'sem_contato' },
];
const DA_SITUACAO = { pendentes: 'pendente', confirmados: 'confirmado' };

// O mesmo filtro escrito de 1 jeito só: os grupos em chaves, e o grupo que é situação do celular em situacao.
export function normalizar(filtro) {
  const { chave, chaves = [], ...f } = limpar(filtro);
  const grupos = new Set([...(chave ? [chave] : []), ...chaves].filter((c) => !['rede_total', 'cidades'].includes(c)));
  for (const c of grupos) if (DA_SITUACAO[c] && (!f.situacao || f.situacao === DA_SITUACAO[c])) { f.situacao = DA_SITUACAO[c]; grupos.delete(c); }
  return grupos.size ? { ...f, chaves: [...grupos].sort() } : f;
}

export function lerEstado(params, visoes) {
  const p = new URLSearchParams(params);
  const visao = visoes.find((v) => v.chave === p.get('visao'))?.chave || visoes[0]?.chave;
  const pedidos = p.get('pedidos') === '1' && visao === 'lista';
  return { visao, filtro: pedidos ? {} : normalizar(doEndereco(p)), pedidos, porMil: p.get('indicador') === 'por_mil' };
}
export function escreverEstado({ visao, filtro, pedidos, porMil }) {
  const p = new URLSearchParams({ visao });
  for (const [k, v] of new URLSearchParams(paraEndereco(filtro))) p.set(k, v);
  if (pedidos) p.set('pedidos', '1');
  if (porMil) p.set('indicador', 'por_mil');
  return p;
}

// o filtro está ligado com este valor? Em chaves, o valor é 1 dos grupos
export const ligado = (filtro, campo, valor) => (campo === 'chaves' ? !!filtro.chaves?.includes(valor) : filtro[campo] === valor);

// liga (valor) ou desliga (vazio) 1 filtro. Em chaves, sem tirar, o grupo entra ao lado dos outros.
// A fila de pedidos não aceita filtro: ligar um filtro sai dela.
export function comFiltro(estado, campo, valor, tirar = false) {
  const filtro = { ...estado.filtro };
  if (campo === 'chaves') filtro.chaves = (filtro.chaves || []).filter((c) => c !== valor).concat(tirar ? [] : valor);
  else if (valor && !tirar) filtro[campo] = valor;
  else delete filtro[campo];
  return { ...estado, pedidos: false, filtro: normalizar(filtro) };
}
export const temFiltro = ({ filtro, pedidos }) => pedidos || Object.keys(filtro).length > 0;
// cada filtro ligado, 1 a 1: 2 grupos são 2 filtros
export const separados = (filtro) => Object.entries(filtro).flatMap(([c, v]) => (Array.isArray(v) ? v.map((x) => [c, x]) : [[c, v]]));
export const nomeDoCampo = (campo) => CAMPOS.find((c) => c.campo === campo)?.nome || campo;
