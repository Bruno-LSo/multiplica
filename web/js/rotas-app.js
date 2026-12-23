/* web/js/rotas-app.js
   O mapa do app: destinos da barra, visões da Rede, cartões de Gestão e ações da busca, por tipo de acesso.
   Quem vê o quê continua vindo de destinos, de meus_acessos: aqui só se diz qual destino do banco abre cada tela.
   Também traduz os endereços antigos (#/inicio, #/pessoas, #/minha_rede, #/mapa) para o lugar novo.
   Sem dependência de tela: os testes do Node importam este arquivo. */

// tela: nome, ícone e os destinos do banco que abrem (basta 1). texto: a linha do cartão em Gestão.
export const TELAS = {
  hoje: { nome: 'Hoje', precisa: ['inicio'] },
  rede: { nome: 'Rede', precisa: ['pessoas', 'minha_rede', 'mapa'] },
  convites: { nome: 'Convites', precisa: ['convites'] },
  candidaturas: { nome: 'Candidaturas', precisa: ['candidaturas'] },
  organizacoes: { nome: 'Organizações', icone: 'candidaturas', precisa: ['organizacoes'] },
  gestao: { nome: 'Gestão' },
  equipe: { nome: 'Equipe', precisa: ['equipe'], texto: 'Quem entra na candidatura e com qual perfil.' },
  gastos: { nome: 'Gastos', precisa: ['gastos'], texto: 'Combinado, pago e a pagar, em reais.' },
  simular: { nome: 'Simular votos', precisa: ['simular'], texto: 'Cenários de votos e a conta de cada um.' },
  planilhas: { nome: 'Planilhas', precisa: ['planilhas'], texto: 'As listas do seu perfil, para abrir no Excel.' },
  ajustes: { nome: 'Ajustes', precisa: ['ajustes'], texto: 'Dados da candidatura, convite, metas e organização.' },
  historico: { nome: 'Histórico', precisa: ['historico'], texto: 'Quem fez o quê e quando.' },
  acessos: { nome: 'Acessos', precisa: ['acessos'], texto: 'Quem entra na organização e com qual perfil.' },
  marca: { nome: 'Marca', precisa: ['marca'], texto: 'O nome da organização que aparece no convite.' },
  plataforma_acessos: { nome: 'Acessos', icone: 'acessos', precisa: ['plataforma_acessos'], texto: 'Administradores e acessos de cada organização.' },
  plataforma_historico: { nome: 'Histórico', icone: 'historico', precisa: ['plataforma_historico'], texto: 'Quem fez o quê e quando, em toda a plataforma.' },
};

// barra: destinos na ordem. gestao: cartões da tela Gestão, na ordem. soltas: telas sem lugar na barra nem em Gestão.
const CASCA = {
  total: { barra: ['hoje', 'rede', 'convites', 'gestao'], gestao: ['equipe', 'gastos', 'simular', 'ajustes', 'historico', 'planilhas'] },
  lideranca: { barra: ['hoje', 'rede', 'convites'], gestao: [], soltas: ['planilhas'] },
  organizacao: { barra: ['candidaturas', 'convites', 'gestao'], gestao: ['acessos', 'marca', 'historico'] },
  plataforma: { barra: ['organizacoes', 'gestao'], gestao: ['plataforma_acessos', 'plataforma_historico'] },
};

// visões da Rede: as 3 principais e as de 1 toque. so: tipos de acesso que têm a visão.
const DA_LISTA = ['pessoas', 'minha_rede'];
export const VISOES = [
  { chave: 'lista', nome: 'Lista', precisa: DA_LISTA, principal: true },
  { chave: 'rede', nome: 'Quem trouxe quem', precisa: DA_LISTA, principal: true },
  { chave: 'mapa', nome: 'Mapa', precisa: ['mapa'], principal: true },
  { chave: 'liderancas', nome: 'Lideranças', precisa: DA_LISTA },
  { chave: 'regioes', nome: 'Regiões', precisa: ['mapa'] },
  { chave: 'pedidos', nome: 'Pedidos de exclusão', precisa: ['pessoas'], so: ['total'] },
];

const tem = (precisa, destinos) => (precisa || []).some((d) => destinos.includes(d));
export const visoesDe = (tipo, destinos) => (tipo === 'total' || tipo === 'lideranca' ? VISOES.filter((v) => tem(v.precisa, destinos) && (!v.so || v.so.includes(tipo))) : []);

