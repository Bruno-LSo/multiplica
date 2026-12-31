/* web/js/dados.js
   Camada de dados única. Toda tela pede dado só por aqui. Uma função por função do banco (banco/LEIA-ME.md, seções 7 e 8,
   e PROJETO.md, seção 8), com o mesmo nome. Os argumentos vêm na ordem dos parâmetros do banco, sem o prefixo p_.
   Modo "supabase": fetch direto nas RPCs (rpc.js). Modo "exemplo": o servidor de exemplo (exemplo/servidor.js) responde
   com o mesmo contrato, sobre dados fictícios. Ele só carrega no modo exemplo.
   Sessão: o token de entrar() fica em sessionStorage, ou em localStorage com "Manter neste aparelho". */
import { MODO, SUPABASE_URL, SUPABASE_CHAVE_PUBLICA, SCHEMA } from './config.js';
import { montarChamada, chamar, criarChaves, LIMITE_MS, LIMITE_PLANILHA_MS } from './rpc.js';
import { ErroDados, SESSAO_TERMINOU, semResposta } from './erros.js';
import { LEITURAS, DEMORAM, grava, ficouSemResposta } from './gravacao.js';

export { ErroDados };

// Parâmetros de cada função, na ordem do banco. Se o banco mudar um nome, muda só aqui.
export const PARAMS = {
  // públicas
  convite_abrir: ['p_slug'],
  convite_cadastrar: ['p_slug', 'p_dados'],
  listas_cadastro: [],
  municipios_buscar: ['p_texto', 'p_uf'],
  titular_pedir: ['p_slug', 'p_pais', 'p_celular', 'p_tipo'],
  entrar: ['p_email', 'p_senha'],
  senha_codigo_pedir: ['p_email'],
  senha_codigo_usar: ['p_email', 'p_codigo', 'p_nova'],
  sair: [],
  // com sessão
  conta_minha: [],
  senha_trocar: ['p_atual', 'p_nova'],
  meus_acessos: [],
  acesso_abrir: ['p_acesso'],
  metricas: [],
  inicio: ['p_acesso'],
  organizacao_resumo: ['p_acesso'],
  pessoas_listar: ['p_acesso', 'p_filtro', 'p_pagina'],
  pessoa_abrir: ['p_acesso', 'p_pessoa'],
  pessoa_acao: ['p_acesso', 'p_ids', 'p_acao', 'p_valor'],
  pessoa_trocar_indicador: ['p_acesso', 'p_pessoa', 'p_novo'],
  rede_abrir: ['p_acesso', 'p_pessoa', 'p_filtro', 'p_raizes'],
  rede_de_fora: ['p_acesso', 'p_pessoa', 'p_filtro', 'p_pagina'],
  liderancas_listar: ['p_acesso', 'p_filtro', 'p_pagina'],
  populacao_listar: ['p_acesso', 'p_uf'],
  mapa_dados: ['p_acesso', 'p_indicador', 'p_campanha', 'p_filtro'],
  regiao_listar: ['p_acesso'],
  regiao_criar: ['p_acesso', 'p_nome', 'p_nivel', 'p_pai', 'p_cor'],
  regiao_mudar: ['p_acesso', 'p_regiao', 'p_dados'],
  regiao_municipio_incluir: ['p_acesso', 'p_regiao', 'p_municipios', 'p_excecao'],
  regiao_municipio_tirar: ['p_acesso', 'p_regiao', 'p_municipios'],
  link_listar: ['p_acesso'],
  link_criar: ['p_acesso', 'p_slug', 'p_tipo', 'p_rotulo', 'p_dono', 'p_perfil', 'p_validade'],
  link_desativar: ['p_acesso', 'p_slug'],
  link_mudar: ['p_acesso', 'p_slug', 'p_dados'],
  link_final_mudar: ['p_acesso', 'p_final'],
  link_dias: ['p_acesso', 'p_slug', 'p_de', 'p_ate'],
  slug_livre: ['p_slug'],
  perfil_listar: ['p_acesso'],
  titular_listar: ['p_acesso'],
  titular_atender: ['p_acesso', 'p_pedido'],
  // Mais da candidatura (seção 8.6 e migrações 14 a 19)
  equipe_listar: ['p_acesso'],
  equipe_incluir: ['p_acesso', 'p_nome', 'p_email', 'p_perfil', 'p_regiao', 'p_pessoa'],
  equipe_senha_nova: ['p_acesso', 'p_membro'],
  equipe_mudar: ['p_acesso', 'p_membro', 'p_dados'],
  equipe_pedido_listar: ['p_acesso'],
  equipe_pedido_aprovar: ['p_acesso', 'p_pedido', 'p_dados'],
  equipe_pedido_recusar: ['p_acesso', 'p_pedido'],
  perfil_criar: ['p_acesso', 'p_dados'],
  perfil_mudar: ['p_acesso', 'p_perfil', 'p_dados'],
  gestao_resumo: ['p_acesso'],
  planilhas_contar: ['p_acesso'],
  planilha: ['p_acesso', 'p_qual', 'p_filtro'],
  planilha_pagina: ['p_acesso', 'p_qual', 'p_filtro', 'p_depois'],
  historico_listar: ['p_acesso', 'p_filtro', 'p_pagina'],
  // organização
  organizacao_campanha_incluir: ['p_acesso', 'p_slug_organizacao'],
  organizacao_ajustar: ['p_acesso', 'p_dados'],
  organizacao_candidatura_criar: ['p_acesso', 'p_dados', 'p_admin_nome', 'p_admin_email'],
  // plataforma
  plataforma_resumo: [],
  plataforma_organizacao_criar: ['p_dados', 'p_admin_nome', 'p_admin_email'],
  plataforma_organizacao_mudar: ['p_organizacao', 'p_dados'],
  plataforma_candidatura_mudar: ['p_campanha', 'p_dados'],
  plataforma_acessos: ['p_alvo'],
  plataforma_perfis: ['p_alvo'],
  plataforma_acesso_incluir: ['p_alvo', 'p_nome', 'p_email', 'p_perfil'],
  plataforma_acesso_tirar: ['p_membro'],
  plataforma_senha_nova: ['p_conta'],
  plataforma_admin_incluir: ['p_nome', 'p_email'],
  plataforma_admin_tirar: ['p_conta'],
  plataforma_historico: ['p_filtro', 'p_pagina'],
  plataforma_emails: ['p_filtro', 'p_pagina'],
  plataforma_planilha: ['p_qual', 'p_alvo'],
  // versão 4 do banco (migrações 1700 a 1705)
  link_reativar: ['p_acesso', 'p_slug'],
  meta_listar: ['p_acesso'],
  meta_gravar: ['p_acesso', 'p_dados'],
  meta_tirar: ['p_acesso', 'p_meta'],
  campanha_abrir: ['p_acesso'],
  campanha_ajustar: ['p_acesso', 'p_dados'],
  aliado_listar: ['p_acesso'],
  aliado_gravar: ['p_acesso', 'p_dados'],
  aliado_tirar: ['p_acesso', 'p_aliado'],
  cenario_listar: ['p_acesso'],
  cenario_gravar: ['p_acesso', 'p_dados'],
  cenario_tirar: ['p_acesso', 'p_cenario'],
  cenario_calcular: ['p_acesso', 'p_dados'],
  // versão 5 do banco (migrações 1800 a 1803)
  conta_nome_mudar: ['p_nome_exibicao'],
  organizacao_candidatura_ajustar: ['p_acesso', 'p_campanha', 'p_dados'],
};
export const PUBLICAS = new Set(['convite_abrir', 'convite_cadastrar', 'listas_cadastro', 'municipios_buscar', 'titular_pedir', 'entrar', 'senha_codigo_pedir', 'senha_codigo_usar']);

