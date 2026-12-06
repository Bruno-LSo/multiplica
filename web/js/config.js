/* web/js/config.js
   Escolhe a fonte dos dados. "exemplo" lê web/exemplo/*.json. "supabase" chama as funções do schema multiplica.
   A chave pública (anon) do Supabase não é segredo: o acesso é só pelas funções, que conferem o perfil no banco.
   Preencha SUPABASE_URL e SUPABASE_CHAVE_PUBLICA na publicação. Nunca ponha aqui chave de serviço. */

export const MODO = 'exemplo'; // 'exemplo' ou 'supabase'

export const SUPABASE_URL = '';
export const SUPABASE_CHAVE_PUBLICA = '';
export const SCHEMA = 'multiplica';

// Endereço público dos links de convite. Vazio usa o endereço do próprio site.
export const ENDERECO_PUBLICO = '';

// Perfis para testar na tela de entrada. No modo supabase, a senha vem vazia e a pessoa digita.
export const PERFIS_TESTE = [
  { perfil: 'Acesso total', email: 'total@exemplo.com.br', texto: 'Vê toda a candidatura. Tem 2 candidaturas.' },
  { perfil: 'Liderança', email: 'lideranca@exemplo.com.br', texto: 'Vê só a própria rede.' },
  { perfil: 'Partido', email: 'partido@exemplo.com.br', texto: 'Vê os números de cada candidatura do partido.' },
  { perfil: 'Frente', email: 'frente@exemplo.com.br', texto: 'Vê os números das candidaturas, sem partido.' },
];
export const SENHA_TESTE = MODO === 'exemplo' ? 'exemplo-2026' : '';
