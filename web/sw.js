/* web/sw.js
   Service worker do aplicativo. Alcance: só /app/ (o registro em js/servico.js diz). O convite, em /<slug>, fica de fora.
   Regras:
   1. Só responde a GET do próprio site. Banco (Supabase), CEP e todo envio passam direto, sem ver o cache.
   2. Só guarda os arquivos da lista CASCA, que o montar.mjs escreve na publicação, e a malha do mapa já usada.
   3. Página: rede primeiro. Rede lenta: a casca guardada. Sem rede: a tela "Sem conexão".
   4. Arquivo da casca: sai do cache da versão. A versão inteira troca junta, nunca arquivo por arquivo.
   5. Versão nova espera a pessoa tocar em "Atualizar agora". /app/versao.json com "desligado" apaga tudo e desregistra. */
const VERSAO = 'local'; // montar.mjs
const CASCA = ['/app/sem-conexao.html', '/css/tokens.css', '/css/base.css', '/css/telas.css', '/css/aplicativo.css', '/js/sem-conexao.js', '/fontes/Geist-Variable.woff2']; // montar.mjs

const PREFIXO = 'multiplica-';
const DA_CASCA = `${PREFIXO}casca-${VERSAO}`;
const DA_MALHA = `${PREFIXO}malha`;
const SEM_CONEXAO = '/app/sem-conexao.html';
const LIMITE_MS = 4000;
const GUARDADOS = new Set(CASCA);

const apagar = async (menos = []) => {
  for (const nome of await caches.keys()) if (nome.startsWith(PREFIXO) && !menos.includes(nome)) await caches.delete(nome);
};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(DA_CASCA).then((c) => c.addAll(CASCA.map((u) => new Request(u, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(apagar([DA_CASCA, DA_MALHA]).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'atualizar') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (!pathname.startsWith('/app/')) return;
    e.waitUntil(conferirVersao());
    e.respondWith(pagina(request, pathname));
  } else if (GUARDADOS.has(pathname)) e.respondWith(daCasca(request, pathname));
  else if (/^\/dados\/geo\/[A-Z]{2}\.json$/.test(pathname)) e.respondWith(daMalha(e, request));
});

async function pagina(request, caminho) {
  const casca = await caches.open(DA_CASCA);
  const semRede = async () => (await casca.match(SEM_CONEXAO)) || Response.error();
  const rede = fetch(request).catch(semRede);
  const guardada = await casca.match(caminho);
  if (!guardada) return rede;
  let relogio;
  const demora = new Promise((ok) => { relogio = setTimeout(() => ok(guardada), LIMITE_MS); });
  return Promise.race([rede, demora]).finally(() => clearTimeout(relogio));
}

async function daCasca(request, caminho) {
  return (await (await caches.open(DA_CASCA)).match(caminho)) || fetch(request);
}

// a malha dos municípios é dado público do IBGE: responde a guardada e busca a nova para a próxima vez
async function daMalha(e, request) {
  const malha = await caches.open(DA_MALHA);
  const guardada = await malha.match(request);
  const nova = fetch(request).then(async (r) => { if (r.ok) await malha.put(request, r.clone()); return r; });
  if (!guardada) return nova;
  e.waitUntil(nova.catch(() => {}));
  return guardada;
}

// 1 pergunta por página aberta: há versão nova? o service worker foi desligado?
async function conferirVersao() {
  try {
    const { versao, service_worker: chave } = await (await fetch('/app/versao.json', { cache: 'no-store' })).json();
    if (chave === 'desligado') { await apagar(); await self.registration.unregister(); } else if (versao !== VERSAO) await self.registration.update();
  } catch { /* sem rede: a página já trata */ }
}