// Argumento sem valor fica de fora: o banco usa o padrão do parâmetro.
export const argumentos = (nome, valores) => Object.fromEntries(PARAMS[nome].map((k, i) => [k, valores[i]]).filter(([, v]) => v !== undefined && v !== null));

/* ---------- sessão ---------- */
const CHAVE_SESSAO = 'multiplica.sessao';
export const sessao = {
  ler: () => sessionStorage.getItem(CHAVE_SESSAO) || localStorage.getItem(CHAVE_SESSAO),
  gravar(token, manter) { this.limpar(); (manter ? localStorage : sessionStorage).setItem(CHAVE_SESSAO, token); },
  limpar() { sessionStorage.removeItem(CHAVE_SESSAO); localStorage.removeItem(CHAVE_SESSAO); },
};
let aoTerminar = null;
// A tela registra o que fazer quando a sessão termina (voltar à entrada com a mensagem).
export const aoTerminarSessao = (fn) => { aoTerminar = fn; };

/* ---------- transporte ---------- */
let servidorExemplo = null;
async function transportar(nome, args, token, chaveGravacao = null) {
  if (MODO === 'exemplo') {
    servidorExemplo ||= import('./exemplo/servidor.js');
    return (await servidorExemplo).chamar(nome, args, token, chaveGravacao);
  }
  return chamar(montarChamada({ url: SUPABASE_URL, chave: SUPABASE_CHAVE_PUBLICA, schema: SCHEMA, nome, args, sessao: token, chaveGravacao }), { leitura: LEITURAS.has(nome), limiteMs: DEMORAM.has(nome) ? LIMITE_PLANILHA_MS : LIMITE_MS });
}
const chaves = criarChaves();

