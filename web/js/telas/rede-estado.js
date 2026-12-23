/* web/js/telas/rede-estado.js
   O estado da tela Rede, num lugar só: a visão, os filtros, a fila de pedidos e a medida do mapa. Vai inteiro no
   endereço (#/rede?visao=lista&cidade=...), para o Voltar do navegador desfazer a última mudança.
   Aqui também mora o que cada função do banco aceita como filtro:
   - Lista: pessoas_listar aceita todos os campos de CAMPOS.
   - Quem trouxe quem: a tela conta cada ramo com pessoas_listar, por sub_rede_de e indicado_por.
   - Mapa: mapa_dados aceita 1 grupo de cada vez. O município é uma linha da resposta dele.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { CAMPOS, doEndereco, paraEndereco, limpar } from './filtros.js';

// filtros de 1 toque: o campo e o valor que cada um liga
export const TOQUES = [
  { id: 'liderancas', nome: 'Lideranças', campo: 'chave', valor: 'liderancas' },
  { id: 'novos', nome: 'Entraram em 7 dias', campo: 'chave', valor: 'novos_7d' },
  { id: 'confirmar', nome: 'Celular a confirmar', campo: 'situacao', valor: 'pendente' },
  { id: 'chamar', nome: 'Falta chamar', campo: 'chave', valor: 'sem_contato' },
];
// nome dos grupos (chave) sem pedir metricas ao banco só para escrever a etiqueta
export const GRUPOS = { liderancas: 'Lideranças', novos_7d: 'Entraram em 7 dias', novos_14d: 'Entraram em 14 dias', sem_contato: 'Falta chamar',
  liderancas_ativas: 'Lideranças ativas', diretas: 'Convidadas por você', pendentes: 'Celular a confirmar', confirmados: 'Celular confirmado' };
const DA_SITUACAO = { pendentes: 'pendente', confirmados: 'confirmado' };
const DO_GRUPO = { pendente: 'pendentes', confirmado: 'confirmados' };

// O mesmo filtro escrito de 1 jeito só. "Grupo: Celular a confirmar" e "Celular: A confirmar" contam as mesmas pessoas
// no banco; escrito como situação, ele soma com outro grupo.
export function normalizar(filtro) {
  const f = limpar(filtro);
  if (['rede_total', 'cidades'].includes(f.chave)) delete f.chave;
  if (DA_SITUACAO[f.chave] && (!f.situacao || f.situacao === DA_SITUACAO[f.chave])) { f.situacao = DA_SITUACAO[f.chave]; delete f.chave; }
  return f;
}

export function lerEstado(params, visoes) {
  const p = new URLSearchParams(params);
  const pedidos = p.get('pedidos') === '1';
  return { visao: visoes.find((v) => v.chave === p.get('visao'))?.chave || visoes[0]?.chave, filtro: pedidos ? {} : normalizar(doEndereco(p)), pedidos,
    porMil: p.get('indicador') === 'por_mil' };
}
export function escreverEstado({ visao, filtro, pedidos, porMil }) {
  const p = new URLSearchParams({ visao });
  for (const [k, v] of new URLSearchParams(paraEndereco(filtro))) p.set(k, v);
  if (pedidos) p.set('pedidos', '1');
  if (porMil) p.set('indicador', 'por_mil');
  return p;
}

const NOME_VISAO = { lista: 'na Lista', rede: 'nesta visão', mapa: 'no Mapa' };
/* Por que o controle do campo não funciona na visão, em texto curto para o próprio controle. Vazio: funciona.
   No mapa, situação e grupo são o mesmo parâmetro: com um ligado, o outro não soma. */
export function motivo(visao, campo, filtro = {}) {
  const nao = `não vale ${NOME_VISAO[visao]}`;
  if (visao === 'rede') return ['indicado_por', 'pedidos'].includes(campo) ? nao : '';
  if (visao !== 'mapa' || campo === 'municipio') return '';
  if (campo === 'chave') return filtro.situacao ? 'não soma com Celular no Mapa' : '';
  if (campo === 'situacao') return filtro.chave ? 'não soma com outro grupo no Mapa' : '';
  return nao;
}
// campos ligados que a visão não aceita: ela não mostra número nenhum enquanto houver 1
export function naoAceitos(visao, { filtro, pedidos }) {
  const ruins = Object.keys(filtro).filter((c) => motivo(visao, c, { ...filtro, [c]: undefined }));
  if (pedidos && motivo(visao, 'pedidos')) ruins.push('pedidos');
  // grupo e situação juntos no mapa: basta tirar 1
  return ruins.includes('chave') && ruins.includes('situacao') ? ruins.filter((c) => c !== 'chave') : ruins;
}
// o indicador de mapa_dados que conta as mesmas pessoas do filtro
export const indicadorDoMapa = (filtro) => filtro.chave || DO_GRUPO[filtro.situacao] || 'rede_total';

// liga ou desliga 1 filtro. A fila de pedidos não aceita filtro: ligar um filtro sai dela.
export function comFiltro(estado, campo, valor) {
  const filtro = { ...estado.filtro };
  if (valor) filtro[campo] = valor; else delete filtro[campo];
  return { ...estado, pedidos: false, filtro: normalizar(filtro) };
}
export const temFiltro = ({ filtro, pedidos }) => pedidos || Object.keys(filtro).length > 0;
export const nomeDoCampo = (campo) => (campo === 'pedidos' ? 'Pedidos de exclusão' : CAMPOS.find((c) => c.campo === campo)?.nome || campo);
