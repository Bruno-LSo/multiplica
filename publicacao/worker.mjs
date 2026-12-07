/* publicacao/worker.mjs
   Worker da Multiplica. Só roda quando nenhum arquivo do pacote casa com o endereço:
   arquivo estático, /, /entrar e /app saem direto dos arquivos, sem chamar o Worker.
   Aqui chegam: /<slug> (convite), o que não existe (404) e /slug/ (volta para /slug). */
import { decidirRota } from './rotas.mjs';
import { cabecalhosDoWorker } from './cabecalhos.mjs';

// Busca uma página do pacote e devolve com o código pedido e os cabeçalhos de segurança.
async function pagina(env, url, caminho, status) {
  const r = await env.ASSETS.fetch(new URL(caminho, url));
  if (!r.ok) throw new Error(`página ${caminho} respondeu ${r.status}`);
  return new Response(r.body, { status, headers: cabecalhosDoWorker(r.headers) });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      const rota = decidirRota(url.pathname);
      if (rota.tipo === 'convite') return await pagina(env, url, '/convite', 200);
      if (rota.tipo === 'redirecionar') {
        return new Response(null, { status: 301, headers: cabecalhosDoWorker({ Location: rota.destino + url.search }) });
      }
      return await pagina(env, url, '/404', 404);
    } catch (e) {
      console.error('multiplica: erro no Worker', url.pathname, e?.message);
      try { return await pagina(env, url, '/erro', 500); } catch {
        return new Response('Erro. Tente de novo em alguns minutos.', { status: 500, headers: cabecalhosDoWorker({ 'Content-Type': 'text/plain; charset=utf-8' }) });
      }
    }
  },
};
