/* web/js/config.js
   Fonte dos dados. "supabase" é o padrão de produção: chama as funções do schema multiplica.
   "exemplo" serve para teste e demonstração, com dados fictícios: abra qualquer página com ?modo=exemplo.
   A escolha fica na aba (sessionStorage) até ?modo=supabase.
   A chave pública (publishable) do Supabase não é segredo: o acesso é só pelas funções, que conferem a sessão no banco.
   Nunca ponha aqui outra chave. */

export const SUPABASE_URL = 'https://jhfqcuabjbcxxftuqnpi.supabase.co';
export const SUPABASE_CHAVE_PUBLICA = 'sb_publishable_dMmZhOFIXPisrk3ZR1Oe8Q_8keefwSW';
export const SCHEMA = 'multiplica';

// Endereço público dos links de convite. Vazio usa o endereço em uso: https://multiplica.bruno-ls.workers.dev
// no ar, ou o servidor local no teste. Com domínio próprio, fixe aqui (exemplo: 'https://multipliqueai.com.br'),
// para que o link copiado no endereço antigo já saia com o domínio novo. Sem barra no fim.
const ENDERECO_PUBLICO = '';
export const enderecoDoConvite = (slug) => `${(ENDERECO_PUBLICO || location.origin).replace(/\/$/, '')}/${slug}`;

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
  { perfil: 'Financeiro', email: 'financeiro@exemplo.com.br', texto: 'Vê os gastos e registra os pagamentos.' },
  { perfil: 'Plataforma', email: 'plataforma@exemplo.com.br', texto: 'Administra a plataforma e entra na Frente.' },
  { perfil: 'Primeiro acesso', email: 'novo@exemplo.com.br', texto: 'Entra com a senha inicial e troca a senha.' },
] : [];
export const SENHA_TESTE = MODO === 'exemplo' ? 'exemplo-2026' : '';
