/* web/js/dados.js
   Camada de dados única. Toda tela pede dado só por aqui. Uma função por função da seção 3.7 do PROJETO.md,
   com o mesmo nome, a mesma entrada e a mesma saída.
   Modo "exemplo": devolve web/exemplo/*.json. Não tem regra de negócio: só acha o arquivo, filtra por campo igual e pagina.
   Modo "supabase": chama a RPC do schema multiplica. As 4 funções públicas vão por fetch (página do convite mais leve);
   as funções com login usam supabase-js, carregado só quando preciso. */
import { MODO, SUPABASE_URL, SUPABASE_CHAVE_PUBLICA, SCHEMA } from './config.js';
import { semAcento, slugDoNome } from './regras.js';

export class ErroDados extends Error {
  constructor(codigo, mensagem) { super(mensagem); this.codigo = codigo; }
}
export const POR_PAGINA = 20;

/* ---------- modo exemplo ---------- */
const BASE = new URL('../exemplo/', import.meta.url);
const cache = new Map();
async function ler(arquivo) {
  if (!cache.has(arquivo)) {
    cache.set(arquivo, fetch(new URL(arquivo, BASE)).then((r) => {
      if (r.status === 404) throw new ErroDados('sem_exemplo', 'Esta parte ainda não tem dado de exemplo.');
      if (!r.ok) throw new ErroDados('rede', 'Não foi possível carregar os dados.');
      return r.json();
    }).catch((e) => { cache.delete(arquivo); throw e instanceof ErroDados ? e : new ErroDados('rede', 'Não foi possível carregar os dados.'); }));
  }
  return cache.get(arquivo);
}
const semExemplo = async () => { throw new ErroDados('sem_exemplo', 'Esta parte ainda não tem dado de exemplo.'); };
const LOGIN = 'multiplica.login.exemplo';
const chaveContexto = (ctx) => ctx.membro_id + (ctx.organizacao_id && ctx.campanha_id ? '-' + ctx.campanha_id : '');
const nomeArquivo = (chave) => String(chave).replace(':', '_').replace(/[^a-z0-9_.-]/gi, '');

// filtros de campo igual e texto; a chave do número já escolheu o arquivo
function filtrar(linhas, filtro) {
  const extras = Object.entries(filtro || {}).filter(([k, v]) => k !== 'chave' && v !== '' && v != null);
  const texto = semAcento(filtro?.texto || '').toLowerCase();
  return linhas.filter((l) => extras.every(([k, v]) => k === 'texto' || l[k] === v) && (!texto || semAcento(l.nome).toLowerCase().includes(texto)));
}

const exemplo = {
  async convite_abrir(slug) {
    const c = (await ler('convites.json'))[slug];
    if (!c) throw new ErroDados('slug_inexistente', 'Este convite não existe ou foi desativado.');
    return c;
  },
  async convite_cadastrar(slug, dados) {
    const conv = await exemplo.convite_abrir(slug);
    const cad = await ler('cadastrados.json');
    const campanha = cad.por_convite[slug];
    const ja = cad[campanha][dados.celular];
    if (ja) return { repetido: true, mensagem: 'Este celular já está na rede.', slug: ja, texto_convite: conv.texto_convite };
    const usados = new Set(Object.values(cad[campanha]));
    let novo = slugDoNome(dados.nome), n = 2;
    while (usados.has(novo)) novo = `${slugDoNome(dados.nome)}-${n++}`;
    return { repetido: false, slug: novo, posicao: cad.nivel_convite[slug], texto_convite: conv.texto_convite };
  },
  listas_cadastro: () => ler('listas.json'),
  async municipios_buscar(texto, uf) {
    const q = semAcento(texto).toLowerCase().trim();
    const todos = await ler('municipios.json');
    const achados = todos.filter(([, nome, u]) => (!uf || u === uf) && semAcento(nome).toLowerCase().includes(q));
    achados.sort((a, b) => (semAcento(a[1]).toLowerCase().startsWith(q) ? 0 : 1) - (semAcento(b[1]).toLowerCase().startsWith(q) ? 0 : 1) || a[1].localeCompare(b[1], 'pt-BR'));
    return achados.slice(0, 20).map(([cod_ibge, nome, u]) => ({ cod_ibge, nome, uf: u }));
  },
  async entrar(email, senha) {
    const { senha_exemplo, contas } = await ler('contas.json');
    const e = String(email).trim().toLowerCase();
    if (!(e in contas) || senha !== senha_exemplo) throw new ErroDados('senha_errada', 'E-mail ou senha não conferem.');
    sessionStorage.setItem(LOGIN, e);
    return { email: e };
  },
  async sair() { sessionStorage.removeItem(LOGIN); },
  async esqueci_senha() { return { ok: true }; },
  async sessao() { const e = sessionStorage.getItem(LOGIN); return e ? { email: e } : null; },
  async meus_acessos() {
    const e = sessionStorage.getItem(LOGIN);
    if (!e) throw new ErroDados('sem_login', 'Entre de novo para continuar.');
    return (await ler('contas.json')).contas[e] || [];
  },
  inicio: (ctx) => ler(`inicio/${chaveContexto(ctx)}.json`),
  async pessoas_listar(ctx, filtro = {}, pagina = 1) {
    const lista = await ler(`listas/${chaveContexto(ctx)}/${nomeArquivo(filtro.chave)}.json`);
    const linhas = filtrar(lista.linhas, filtro);
    const paginas = Math.max(1, Math.ceil(linhas.length / POR_PAGINA));
    const p = Math.min(Math.max(1, pagina), paginas);
    return { chave: lista.chave, rotulo: lista.rotulo, medida: lista.medida, total: linhas.length, total_sem_filtro: lista.linhas.length,
      pagina: p, paginas, por_pagina: POR_PAGINA, linhas: linhas.slice((p - 1) * POR_PAGINA, p * POR_PAGINA) };
  },
  async pessoa_abrir(id) {
    const p = (await ler('pessoas.json')).find((x) => x.id === id);
    if (!p) throw new ErroDados('nao_achou', 'Esta pessoa não está mais na rede.');
    return p;
  },
  async pessoa_acao(ids, acao) { return { ok: true, acao, feitas: ids.length }; },
  rede_abrir: semExemplo,
  mapa_dados: (ctx, indicador) => ler(`mapa/${chaveContexto(ctx)}-${nomeArquivo(indicador)}.json`),
  link_listar: semExemplo, link_criar: semExemplo, link_desativar: semExemplo, slug_livre: semExemplo,
  organizacao_resumo: (organizacao) => ler(`organizacao/${nomeArquivo(organizacao)}.json`),
  organizacao_campanha_incluir: semExemplo, organizacao_ajustar: semExemplo,
  planilha: semExemplo, historico_listar: semExemplo, metricas: semExemplo,
  pagamento_incluir: semExemplo, gasto_aprovar: semExemplo,
};