// tudo o que este acesso abre: { barra, gestao, soltas, visoes, inicial }, sem o que o banco não deu
export function cascaDe(tipo, destinos) {
  const c = CASCA[tipo];
  const pode = (k) => tem(TELAS[k].precisa, destinos);
  const gestao = c.gestao.filter(pode);
  const barra = c.barra.filter((k) => (k === 'gestao' ? gestao.length > 0 : pode(k)));
  return { barra, gestao, soltas: (c.soltas || []).filter(pode), visoes: visoesDe(tipo, destinos), inicial: barra[0] || gestao[0] };
}

export const abre = (casca, chave) => casca.barra.includes(chave) || casca.gestao.includes(chave) || casca.soltas.includes(chave);
// o destino da barra que fica marcado e para onde "Voltar" leva: a tela de Gestão volta para Gestão
export const paiDe = (casca, chave) => (casca.barra.includes(chave) ? chave : casca.gestao.includes(chave) ? 'gestao' : casca.soltas.includes(chave) ? 'rede' : null);

// endereço antigo -> lugar novo. Os parâmetros seguem juntos.
export function lugarNovo(chave, params = new URLSearchParams()) {
  const p = new URLSearchParams(params);
  if (chave === 'inicio') return { chave: 'hoje', params: p };
  if (chave === 'pessoas' || chave === 'minha_rede') return { chave: 'rede', params: p };
  if (chave === 'mapa') { p.set('visao', p.get('visao') === 'regioes' ? 'regioes' : 'mapa'); return { chave: 'rede', params: p }; }
  return { chave, params: p };
}
export const endereco = ({ chave, params }) => { const q = params?.toString(); return `#/${chave}${q ? '?' + q : ''}`; };

// Ações que a busca oferece. botao: o data-acao do botão que a tela já tem; a busca abre a tela e aciona o botão.
// so: tipos de acesso. perfil: tipo de perfil que tem o botão.
export const ACOES = [
  { nome: 'Convidar pessoas', tela: 'convites', so: ['total', 'lideranca'], palavras: 'link whatsapp qr chamar' },
  { nome: 'Criar link', tela: 'convites', botao: 'criar-link', so: ['total', 'lideranca'], palavras: 'convite evento' },
  { nome: 'Incluir gasto', tela: 'gastos', botao: 'incluir-gasto', palavras: 'pagamento despesa' },
  { nome: 'Incluir pessoa na equipe', tela: 'equipe', botao: 'incluir-pessoa', palavras: 'acesso senha' },
  { nome: 'Criar perfil', tela: 'equipe', botao: 'criar-perfil', palavras: 'permissão equipe' },
  { nome: 'Incluir meta', tela: 'ajustes', botao: 'incluir-meta', palavras: 'gravar região' },
  { nome: 'Criar região', tela: 'rede', visao: 'regioes', botao: 'criar-regiao', palavras: 'municípios cidades' },
  { nome: 'Novo cenário', tela: 'simular', botao: 'novo-cenario', palavras: 'votos quociente' },
  { nome: 'Incluir aliado', tela: 'simular', botao: 'incluir-aliado', palavras: 'apoio aliança' },
  { nome: 'Baixar planilha', tela: 'planilhas', palavras: 'excel csv exportar' },
  { nome: 'Nova candidatura', tela: 'candidaturas', botao: 'nova-candidatura', perfil: 'acesso_total', palavras: 'criar' },
  { nome: 'Incluir pessoa na organização', tela: 'acessos', botao: 'incluir-pessoa', palavras: 'acesso senha' },
  { nome: 'Criar perfil', tela: 'acessos', botao: 'criar-perfil', palavras: 'permissão' },
  { nome: 'Criar Frente', tela: 'organizacoes', botao: 'criar-frente', palavras: 'organização' },
  { nome: 'Criar Partido', tela: 'organizacoes', botao: 'criar-partido', palavras: 'organização' },
  { nome: 'Incluir administrador', tela: 'plataforma_acessos', botao: 'incluir-administrador', palavras: 'acesso' },
];
export const acoesDe = (casca, tipo, perfilTipo) => ACOES.filter((a) => abre(casca, a.tela) && (!a.visao || casca.visoes.some((v) => v.chave === a.visao))
  && (!a.so || a.so.includes(tipo)) && (!a.perfil || a.perfil === perfilTipo));

// busca sem acento e sem ordem: todas as palavras digitadas precisam aparecer
const plano = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const casa = (texto, pedido) => { const t = plano(texto); return plano(pedido).split(/\s+/).filter(Boolean).every((p) => t.includes(p)); };
