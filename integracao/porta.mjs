/* integracao/porta.mjs
   Faz o papel da entrada do Supabase na frente do PostgREST local: confere a chave pública e diz de onde veio a chamada
   (cf-connecting-ip). Anota cada chamada, com a resposta inteira, num arquivo por linha: é a prova do que cada perfil recebe.
   Senha e token não entram na anotação. POST /_prova muda o rótulo, a origem e a falha de rede simulada:
     { rotulo, origem, fechar, falha: { funcao, modo: 'antes' | 'depois', vezes } }
   antes: a conexão cai sem o pedido chegar ao banco. depois: o banco grava e a resposta se perde.
   fechar: a porta encerra cada conexão depois da resposta. Sem ele o Chrome reutiliza a conexão e, se ela cai sem resposta,
   reenvia o POST sozinho, sem a página saber. */
import { appendFileSync } from 'node:fs';
import { Agent, createServer, request } from 'node:http';

const ler = async (r) => { const p = []; for await (const c of r) p.push(c); return Buffer.concat(p); };
const SEGREDO = /^(p_senha|p_atual|p_nova|p_codigo|token|senha_inicial)$/;
export const semSegredo = (texto) => { try { return JSON.parse(texto, (k, v) => (SEGREDO.test(k) && v ? '***' : v)); } catch { return texto.slice(0, 300); } };

export function abrirPorta({ porta, destino, chave, arquivo }) {
  const estado = { rotulo: '', origem: '198.51.100.1', falha: null, fechar: false };
  // conexão nova por chamada: o PostgREST fecha a conexão parada e a reutilizada daria falha que não é do produto
  const fila = new Agent({ keepAlive: false, maxSockets: 10 });
  const servidor = createServer(async (req, res) => {
    const corpo = await ler(req);
    if (req.url === '/_prova') { Object.assign(estado, JSON.parse(corpo)); res.end('ok'); return; }
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*', 'Access-Control-Allow-Methods': 'POST, GET', 'Access-Control-Max-Age': '3600' };
    if (estado.fechar) cors.Connection = 'close';
    if (req.method === 'OPTIONS') { res.writeHead(200, cors); res.end(); return; }
    if (req.headers.apikey !== chave) { res.writeHead(401, cors); res.end('{"message":"Invalid API key"}'); return; }
    const funcao = req.url.replace('/rest/v1/rpc/', '');
    const f = estado.falha?.funcao === funcao && estado.falha.vezes > 0 ? estado.falha : null;
    if (f) f.vezes--;
    // cada aparelho do roteiro manda o próprio rótulo e a própria origem no cabeçalho (o Playwright acrescenta depois do CORS)
    const rotulo = decodeURIComponent(req.headers['x-prova-rotulo'] || estado.rotulo), origem = req.headers['x-prova-origem'] || estado.origem;
    const t0 = performance.now();
    const anotar = (status, resposta) => appendFileSync(arquivo, JSON.stringify({ quando: new Date().toISOString(), rotulo, funcao, args: semSegredo(corpo.toString()), sessao: !!req.headers['x-multiplica-sessao'], chave: !!req.headers['x-multiplica-chave'],
      de: req.headers.origin || '', status, ms: Math.round((performance.now() - t0) * 10) / 10, bytes: resposta.length, ...(f ? { falha: f.modo } : {}), resposta: resposta.length > 400000 ? null : semSegredo(resposta.toString()) }) + '\n');
    if (f?.modo === 'antes') { anotar(0, Buffer.from('')); req.socket.destroy(); return; }
    const { host, origin, connection, 'cf-connecting-ip': _a, 'x-forwarded-for': _b, 'x-prova-rotulo': _e, 'x-prova-origem': _f, ...h } = req.headers;
    const ida = request(`${destino}${req.url.replace('/rest/v1', '')}`, { method: req.method, agent: fila, headers: { ...h, 'cf-connecting-ip': origem } }, async (r) => {
      const dados = await ler(r);
      anotar(r.statusCode, dados);
      if (f?.modo === 'depois') { req.socket.destroy(); return; }
      const { connection: _c, 'transfer-encoding': _d, ...volta } = r.headers;
      res.writeHead(r.statusCode, { ...volta, ...cors, 'content-length': dados.length });
      res.end(dados);
    });
    ida.on('error', (e) => { anotar(502, Buffer.from(JSON.stringify({ message: e.message }))); if (!res.headersSent) res.writeHead(502, cors); res.end(); });
    ida.end(corpo);
  });
  servidor.keepAliveTimeout = 20 * 60 * 1000; // a porta não fecha conexão parada: a queda só acontece quando o roteiro pede
  return new Promise((ok, erro) => { servidor.on('error', erro); servidor.listen(porta, '127.0.0.1', () => ok({ fechar: () => { servidor.closeAllConnections(); servidor.close(); fila.destroy(); } })); });
}