/* ---------- modo supabase ---------- */
// Nomes dos parâmetros de cada RPC. Se o banco mudar um nome, muda só aqui.
const PARAMS = {
  convite_abrir: ['slug'], convite_cadastrar: ['slug', 'dados'], listas_cadastro: [], municipios_buscar: ['texto', 'uf'],
  meus_acessos: [], inicio: ['contexto'], pessoas_listar: ['contexto', 'filtro', 'pagina'], pessoa_abrir: ['id'],
  pessoa_acao: ['ids', 'acao'], rede_abrir: ['pessoa'], mapa_dados: ['contexto', 'indicador'],
  link_listar: ['contexto'], link_criar: ['contexto', 'dados'], link_desativar: ['slug'], slug_livre: ['slug'],
  organizacao_resumo: ['organizacao'], organizacao_campanha_incluir: ['organizacao', 'campanha'], organizacao_ajustar: ['organizacao', 'dados'],
  planilha: ['contexto', 'qual', 'filtro'], historico_listar: ['contexto', 'filtro'], metricas: [],
  pagamento_incluir: ['gasto', 'dados'], gasto_aprovar: ['gasto'],
};
const PUBLICAS = new Set(['convite_abrir', 'convite_cadastrar', 'listas_cadastro', 'municipios_buscar']);
const argumentos = (nome, valores) => Object.fromEntries(PARAMS[nome].map((k, i) => [k, valores[i] ?? null]));
const erroDoBanco = (e) => new ErroDados(e?.hint || e?.code || 'banco', e?.message || 'Não foi possível falar com o servidor.');

let cliente = null;
async function supa() {
  if (cliente) return cliente;
  if (!window.supabase) {
    await new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = new URL('../vendor/supabase.js', import.meta.url).href;
      s.onload = ok; s.onerror = () => falha(new ErroDados('rede', 'Não foi possível carregar o acesso ao servidor.'));
      document.head.append(s);
    });
  }
  cliente = window.supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE_PUBLICA, { db: { schema: SCHEMA } });
  return cliente;
}
async function rpcPublica(nome, args) {
  let r;
  try {
    r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nome}`, { method: 'POST', body: JSON.stringify(args),
      headers: { apikey: SUPABASE_CHAVE_PUBLICA, Authorization: `Bearer ${SUPABASE_CHAVE_PUBLICA}`, 'Content-Type': 'application/json', 'Content-Profile': SCHEMA } });
  } catch { throw new ErroDados('rede', 'Sem conexão. Confira a internet e tente de novo.'); }
  const corpo = await r.json().catch(() => null);
  if (!r.ok) throw erroDoBanco(corpo);
  return corpo;
}
async function rpc(nome, args) {
  if (PUBLICAS.has(nome)) return rpcPublica(nome, args);
  const { data, error } = await (await supa()).rpc(nome, args);
  if (error) throw erroDoBanco(error);
  return data;
}
const supabase = Object.fromEntries(Object.keys(PARAMS).map((nome) => [nome, (...v) => rpc(nome, argumentos(nome, v))]));
Object.assign(supabase, {
  async entrar(email, senha) {
    const { data, error } = await (await supa()).auth.signInWithPassword({ email, password: senha });
    if (error) throw new ErroDados(error.status === 400 ? 'senha_errada' : 'rede', error.status === 400 ? 'E-mail ou senha não conferem.' : 'Não foi possível entrar agora. Tente de novo.');
    return { email: data.user.email };
  },
  async sair() { await (await supa()).auth.signOut(); },
  async esqueci_senha(email) {
    const { error } = await (await supa()).auth.resetPasswordForEmail(email, { redirectTo: new URL('entrar.html', location.href).href });
    if (error) throw new ErroDados('rede', 'Não foi possível enviar agora. Tente de novo.');
    return { ok: true };
  },
  async sessao() { const { data } = await (await supa()).auth.getSession(); return data.session ? { email: data.session.user.email } : null; },
});

/* ---------- saída ---------- */
const dados = MODO === 'supabase' ? supabase : exemplo;
export default dados;
