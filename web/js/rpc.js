/* web/js/rpc.js
   Chamada às funções (RPC) do schema multiplica por fetch, sem supabase-js: a Multiplica não usa o login do Supabase.
   Cabeçalhos: apikey (chave pública), Content-Profile (schema) e, com login, x-multiplica-sessao (PROJETO.md, 8.2).
   Limite de 10 segundos por tentativa. Até 2 novas tentativas, com espera crescente, só quando a falha é de conexão,
   de tempo ou do servidor (5xx). Erro de regra do banco volta na hora, traduzido pelo mapa de erros.js.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { ErroDados } from './erros.js';

export const LIMITE_MS = 10000;
export const NOVAS_TENTATIVAS = 2;
export const ESPERAS_MS = [400, 1200];

export function montarChamada({ url, chave, schema, nome, args = {}, sessao = null }) {
  const headers = { apikey: chave, 'Content-Type': 'application/json', 'Content-Profile': schema, Accept: 'application/json' };
  if (sessao) headers['x-multiplica-sessao'] = sessao;
  return { url: `${url.replace(/\/$/, '')}/rest/v1/rpc/${nome}`, opcoes: { method: 'POST', headers, body: JSON.stringify(args) } };
}

// Lê a resposta. Funções públicas: { ok: false, erro, mensagem }. Funções com login: HTTP 400 com message = código.
export function lerResposta(status, corpo) {
  if (status >= 200 && status < 300) {
    if (corpo && typeof corpo === 'object' && corpo.ok === false) {
      const { erro, mensagem, ...resto } = corpo;
      throw new ErroDados(erro || 'servidor', mensagem, resto);
    }
    return corpo;
  }
  if (status >= 500) throw new ErroDados('servidor');
  const codigo = corpo?.message;
  // função sem grant para quem chama (antes do login próprio) ou sem cabeçalho de sessão
  if (status === 401 || status === 403 || corpo?.code === '42501') throw new ErroDados('sessao_invalida');
  if (corpo?.code === 'PGRST202') throw new ErroDados('funcao_ausente');
  if (corpo?.code === 'P0001' && /^[a-z0-9_]+$/.test(codigo || '')) throw new ErroDados(codigo, corpo.details || '');
  throw new ErroDados('resposta_invalida', '');
}

const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const repetivel = (e) => ['rede', 'tempo', 'servidor'].includes(e.codigo);

export async function chamar(chamada, { fetchFn = fetch, limiteMs = LIMITE_MS, esperas = ESPERAS_MS } = {}) {
  let ultimo;
  for (let tentativa = 0; tentativa <= esperas.length; tentativa++) {
    if (tentativa) await dormir(esperas[tentativa - 1]);
    const ctl = new AbortController();
    const relogio = setTimeout(() => ctl.abort(), limiteMs);
    try {
      let r;
      try { r = await fetchFn(chamada.url, { ...chamada.opcoes, signal: ctl.signal }); } catch (e) {
        throw new ErroDados(e?.name === 'AbortError' ? 'tempo' : 'rede');
      }
      const texto = await r.text();
      let corpo = null;
      try { corpo = texto ? JSON.parse(texto) : null; } catch { if (r.ok) throw new ErroDados('resposta_invalida'); }
      return lerResposta(r.status, corpo);
    } catch (e) {
      ultimo = e instanceof ErroDados ? e : new ErroDados('resposta_invalida');
      if (!repetivel(ultimo)) throw ultimo;
    } finally { clearTimeout(relogio); }
  }
  throw ultimo;
}
