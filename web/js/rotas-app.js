/* web/js/rotas-app.js
   O mapa do app: destinos da barra, visões e atalhos da Rede, cartões de Gestão e ações da busca, por tipo de acesso.
   Quem vê o quê continua vindo de destinos, de meus_acessos: aqui só se diz qual destino do banco abre cada tela.
   Também traduz os endereços antigos (#/inicio, #/pessoas, #/minha_rede, #/mapa) para o lugar novo.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { paraBusca } from './regras.js';

// tela: nome, ícone e os destinos do banco que abrem (basta 1). texto: a linha do cartão em Gestão.
// total: o banco só responde ao perfil Acesso total, mesmo com o destino marcado em outro perfil.
export const TELAS = {
  hoje: { nome: 'Hoje', precisa: ['inicio'] },
  rede: { nome: 'Rede', precisa: ['pessoas', 'minha_rede', 'mapa'] },
  convites: { nome: 'Convites', precisa: ['convites'] },
  candidaturas: { nome: 'Candidaturas', precisa: ['candidaturas'] },
  organizacoes: { nome: 'Organizações', icone: 'candidaturas', precisa: ['organizacoes'] },
  gestao: { nome: 'Gestão' },
  equipe: { nome: 'Equipe', precisa: ['equipe'], total: true, texto: 'Quem entra na candidatura e com qual perfil.' },
  perfis: { nome: 'Perfis', icone: 'acessos', precisa: ['equipe', 'acessos'], total: true, texto: 'O que cada perfil abre e pode fazer.' },
  metas: { nome: 'Metas', precisa: ['ajustes'], texto: 'Quantas pessoas a rede precisa ter, e até quando.' },
  simular: { nome: 'Cenários', palavras: 'simular votos', precisa: ['simular'], texto: 'Contas de votos, para comparar de 2 em 2.' },
  aliados: { nome: 'Aliados', precisa: ['simular'], texto: 'Quem traz votos para a candidatura.' },
  gastos: { nome: 'Gastos', precisa: ['gastos'], texto: 'Combinado, pago e a pagar, em reais.' },
  planilhas: { nome: 'Planilhas', precisa: ['planilhas'], texto: 'As listas do seu perfil, para abrir no Excel.' },
  ajustes: { nome: 'Ajustes', precisa: ['ajustes'], total: true, texto: 'Nome, texto do convite, campos a mais e situação.' },
  frente: { nome: 'Frente', icone: 'marca', precisa: ['ajustes'], total: true, texto: 'Liga a candidatura a uma Frente ou a um Partido.' },
  historico: { nome: 'Histórico', precisa: ['historico'], total: true, texto: 'Quem fez o quê e quando.' },
  acessos: { nome: 'Acessos', precisa: ['acessos'], total: true, texto: 'Quem entra na organização e com qual perfil.' },
  marca: { nome: 'Marca', precisa: ['marca'], total: true, texto: 'O nome da organização que aparece no convite.' },
  plataforma_acessos: { nome: 'Acessos', icone: 'acessos', precisa: ['plataforma_acessos'], texto: 'Quem entra em cada organização e em cada candidatura.' },
  plataforma_admins: { nome: 'Administradores', icone: 'equipe', precisa: ['plataforma_acessos'], texto: 'Quem administra a plataforma.' },
  plataforma_historico: { nome: 'Histórico', icone: 'historico', precisa: ['plataforma_historico'], texto: 'Quem fez o quê e quando, em toda a plataforma.' },
};

// barra: destinos na ordem. gestao: cartões da tela Gestão, na ordem. soltas: telas sem lugar na barra nem em Gestão.
const CASCA = {
  total: { barra: ['hoje', 'rede', 'convites', 'gestao'], gestao: ['equipe', 'perfis', 'metas', 'simular', 'aliados', 'gastos', 'planilhas', 'historico', 'ajustes', 'frente'] },
  lideranca: { barra: ['hoje', 'rede', 'convites'], gestao: [], soltas: ['planilhas'] },
  organizacao: { barra: ['candidaturas', 'convites', 'gestao'], gestao: ['acessos', 'perfis', 'marca', 'historico'] },
  plataforma: { barra: ['organizacoes', 'gestao'], gestao: ['plataforma_admins', 'plataforma_acessos', 'plataforma_historico'] },
};

// as 3 visões da Rede, com os mesmos filtros
const DA_LISTA = ['pessoas', 'minha_rede'];
export const VISOES = [
  { chave: 'lista', nome: 'Lista', precisa: DA_LISTA },
  { chave: 'rede', nome: 'Quem trouxe quem', precisa: DA_LISTA },
  { chave: 'mapa', nome: 'Mapa', precisa: ['mapa'] },
];
// lugares da Rede que são um filtro ou uma janela. perfil: tipo de perfil que o banco aceita.
const ATALHOS_REDE = [
  { chave: 'liderancas', nome: 'Lideranças', precisa: DA_LISTA, params: { visao: 'lista', grupo: 'liderancas' } },
  { chave: 'regioes', nome: 'Regiões', precisa: ['mapa'], params: { visao: 'mapa', regioes: '1' } },
  { chave: 'pedidos', nome: 'Pedidos de exclusão', precisa: ['pessoas'], perfil: 'acesso_total', params: { visao: 'lista', pedidos: '1' } },
];

const tem = (precisa, destinos) => (precisa || []).some((d) => destinos.includes(d));
const daRede = (itens, tipo, destinos, perfilTipo) => (tipo === 'total' || tipo === 'lideranca' ? itens.filter((v) => tem(v.precisa, destinos) && (!v.perfil || v.perfil === perfilTipo)) : []);

// tudo o que este acesso abre: { barra, gestao, negadas, soltas, visoes, atalhos, inicial }, sem o que o banco não deu.
// negadas: o perfil tem o destino, mas o banco só responde ao Acesso total. Não vira cartão; a tela diz o motivo.
export function cascaDe(tipo, destinos, perfilTipo = null) {
  const c = CASCA[tipo];
  const pode = (k) => tem(TELAS[k].precisa, destinos);
  const recusa = (k) => TELAS[k].total && !!perfilTipo && perfilTipo !== 'acesso_total';
  const gestao = c.gestao.filter((k) => pode(k) && !recusa(k));
  const negadas = c.gestao.filter((k) => pode(k) && recusa(k));
  const barra = c.barra.filter((k) => (k === 'gestao' ? gestao.length + negadas.length > 0 : pode(k)));
  return { barra, gestao, negadas, soltas: (c.soltas || []).filter(pode), visoes: daRede(VISOES, tipo, destinos), atalhos: daRede(ATALHOS_REDE, tipo, destinos, perfilTipo), inicial: barra[0] || gestao[0] };
}

// A fila de pedidos: o Acesso total sempre vê. Para o perfil criado com a lista de pessoas, quem decide é o banco:
// o número só vem em Hoje quando ele libera, então o endereço abre a fila e a resposta dele aparece na tela.
export const abrePedidos = (casca, destinos, params) => casca.atalhos.some((a) => a.chave === 'pedidos') || (params.get('pedidos') === '1' && destinos.includes('pessoas') && casca.visoes.some((v) => v.chave === 'lista'));

export const abre = (casca, chave) => casca.barra.includes(chave) || casca.gestao.includes(chave) || casca.soltas.includes(chave);
// o destino da barra que fica marcado e para onde "Voltar" leva: a tela de Gestão volta para Gestão
export const paiDe = (casca, chave) => (casca.barra.includes(chave) ? chave : casca.gestao.includes(chave) ? 'gestao' : casca.soltas.includes(chave) ? 'rede' : null);

// endereço antigo -> lugar novo. Os parâmetros seguem juntos.
export function lugarNovo(chave, params = new URLSearchParams()) {
  const p = new URLSearchParams(params);
  if (chave === 'inicio') return { chave: 'hoje', params: p };
  if (chave === 'mapa' && !p.has('visao')) p.set('visao', 'mapa');
  if (['rede', 'pessoas', 'minha_rede', 'mapa'].includes(chave)) return { chave: 'rede', params: paramsDaRede(p) };
  return { chave, params: p };
}
// Lideranças, Regiões e Pedidos já foram visões; hoje são filtro ou janela. A pessoa aberta na árvore é o filtro "Rede de".
function paramsDaRede(p) {
  const atalho = ATALHOS_REDE.find((a) => a.chave === p.get('visao'));
  if (atalho) for (const [k, v] of Object.entries(atalho.params)) p.set(k, v);
  if (p.has('pessoa')) { if (p.get('visao') === 'rede') p.set('rede_de', p.get('pessoa')); p.delete('pessoa'); }
  const medida = p.get('indicador');
  if (medida && medida !== 'por_mil') { if (['novos_7d', 'liderancas'].includes(medida)) p.set('grupo', medida); p.delete('indicador'); }
  return p;
}
export const endereco = ({ chave, params }) => { const q = params?.toString(); return `#/${chave}${q ? '?' + q : ''}`; };

// Ações que a busca oferece. botao: o data-acao do botão que a tela já tem; a busca abre a tela e aciona o botão.
// params: o que vai no endereço. so: tipos de acesso. perfil: tipo de perfil que tem o botão.
export const ACOES = [
  { nome: 'Convidar pessoas', tela: 'convites', so: ['total', 'lideranca'], palavras: 'link whatsapp qr chamar' },
  { nome: 'Criar convite', tela: 'convites', botao: 'criar-link', so: ['total', 'lideranca'], palavras: 'link evento' },
  { nome: 'Incluir gasto', tela: 'gastos', botao: 'incluir-gasto', palavras: 'pagamento despesa' },
  { nome: 'Incluir pessoa na equipe', tela: 'equipe', botao: 'incluir-pessoa', palavras: 'acesso senha' },
  { nome: 'Criar perfil', tela: 'perfis', botao: 'criar-perfil', palavras: 'permissão equipe' },
  { nome: 'Incluir meta', tela: 'metas', botao: 'incluir-meta', perfil: 'acesso_total', palavras: 'gravar região' },
  { nome: 'Criar região', tela: 'rede', visao: 'mapa', params: { regioes: 'criar' }, palavras: 'municípios cidades' },
  { nome: 'Novo cenário', tela: 'simular', botao: 'novo-cenario', palavras: 'simular votos quociente' },
  { nome: 'Incluir aliado', tela: 'aliados', botao: 'incluir-aliado', palavras: 'apoio aliança' },
  { nome: 'Baixar planilha', tela: 'planilhas', palavras: 'excel csv exportar' },
  { nome: 'Nova candidatura', tela: 'candidaturas', botao: 'nova-candidatura', perfil: 'acesso_total', palavras: 'criar' },
  { nome: 'Incluir pessoa na organização', tela: 'acessos', botao: 'incluir-pessoa', palavras: 'acesso senha' },
  { nome: 'Criar Frente', tela: 'organizacoes', botao: 'criar-frente', palavras: 'organização' },
  { nome: 'Criar Partido', tela: 'organizacoes', botao: 'criar-partido', palavras: 'organização' },
  { nome: 'Incluir administrador', tela: 'plataforma_admins', botao: 'incluir-administrador', palavras: 'acesso' },
];
export const acoesDe = (casca, tipo, perfilTipo) => ACOES.filter((a) => abre(casca, a.tela) && (!a.visao || casca.visoes.some((v) => v.chave === a.visao))
  && (!a.so || a.so.includes(tipo)) && (!a.perfil || a.perfil === perfilTipo));

// busca sem acento e sem ordem: todas as palavras digitadas precisam aparecer
export const casa = (texto, pedido) => { const t = paraBusca(texto); return paraBusca(pedido).split(/\s+/).filter(Boolean).every((p) => t.includes(p)); };
