/* web/js/rpc.js
   Chamada às funções (RPC) do schema multiplica por fetch, sem supabase-js: a Multiplica não usa o login do Supabase.
   Cabeçalhos: apikey (chave pública), Content-Profile (schema), x-multiplica-sessao com login (PROJETO.md, 8.2) e, em toda
   gravação, x-multiplica-chave: 1 UUID por ação da pessoa. O banco recusa a 2ª gravação com a mesma chave, em 24 horas.
   Limite de 10 segundos por tentativa (60 na planilha). Só a função de leitura (gravacao.js) tem até 2 novas tentativas, com espera
   crescente, quando a falha é de conexão, de tempo ou do servidor (5xx). A que grava é chamada 1 vez: quem repete é a pessoa.
   Erro de regra do banco volta na hora, traduzido pelo mapa de erros.js.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { ErroDados } from './erros.js';

export const LIMITE_MS = 10000;
export const LIMITE_PLANILHA_MS = 60000;
export const ESPERAS_MS = [400, 1200];

export function montarChamada({ url, chave, schema, nome, args = {}, sessao = null, chaveGravacao = null }) {
  const headers = { apikey: chave, 'Content-Type': 'application/json', 'Content-Profile': schema, Accept: 'application/json' };
  if (sessao) headers['x-multiplica-sessao'] = sessao;
  if (chaveGravacao) headers['x-multiplica-chave'] = chaveGravacao;
  return { url: `${url.replace(/\/$/, '')}/rest/v1/rpc/${nome}`, opcoes: { method: 'POST', headers, body: JSON.stringify(args) } };
}

/* A chave de cada gravação. Envio sem resposta guarda a chave: o mesmo clique repetido manda a mesma. Com resposta,
   certa ou de recusa, a chave sai: a próxima ação é nova. Vive só na memória da página. */
export function criarChaves(nova = () => crypto.randomUUID()) {
  const abertas = new Map();
  const envio = (nome, args) => JSON.stringify([nome, args]);
  return {
    de(nome, args) {
      const k = envio(nome, args);
      if (!abertas.has(k)) abertas.set(k, nova());
      return abertas.get(k);
    },
    soltar: (nome, args) => abertas.delete(envio(nome, args)),
  };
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

export async function chamar(chamada, { leitura = false, fetchFn = fetch, limiteMs = LIMITE_MS, esperas = ESPERAS_MS } = {}) {
  const novas = leitura ? esperas : [];
  // gravação curta termina mesmo se a pessoa fecha a página (o navegador aceita até 64 KB assim)
  const extra = !leitura && chamada.opcoes.body.length < 20000 ? { keepalive: true } : {};
  let ultimo;
  for (let tentativa = 0; tentativa <= novas.length; tentativa++) {
    if (tentativa) await dormir(novas[tentativa - 1]);
    const ctl = new AbortController();
    const relogio = setTimeout(() => ctl.abort(), limiteMs);
    try {
      let r;
      try { r = await fetchFn(chamada.url, { ...chamada.opcoes, ...extra, signal: ctl.signal }); } catch (e) {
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
