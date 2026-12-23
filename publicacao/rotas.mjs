/* publicacao/rotas.mjs
   Único lugar com as palavras reservadas e a regra de rota do Worker.
   O Worker só roda quando nenhum arquivo do pacote casa com o endereço (regra da Cloudflare).
   Por isso, aqui chegam só o slug do convite e o que não existe. */

// Cópia de multiplica.palavra_reservada lida em produção em 07/12/2026 (42 palavras, igual a banco/cargas/0200_referencia.sql).
export const RESERVADAS_BANCO = [
  'admin', 'ajuda', 'api', 'app', 'assets', 'cadastro', 'campanha', 'conta', 'contato', 'convite', 'css', 'dados',
  'entrar', 'favicon', 'frente', 'health', 'imagens', 'img', 'index', 'js', 'login', 'logout', 'mail', 'manifest',
  'multiplica', 'multiplique', 'multipliqueai', 'organizacao', 'partido', 'privacidade', 'robots', 'sair', 'sitemap',
  'sobre', 'static', 'status', 'suporte', 'suporte-multiplica', 'sw', 'termos', 'vendor', 'www',
];

// Trechos que a web usa e o banco ainda não reserva. Vão no aviso ao cérebro para entrar no banco.
export const RESERVADAS_SO_WEB = ['404', 'erro', 'exemplo', 'ferramentas', 'fontes', 'publicacao', 'testes'];

export const RESERVADAS = new Set([...RESERVADAS_BANCO, ...RESERVADAS_SO_WEB]);

// Mesma regra de multiplica.norm_slug: a-z, 0-9 e hífen, de 3 a 40, começa e termina com letra ou número, sem hífen duplo.
// O banco converte para minúsculas antes de conferir; a página do convite também.
export function ehSlug(texto) {
  const v = String(texto ?? '').toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(v) && !v.includes('--') && !RESERVADAS.has(v);
}

/* O aplicativo inteiro mora em /app/: a entrada e a casca. É o alcance (scope) do aplicativo instalado e do service worker.
   O convite, em /<slug>, fica fora dos 2 e abre no navegador. Endereço curto e endereço antigo levam ao lugar certo.
   O endereço com .html é arquivo e sai direto, sem o Worker. */
const ENTRADA = '/app/entrar.html', CASCA = '/app/app.html';
export const LEVA = { '/': ENTRADA, '/entrar': ENTRADA, '/entrar.html': ENTRADA, '/app/entrar': ENTRADA, '/app': CASCA, '/app.html': CASCA };

/* Decide o que responder para um caminho (pathname, como chega na requisição).
   arquivos: conjunto de caminhos do pacote ("/css/base.css"); no Worker vem vazio, porque arquivo existente nem chega a ele.
   Devolve { tipo: 'arquivo' | 'convite' | 'redirecionar' | 'nao-existe', destino?, codigo? }. */
export function decidirRota(caminho, arquivos = new Set()) {
  const bruto = String(caminho || '/');
  if (arquivos.has(bruto)) return { tipo: 'arquivo' };
  // 302: o navegador não decora, e o lugar pode mudar de novo
  const lugar = LEVA[bruto] || LEVA[bruto.replace(/\/$/, '')];
  if (lugar) return { tipo: 'redirecionar', destino: lugar, codigo: 302 };
  let texto;
  try { texto = decodeURIComponent(bruto); } catch { return { tipo: 'nao-existe' }; }
  if (!texto.startsWith('/') || texto.includes('//')) return { tipo: 'nao-existe' };
  const barraNoFim = texto.length > 1 && texto.endsWith('/');
  const trechos = texto.split('/').filter(Boolean);
  if (trechos.length !== 1 || !ehSlug(trechos[0])) return { tipo: 'nao-existe' };
  // /slug/ quebraria os caminhos relativos da página; volta para /slug
  if (barraNoFim) return { tipo: 'redirecionar', destino: '/' + trechos[0], codigo: 301 };
  return { tipo: 'convite' };
}
