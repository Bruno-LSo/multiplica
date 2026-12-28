/* web/js/config.js
   Fonte dos dados. "supabase" é o padrão de produção: chama as funções do schema multiplica.
   "exemplo" serve para teste e demonstração, com dados fictícios: abra qualquer página com ?modo=exemplo.
   A escolha fica na aba (sessionStorage) até ?modo=supabase.
   A chave pública (publishable) do Supabase não é segredo: o acesso é só pelas funções, que conferem a sessão no banco.
   Nunca ponha aqui outra chave. */

// O nome que a pessoa vê. As telas, os arquivos baixados e as mensagens leem daqui. O HTML das páginas e o manifesto não
// importam módulo: neles o nome está escrito, e web/testes/onda-b11.test.mjs falha se algum divergir.
export const NOME_PRODUTO = 'MultipliqueAi';

export const SUPABASE_URL = 'https://jhfqcuabjbcxxftuqnpi.supabase.co';
export const SUPABASE_CHAVE_PUBLICA = 'sb_publishable_dMmZhOFIXPisrk3ZR1Oe8Q_8keefwSW';
export const SCHEMA = 'multiplica';

// Endereço público dos links de convite. O link copiado, o QR e a mensagem saem sempre com ele, também para quem abriu o
// aplicativo no endereço antigo (https://multiplica.bruno-ls.workers.dev) ou no teste local. Sem barra no fim.
export const ENDERECO_PUBLICO = 'https://multipliqueai.com.br';
export const enderecoDoConvite = (slug) => `${ENDERECO_PUBLICO}/${slug}`;

// O que a aba lembra (sessionStorage) e sai ao sair da conta: o acesso aberto e a organização de onde a pessoa veio.
export const CHAVE_ACESSO = 'multiplica.acesso';
// convite de candidatura aberto antes de entrar: a Frente abre com ele preenchido
export const CHAVE_LIGAR = 'multiplica.ligar';
export const CHAVE_ORIGEM = 'multiplica.origem';

const CHAVE_MODO = 'multiplica.modo';
function lerModo() {
  if (typeof location === 'undefined') return 'supabase';
  const pedido = new URLSearchParams(location.search).get('modo');
  if (pedido === 'exemplo' || pedido === 'supabase') sessionStorage.setItem(CHAVE_MODO, pedido);
  return sessionStorage.getItem(CHAVE_MODO) === 'exemplo' ? 'exemplo' : 'supabase';
}
export const MODO = lerModo();

// Perfis para testar: só no modo exemplo. Preenchem o formulário de entrada.
export const PERFIS_TESTE = MODO === 'exemplo' ? [
  { perfil: 'Acesso total', email: 'total@exemplo.com.br', texto: 'Vê toda a candidatura. Tem 2 candidaturas.' },
  { perfil: 'Liderança', email: 'lideranca@exemplo.com.br', texto: 'Vê só a própria rede.' },
  { perfil: 'Partido', email: 'partido@exemplo.com.br', texto: 'Vê os números de cada candidatura do partido.' },
  { perfil: 'Frente', email: 'frente@exemplo.com.br', texto: 'Vê os números das candidaturas, sem partido.' },
  { perfil: 'Coordenação regional', email: 'regiao@exemplo.com.br', texto: 'Vê só as cidades de uma região.' },
  { perfil: 'Plataforma', email: 'plataforma@exemplo.com.br', texto: 'Administra a plataforma e entra na Frente.' },
  { perfil: 'Primeiro acesso', email: 'novo@exemplo.com.br', texto: 'Entra com a senha inicial e troca a senha.' },
] : [];
export const SENHA_TESTE = MODO === 'exemplo' ? 'exemplo-2026' : '';
