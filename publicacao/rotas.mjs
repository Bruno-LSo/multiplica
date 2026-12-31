/* publicacao/rotas.mjs
   A regra de rota do Worker. As palavras reservadas são as de web/js/regras.js.
   O Worker roda quando nenhum arquivo do pacote casa com o endereço (regra da Cloudflare) e nas páginas de PELO_WORKER.
   Por isso, aqui chegam o slug do convite, as páginas e o que não existe. */
import { RESERVADAS as LISTA } from '../web/js/regras.js';
import { ENDERECO_PUBLICO } from '../web/js/config.js';

/* Domínio próprio. O principal é o de web/js/config.js. O www só leva a ele, com o mesmo caminho e a mesma consulta.
   O endereço antigo (workers.dev) não redireciona: a sessão e o aplicativo instalado pertencem a ele. */
const PRINCIPAL = new URL(ENDERECO_PUBLICO);
export const WWW = `www.${PRINCIPAL.hostname}`;
export const saidaDoWww = (url) => (url.hostname === WWW ? PRINCIPAL.origin + url.pathname + url.search : null);

/* As páginas que são arquivo e passam pelo Worker mesmo assim (run_worker_first, em wrangler.jsonc): sem isso, o www as
   entregaria direto, sem redirecionar. O teste confere que as 2 listas são iguais. */
export const PELO_WORKER = ['/app/app.html', '/app/entrar.html', '/app/sem-conexao.html', '/convite.html', '/404.html', '/erro.html'];

// A pasta das partes que só alguns acessos recebem (parte.mjs). O banco diz este endereço a quem pode (acesso_abrir, migração 89).
// A 1 pasta de /js/, como na origem: os import relativos das partes alcançam os módulos comuns.
export const PARTE = '/js/parte/';

// A lista única do site: igual a multiplica.palavra_reservada (o teste compara com a carga do banco).
export const RESERVADAS = new Set(LISTA);

// Mesma regra de multiplica.norm_slug: a-z, 0-9 e hífen, de 3 a 40, começa e termina com letra ou número, sem hífen duplo.
// O banco converte para minúsculas antes de conferir; a página do convite também.
export function ehSlug(texto) {
  const v = String(texto ?? '').toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(v) && !v.includes('--') && !RESERVADAS.has(v);
}

/* O aplicativo inteiro mora em /app/: a entrada e a casca. É o alcance (scope) do aplicativo instalado e do service worker.
   O convite, em /<slug>, fica fora dos 2 e abre no navegador. Endereço curto e endereço antigo levam ao lugar certo.
   O endereço com .html é arquivo; ele passa pelo Worker por causa do www (PELO_WORKER). */
const ENTRADA = '/app/entrar.html', CASCA = '/app/app.html';
export const LEVA = { '/': ENTRADA, '/entrar': ENTRADA, '/entrar.html': ENTRADA, '/app/entrar': ENTRADA, '/app': CASCA, '/app.html': CASCA };

/* Decide o que responder para um caminho (pathname, como chega na requisição).
   arquivos: conjunto de caminhos do pacote ("/css/base.css"); no Worker vem vazio, porque arquivo existente nem chega a ele.
   Devolve { tipo: 'arquivo' | 'pagina' | 'convite' | 'redirecionar' | 'nao-existe', destino?, codigo? }. */
export function decidirRota(caminho, arquivos = new Set()) {
  const bruto = String(caminho || '/');
  if (arquivos.has(bruto)) return { tipo: 'arquivo' };
  if (PELO_WORKER.includes(bruto)) return { tipo: 'pagina' };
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