async function rpc(nome, valores) {
  const publica = PUBLICAS.has(nome);
  const token = publica ? null : sessao.ler();
  if (!publica && !token) {
    aoTerminar?.('sessao_invalida');
    throw new ErroDados('sessao_invalida');
  }
  const args = argumentos(nome, valores);
  try {
    const r = await transportar(nome, args, token, grava(nome, args) ? chaves.de(nome, args) : null);
    chaves.soltar(nome, args);
    return r;
  } catch (e) {
    if (ficouSemResposta(nome, args, e)) throw semResposta(e); // a chave fica: a repetição manda a mesma
    chaves.soltar(nome, args);
    // a 1ª já entrou e só a resposta se perdeu: para a tela, é gravação feita. repetida diz que a resposta veio sem os dados.
    if (e.codigo === 'gravacao_repetida') return { ...e, repetida: true };
    if (!publica && SESSAO_TERMINOU.has(e.codigo)) { sessao.limpar(); aoTerminar?.(e.codigo); }
    else if (!publica && e.codigo === 'trocar_senha') aoTerminar?.(e.codigo);
    throw e;
  }
}

const dados = Object.fromEntries(Object.keys(PARAMS).map((nome) => [nome, (...v) => rpc(nome, v)]));
// funções que só alguns acessos chamam (a-mais.js); leituras: as que podem repetir sozinhas
export function acrescentarFuncoes(params, leituras = []) {
  Object.assign(PARAMS, params);
  for (const nome of leituras) LEITURAS.add(nome);
  for (const nome of Object.keys(params)) dados[nome] = (...v) => rpc(nome, v);
}

// entrar guarda o token; sair encerra no banco e limpa o aparelho mesmo sem resposta.
dados.entrar = async (email, senha, manter = false) => {
  const r = await rpc('entrar', [email, senha]);
  sessao.gravar(r.token, manter);
  return r;
};
dados.sair = async () => {
  aoTerminar = null; // quem sai por vontade própria não recebe o aviso de sessão terminada de um pedido ainda em andamento
  try { if (sessao.ler()) await transportar('sair', {}, sessao.ler()); } catch { /* sai do aparelho de qualquer jeito */ }
  sessao.limpar();
};
dados.temSessao = () => !!sessao.ler();

export default dados;
