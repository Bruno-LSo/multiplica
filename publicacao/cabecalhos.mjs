/* publicacao/cabecalhos.mjs
   Cabeçalhos de segurança e de cache. Um lugar só para os dois caminhos de resposta:
   - arquivo estático: o montar.mjs grava o arquivo _headers do pacote a partir daqui;
   - resposta do Worker (convite, não existe, erro): o worker.mjs aplica os mesmos cabeçalhos.
   A Cloudflare não aplica o _headers à resposta do Worker; por isso os dois caminhos. */
import { SUPABASE_URL } from '../web/js/config.js';

// Serviço de CEP que a tela já usa (web/js/campos/cidade.js).
export const CEP = 'https://viacep.com.br';

// Hash de cada script embutido: o tema antes de pintar e o registro do service worker. O montar.mjs recusa página com outro script.
export const SCRIPTS_EMBUTIDOS = {
  'sha256-JZckkfp46dirQ9WS5Q5sIwgo78K8mmX7vp02YQ4ncFA=': 'tema e cor da barra (todas as páginas)',
  'sha256-Xq3sOTKl0uOJjC1puWQXe3/A4G+4cSiVoydCVyHEy6U=': 'registro do service worker (app.html e entrar.html)',
};

const hashes = Object.keys(SCRIPTS_EMBUTIDOS).map((h) => `'${h}'`).join(' ');

/* style-src-attr: as telas montam atributo style (esqueleto e símbolo da marca).
   style-src com 'unsafe-inline' fica só para navegador sem CSP 3; quem tem CSP 3 usa style-src-elem 'self'. */
export const CSP = [
  "default-src 'none'",
  `script-src 'self' ${hashes}`,
  "style-src 'self' 'unsafe-inline'",
  "style-src-elem 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  `connect-src 'self' ${SUPABASE_URL} ${CEP}`,
  "manifest-src 'self'",
  "worker-src 'self'", // sw.js
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

// Fora dos buscadores: o convite traz o nome de alguém no endereço. O mesmo texto está na meta robots de cada página
// (o montar.mjs recusa página sem ela). O robots.txt não bloqueia nada: página bloqueada não tem esta regra lida.
export const ROBOS = 'noindex, nofollow, noarchive';

export const SEGURANCA = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Strict-Transport-Security': 'max-age=31536000',
  'Cross-Origin-Opener-Policy': 'same-origin', // outro site que abrir a Multiplica não alcança a janela dela
  'Cross-Origin-Resource-Policy': 'same-origin', // outro site não carrega os arquivos daqui
  'X-Robots-Tag': ROBOS,
};

// Página HTML: sem cache. Arquivo: validação pelo ETag que a Cloudflare já manda, ou cache longo onde o arquivo não muda.
export const SEM_CACHE = 'no-store';
export const CACHE = [
  ['/css/*', 'public, max-age=0, must-revalidate'],
  ['/js/*', 'public, max-age=0, must-revalidate'],
  ['/vendor/*', 'public, max-age=0, must-revalidate'],
  ['/exemplo/*', 'public, max-age=0, must-revalidate'],
  ['/fontes/*', 'public, max-age=2592000'],
  ['/dados/*', 'public, max-age=86400'],
  ['/imagens/*', 'public, max-age=86400'],
  ['/favicon.ico', 'public, max-age=86400'],
  ['/favicon.svg', 'public, max-age=86400'],
  ['/robots.txt', 'public, max-age=86400'],
  // o navegador confere a cada abertura: é por eles que a versão nova chega
  ['/sw.js', 'no-cache'],
  ['/manifest.webmanifest', 'no-cache'],
  ['/app/versao.json', 'no-cache'],
  ['/.well-known/*', 'no-cache'],
];
// Tipo que o servidor pode não conhecer.
export const TIPOS = { '/manifest.webmanifest': 'application/manifest+json; charset=utf-8' };

// Cabeçalhos da resposta do Worker.
export function cabecalhosDoWorker(base = new Headers()) {
  const h = new Headers(base);
  for (const [k, v] of Object.entries(SEGURANCA)) h.set(k, v);
  h.set('Cache-Control', SEM_CACHE);
  return h;
}

// Texto do arquivo _headers. As regras valem na ordem: a geral primeiro, a de cache tira o no-store e põe a própria.
export function textoHeaders() {
  const linhas = ['# Gerado por publicacao/montar.mjs a partir de publicacao/cabecalhos.mjs. Não edite à mão.', '/*'];
  for (const [k, v] of Object.entries(SEGURANCA)) linhas.push(`  ${k}: ${v}`);
  linhas.push(`  Cache-Control: ${SEM_CACHE}`);
  for (const [padrao, valor] of CACHE) {
    linhas.push(padrao, '  ! Cache-Control', `  Cache-Control: ${valor}`);
    if (TIPOS[padrao]) linhas.push(`  Content-Type: ${TIPOS[padrao]}`);
  }
  return linhas.join('\n') + '\n';
}
