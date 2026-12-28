/* web/js/telas/filtros.js
   Filtros da lista de pessoas: os mesmos nomes do filtro de pessoas_listar no banco.
   O filtro ativo vai para o endereço (#/rede?cidade=...), para dar para voltar e mandar o link.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { fData } from '../formato.js';

// campo do banco, nome na tela e parâmetro no endereço
export const CAMPOS = [
  { campo: 'texto', nome: 'Nome ou celular', url: 'busca' },
  { campo: 'regiao', nome: 'Região', url: 'regiao' },
  { campo: 'municipio', nome: 'Cidade', url: 'cidade' },
  { campo: 'papel', nome: 'Papel', url: 'papel' },
  { campo: 'situacao', nome: 'Celular', url: 'celular' },
  { campo: 'rede', nome: 'Rede social', url: 'rede' },
  { campo: 'segmento', nome: 'Área de atuação', url: 'area' },
  { campo: 'consentimento', nome: 'Autorização de mensagens', url: 'mensagens' },
  { campo: 'chaves', nome: 'Grupo', url: 'grupo' }, // lista de grupos; no endereço, separados por vírgula
  { campo: 'fonte', nome: 'Fonte inicial', url: 'fonte' },
  { campo: 'indicado_por', nome: 'Indicada por', url: 'indicada' },
  { campo: 'link', nome: 'Link', url: 'link' },
  { campo: 'entrada_de', nome: 'Entrada desde', url: 'desde' },
  { campo: 'entrada_ate', nome: 'Entrada até', url: 'ate' },
  { campo: 'sub_rede_de', nome: 'Rede de', url: 'rede_de' },
];
export const PAPEIS = [['lideranca', 'Liderança'], ['apoiador', 'Apoiador'], ['coordenacao', 'Coordenação'], ['candidato', 'Candidatura']];
export const SITUACOES = [['confirmado', 'Confirmado'], ['pendente', 'A confirmar']];
// valores do filtro no banco. O banco com menos de 60 migrações só conhece o 1º
export const AUTORIZACOES = [['mensagens', 'Autorizou'], ['sem_mensagens', 'Não autorizou']];
// contato feito: os mesmos valores que pessoa_acao aceita
export const TIPOS_CONTATO = [['mensagem', 'Mensagem'], ['ligacao', 'Ligação'], ['visita', 'Visita'], ['evento', 'Evento']];
export const RESULTADOS_CONTATO = [['respondeu', 'Respondeu'], ['sem_resposta', 'Sem resposta'], ['confirmou_apoio', 'Confirmou apoio'], ['numero_errado', 'Número errado'], ['pediu_para_sair', 'Pediu para sair']];
export const PAPEIS_MUDAR = PAPEIS.filter(([v]) => v !== 'candidato');

// tira o que está vazio; o banco recebe só filtro com valor. chave (1 grupo só) vem dos números do banco.
export function limpar(filtro) {
  return Object.fromEntries(Object.entries(filtro || {}).filter(([k, v]) => (k === 'chave' || CAMPOS.some((c) => c.campo === k)) && v != null && String(v).trim() !== '')
    .map(([k, v]) => [k, k === 'chaves' ? [].concat(v) : String(v).trim()]));
}

export function paraEndereco(filtro) {
  const p = new URLSearchParams();
  for (const c of CAMPOS) { const v = limpar(filtro)[c.campo]; if (v) p.set(c.url, String(v)); }
  return p.toString();
}

export function doEndereco(busca) {
  const p = new URLSearchParams(busca);
  return limpar(Object.fromEntries(CAMPOS.filter((c) => p.has(c.url)).map((c) => [c.campo, c.campo === 'chaves' ? p.get(c.url).split(',').filter(Boolean) : p.get(c.url)])));
}

// "Cidade: Campinas". nomes: { campo: { valor: texto } } com o que a tela já sabe (nome da cidade, da região, da pessoa).
export function rotulo(campo, valor, nomes = {}) {
  const c = CAMPOS.find((x) => x.campo === campo);
  if (/^entrada_/.test(campo) && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return `${c.nome}: ${fData(valor)}`;
  const fixo = { papel: PAPEIS, situacao: SITUACOES, consentimento: AUTORIZACOES }[campo]?.find(([v]) => v === valor)?.[1];
  return `${c ? c.nome : campo}: ${fixo || nomes[campo]?.[valor] || valor}`;
}
