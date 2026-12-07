/* publicacao/worker.mjs
   Worker da Multiplica. Só roda quando nenhum arquivo do pacote casa com o endereço:
   arquivo estático e página com .html (entrar.html, app.html, convite.html) saem direto, sem chamar o Worker.
   Aqui chegam: /, /entrar e /app (endereço curto da página), /<slug> (convite), o que não existe (404)
   e /slug/ (volta para /slug).
   Toda resposta daqui leva X-Multiplica-Worker com a rota: é como se confere quem respondeu. */
import { decidirRota } from './rotas.mjs';
import { cabecalhosDoWorker } from './cabecalhos.mjs';

function cabecalhos(base, rota) {
  const h = cabecalhosDoWorker(base);
  h.set('X-Multiplica-Worker', rota);
  return h;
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
      const rota = decidirRota(url.pathname);
      if (rota.tipo === 'pagina') return await pagina(env, url, rota.destino, 200, 'pagina');
      if (rota.tipo === 'convite') return await pagina(env, url, '/convite.html', 200, 'convite');
      if (rota.tipo === 'redirecionar') {
        return new Response(null, { status: 301, headers: cabecalhos({ Location: rota.destino + url.search }, 'redirecionar') });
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
