/* publicacao/parte.mjs
   As partes da web que só alguns acessos recebem. Não são arquivo do pacote: o montar.mjs as grava em parte.gerado.mjs, que vai
   dentro do Worker. Nenhum erro de rota, nenhum caminho codificado e nenhuma mudança em wrangler.jsonc as entrega.
   O navegador manda, num cookie, o bilhete e a prova da sessão (web/js/a-mais.js). O banco diz sim ou não. Só o sim entrega.
   Sem cookie, com bilhete ruim, com o banco fora do ar ou lento: null, e o Worker responde o 404 de sempre. */
import { montarChamada } from '../web/js/rpc.js';
import { SCHEMA, SUPABASE_CHAVE_PUBLICA, SUPABASE_URL } from '../web/js/config.js';
import { PARTE } from './rotas.mjs';
import ARQUIVOS from './parte.gerado.mjs';

const LIMITE_MS = 3000;
const COOKIE = /(?:^|;\s*)bilhete=([0-9a-f]{64})\.([0-9a-f]{64})(?:;|$)/;

export async function lerParte(request, url, buscar = fetch) {
  if (request.method !== 'GET' || !url.pathname.startsWith(PARTE)) return null;
  const nome = url.pathname.slice(PARTE.length);
  if (!Object.hasOwn(ARQUIVOS, nome)) return null;
  const [, p_bilhete, p_sessao] = COOKIE.exec(request.headers.get('Cookie') || '') || [];
  if (!p_bilhete) return null;
  try {
    const c = montarChamada({ url: SUPABASE_URL, chave: SUPABASE_CHAVE_PUBLICA, schema: SCHEMA, nome: 'acesso_conferir', args: { p_bilhete, p_sessao } });
    const r = await buscar(c.url, { ...c.opcoes, signal: AbortSignal.timeout(LIMITE_MS) });
    return r.ok && (await r.json()) === true ? ARQUIVOS[nome] : null;
  } catch (e) {
    console.error('multiplica: conferência do bilhete sem resposta', e?.name);
    return null;
  }
}
