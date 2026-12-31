/* publicacao/worker.mjs
   Worker da Multiplica. Roda quando nenhum arquivo do pacote casa com o endereço e nas páginas .html (PELO_WORKER, rotas.mjs).
   O resto dos arquivos (CSS, JS, imagem, fonte, dados) sai direto, sem chamar o Worker.
   Pelo www, tudo o que chega aqui vai com 301 para o endereço principal, com o mesmo caminho e a mesma consulta.
   Aqui chegam: as páginas .html, /, /entrar, /app, /entrar.html e /app.html (levam para /app/), /<slug> (convite), o que não existe (404)
   e /slug/ (volta para /slug). E as partes que só alguns acessos recebem (parte.mjs): sem o bilhete conferido, 404 igual ao de sempre.
   Toda resposta daqui leva X-Multiplica-Worker com a rota: é como se confere quem respondeu. */
import { decidirRota, saidaDoWww } from './rotas.mjs';
import { cabecalhosDoWorker } from './cabecalhos.mjs';
import { lerParte } from './parte.mjs';
import { ENDERECO_PUBLICO } from '../web/js/config.js';

const OG_URL = /(<meta property="og:url" content=")[^"]*(">)/;

function cabecalhos(base, rota) {
  const h = cabecalhosDoWorker(base);
  h.set('X-Multiplica-Worker', rota);
  return h;
}

// O convite diz o próprio endereço a quem monta a prévia do link (og:url). Título, texto e imagem são iguais em todo convite.
// O slug já passou por ehSlug: só letra, número e hífen.
async function convite(env, url) {
  const r = await pagina(env, url, '/convite.html', 200, 'convite');
  const h = new Headers(r.headers);
  for (const k of ['Content-Length', 'ETag']) h.delete(k);
  const texto = (await r.text()).replace(OG_URL, `$1${ENDERECO_PUBLICO}/${url.pathname.slice(1).toLowerCase()}$2`);
  return new Response(texto, { status: 200, headers: h });
}

// Busca uma página do pacote e devolve com o código pedido e os cabeçalhos de segurança.
async function pagina(env, url, caminho, status, rota) {
  const r = await env.ASSETS.fetch(new URL(caminho, url));
  if (!r.ok) throw new Error(`página ${caminho} respondeu ${r.status}`);
  return new Response(r.body, { status, headers: cabecalhos(r.headers, rota) });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      const principal = saidaDoWww(url);
      if (principal) return new Response(null, { status: 301, headers: cabecalhos({ Location: principal }, 'www') });
      const parte = await lerParte(request, url);
      if (parte) return new Response(parte, { status: 200, headers: cabecalhos({ 'Content-Type': 'text/javascript; charset=utf-8' }, 'parte') });
      const rota = decidirRota(url.pathname);
      if (rota.tipo === 'pagina') return await pagina(env, url, url.pathname, 200, 'pagina');
      if (rota.tipo === 'convite') return await convite(env, url);
      if (rota.tipo === 'redirecionar') {
        return new Response(null, { status: rota.codigo, headers: cabecalhos({ Location: rota.destino + url.search }, 'redirecionar') });
      }
      return await pagina(env, url, '/404.html', 404, 'nao-existe');
    } catch (e) {
      console.error('multiplica: erro no Worker', url.pathname, e?.message);
      try { return await pagina(env, url, '/erro.html', 500, 'erro'); } catch {
        return new Response('Erro. Tente de novo em alguns minutos.', { status: 500, headers: cabecalhos({ 'Content-Type': 'text/plain; charset=utf-8' }, 'erro') });
      }
    }
  },
};
