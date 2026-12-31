/* web/js/exemplo/servidor.js
   Servidor de exemplo: responde às mesmas funções do banco, com a mesma entrada e a mesma saída (banco/LEIA-ME.md e
   PROJETO.md, seção 8, banco na versão 8), sobre web/exemplo/base.json (dados fictícios). Só carrega no modo exemplo (?modo=exemplo).
   As contas seguem as do banco: uma conta única de pessoas (filtradas), da qual saem todo número e toda lista.
   O relógio é o "agora" da base, para os números não mudarem com o dia. Mudanças ficam na memória da página;
   a troca de senha, o nome que aparece, a escolha da organização, os dados da candidatura, o final do link e a candidatura criada ficam guardados na aba,
   para seguir de uma página para outra (do app para o convite, de um acesso para outro). */
import { ErroDados } from '../erros.js';
import { grava } from '../gravacao.js';
import { lerResposta } from '../rpc.js';
import { NOME_REGIAO, podeMensagem, semAcento, digitos, normCelular, normNome, normNomeExibicao, normSlug, normRede, slugDoNome, conferirSenha } from '../regras.js';
import { funcoesGestao } from './gestao.js';
import { eleicaoFaixa, eleicaoProxima } from './eleicao.js';
import { CARGOS } from '../referencias.js';

const URL_BASE = new URL('../../exemplo/', import.meta.url);
const ler = async (arquivo) => {
  const r = await fetch(new URL(arquivo, URL_BASE));
  if (!r.ok) throw new ErroDados('rede');
  return r.json();
};
let B = null, LISTAS = null, MUN = null, AGORA = null, POPULACAO = null;
const DIA = 86400000;
const SENHAS = 'multiplica.exemplo.senhas';
const MUDANCAS = 'multiplica.exemplo.mudancas';
// guarda na aba o que mudou numa conta, organização ou candidatura; carregar() aplica de novo
function guardar(tipo, id, campos) {
  const m = JSON.parse(sessionStorage.getItem(MUDANCAS) || '{}');
  m[tipo] = { ...m[tipo], [id]: { ...(m[tipo] || {})[id], ...campos } };
  sessionStorage.setItem(MUDANCAS, JSON.stringify(m));
}
// as trocas de final valem na ordem em que foram feitas
function guardarTroca(antes, depois) {
  const m = JSON.parse(sessionStorage.getItem(MUDANCAS) || '{}');
  guardar('finais', 'lista', { trocas: [...(m.finais?.lista?.trocas || []), { antes, depois }] });
}
function aplicarMudancas() {
  const m = JSON.parse(sessionStorage.getItem(MUDANCAS) || '{}');
  // a candidatura criada no exemplo: cada lista da base recebe as linhas dela
  for (const listas of Object.values(m.criadas || {})) for (const [lista, linhas] of Object.entries(listas)) B[lista].push(...linhas.filter((l) => lista !== 'contas' || !B.contas.some((c) => c.email === l.email)));
  for (const [email, v] of Object.entries(m.contas || {})) Object.assign(B.contas.find((c) => c.email === email) || {}, v);
  for (const [id, v] of Object.entries(m.organizacoes || {})) Object.assign(org(id) || {}, v);
  for (const [id, v] of Object.entries(m.campanhas || {})) Object.assign(camp(id) || {}, v);
  for (const { antes, depois } of m.finais?.lista?.trocas || []) trocarFinal(antes, depois);
}
// link_final_mudar: o link e tudo que aponta para ele passam ao final novo; o antigo fica em finais_antigos
function trocarFinal(antes, depois) {
  B.finais_antigos = (B.finais_antigos || []).filter((x) => x.slug !== depois).map((x) => (x.atual === antes ? { ...x, atual: depois } : x));
  B.finais_antigos.push({ slug: antes, tipo: 'antigo', ativo: true, atual: depois });
  for (const x of [...B.links, ...B.link_dia, ...B.campanhas, ...B.organizacoes]) if (x.slug === antes) x.slug = depois;
  for (const x of [...B.pessoas, ...B.pedidos_acesso]) if (x.link_slug === antes) x.link_slug = depois;
}
// o nome que aparece (nome_mostrar do banco): o nome de exibição, quando existe; senão, o nome completo
const nomeMostrar = (x) => (x ? x.nome_exibicao || x.nome : undefined);

async function carregar() {
  if (B) return;
  let G;
  [B, LISTAS, MUN, G] = await Promise.all([ler('base.json'), ler('listas.json'), ler('municipios.json'), ler('gestao.json')]);
  MUN = new Map(MUN.map(([cod, nome, uf]) => [cod, { cod, nome, uf, busca: semAcento(nome).toLowerCase() }]));
  AGORA = new Date(B.agora).getTime();
  juntarGestao(G);
  aplicarMudancas();
  B.porId = new Map(B.pessoas.map((p) => [p.id, p]));
  recalcularRede();
}

// gestao.json: perfis com id, equipe, plataforma, simulação, metas e histórico. Cada membro passa a apontar
// para o perfil da campanha ou da organização, como na tabela membro do banco.
function juntarGestao(G) {
  B.contas.push(...G.contas);
  B.campanhas.push(...G.candidaturas_extra);
  B.perfis = [...G.perfis, ...G.perfis_solo];
  for (const m of B.membros) {
    const pf = B.perfis.find((p) => (p.campanha_id || null) === m.campanha_id && (p.organizacao_id || null) === m.organizacao_id && p.tipo === m.perfil.tipo && p.fixo);
    Object.assign(m, { perfil_id: pf.id, regiao_id: null, ativo: true, criado_em: '2026-10-01T11:00:00-03:00' });
    delete m.perfil;
  }
  B.membros.push(...G.membros, ...G.membros_solo);
  for (const [id, texto] of Object.entries(G.textos_convite)) camp(id).convite_texto = texto;
  // nome que aparece (versão 5): algumas pessoas e contas fictícias escolheram um apelido
  for (const [id, apelido] of Object.entries(G.nomes_exibicao.pessoas)) B.pessoas.find((p) => p.id === id).nome_exibicao = apelido;
  for (const [email, apelido] of Object.entries(G.nomes_exibicao.contas)) B.contas.find((c) => c.email === email).nome_exibicao = apelido;
  for (const [id, ate] of Object.entries(G.metas_campanha)) camp(id).meta_ate = ate;
  Object.assign(B, { admins: G.admins, metas: G.metas, aliados: G.aliados, cenarios: G.cenarios, auditoria: G.auditoria, pedidos_acesso: G.pedidos_acesso });
  B.gastos = G.gastos; // @parte
}
const perfilDe = (m) => B.perfis.find((p) => p.id === m.perfil_id);

// caminho (ids de cima para baixo), nível e fonte inicial, como o gatilho do banco
function recalcularRede() {
  for (const p of B.pessoas) {
    const acima = [];
    for (let q = B.porId.get(p.indicado_por); q; q = B.porId.get(q.indicado_por)) acima.unshift(q.id);
    p.acima = acima;
    p.nivel = acima.length;
    p.fonte_inicial = acima[1] || p.id;
  }
}

const erro = (codigo, texto = '') => { throw new ErroDados(codigo, texto); };
const falha = (codigo, mensagem, extra = {}) => ({ ok: false, erro: codigo, mensagem, ...extra });
const t = (iso) => new Date(iso).getTime();
const munNome = (cod) => MUN.get(cod)?.nome;
const camp = (id) => B.campanhas.find((c) => c.id === id);
const org = (id) => B.organizacoes.find((o) => o.id === id);
const antigoDe = (slug) => (B.finais_antigos || []).find((l) => l.slug === slug);
const linkDe = (slug) => B.links.find((l) => l.slug === slug) || antigoDe(slug); // final que já foi de um convite também não serve a outro
const linkAtual = (slug) => linkDe(antigoDe(slug)?.atual || slug);
const linkPessoal = (pid) => B.links.find((l) => l.dono_pessoa === pid && l.tipo === 'pessoal')?.slug ?? null;
const ativas = (campanha) => B.pessoas.filter((p) => p.campanha_id === campanha && !p.removido_em);
const diretasDe = (id, area) => B.pessoas.filter((f) => f.indicado_por === id && !f.removido_em && (!area?.muns || area.muns.has(f.municipio_cod))).length;

/* ---------- sessão ---------- */
const senhas = () => JSON.parse(sessionStorage.getItem(SENHAS) || '{}');
const contaDe = (token) => {
  const email = token?.startsWith('exemplo:') ? token.slice(8) : null;
  const c = B.contas.find((x) => x.email === email);
  if (!c) erro('sessao_invalida');
  const s = senhas()[c.email];
  return { ...c, senha: s?.senha ?? c.senha_inicial ?? B.senha, trocar_senha: s ? false : c.trocar_senha };
};
const esquecerSenha = (email) => { const t = senhas(); delete t[email]; sessionStorage.setItem(SENHAS, JSON.stringify(t)); };
const frenteDa = (campanha) => B.vinculos.some((v) => v.campanha_id === campanha && org(v.organizacao_id).tipo === 'frente');
// perfil criado com a permissão financeira: quem não a tem não vê o nome (perfil_oculto, migração 68) // @parte
const perfilOculto = (c, pf) => !!pf?.financeiro && pf.tipo === 'personalizado' && !c?.financeiro; // @parte
// @publico const perfilOculto = () => false;
// destinos de quem abre a candidatura pela organização (destinos_pela_organizacao)
const destinosPelaOrganizacao = (pf, campanha) => B.perfis.find((p) => p.campanha_id === campanha && p.tipo === 'acesso_total' && p.fixo).destinos
  .filter((d) => d !== 'gastos' || pf.financeiro) // @parte
  .filter((d) => (pf.tipo === 'acesso_total' || !['equipe', 'ajustes', 'historico'].includes(d)));
// membro da organização que abre a candidatura dela: Acesso total primeiro, como acesso_contexto
const viaOrganizacao = (email, campanha) => B.membros.filter((x) => x.conta === email && x.ativo && x.organizacao_id && ['acesso_total', 'personalizado'].includes(perfilDe(x).tipo)
  && org(x.organizacao_id).ativo !== false && B.vinculos.some((v) => v.organizacao_id === x.organizacao_id && v.campanha_id === campanha))
  .sort((a, b) => (perfilDe(b).tipo === 'acesso_total') - (perfilDe(a).tipo === 'acesso_total'))[0];
function contexto(token, acesso) {
  const conta = contaDe(token);
  let m = B.membros.find((x) => x.id === acesso && x.conta === conta.email && x.ativo);
  // a organização abre a candidatura dela passando o id da campanha como acesso (seção 8.6)
  const via = m ? null : viaOrganizacao(conta.email, acesso);
  if (via) m = via;
  if (!m) erro('sem_permissao', 'Você não tem acesso a esta área.');
  const pf = perfilDe(m);
  const campanha_id = via ? acesso : m.campanha_id;
  if (campanha_id && camp(campanha_id).situacao === 'encerrada') erro('sem_permissao', 'Você não tem acesso a esta área.');
  if (m.organizacao_id && !via && org(m.organizacao_id).ativo === false) erro('sem_permissao', 'Você não tem acesso a esta área.');
  // a área do perfil (migração 64): raiz para quem vê a própria rede, muns para quem é preso à região, null para a rede inteira
  const eu = via ? null : m.pessoa_id, raiz = !via && pf.so_propria_rede ? eu : null;
  if (!via && pf.so_propria_rede && (!raiz || B.porId.get(raiz).removido_em)) erro('sem_permissao', 'Seu acesso está ligado a uma pessoa que saiu da rede.');
  const muns = !via && pf.preso_a_regiao && m.regiao_id ? municipiosDaRegiao(m.regiao_id) : null;
  return { m, conta, destinos: via ? destinosPelaOrganizacao(pf, acesso) : pf.destinos, preso: !via && !!(pf.so_propria_rede || pf.preso_a_regiao), campanha_id, organizacao_id: via ? null : m.organizacao_id, via_organizacao: via ? m.organizacao_id : null, perfil: pf, tipo: pf.tipo,
    ver: pf.ver_dados_pessoais, editar: pf.editar,
    financeiro: pf.financeiro, // @parte
    eu, raiz, area: raiz || muns ? { raiz, muns, eu } : null };
}
function exigir(c, o) {
  if (o === 'campanha' && !c.campanha_id) erro('sem_permissao', 'Esta área é da campanha.');
  if (o === 'organizacao' && !c.organizacao_id) erro('sem_permissao', 'Esta área é da organização.');
  if (o === 'acesso_total' && c.tipo !== 'acesso_total') erro('sem_permissao', 'Só o perfil Acesso total faz isso.');
  if (o === 'editar' && !c.editar) erro('sem_permissao', 'Seu perfil não altera dados.');
}

// pode_area e exigir_area: o Acesso total, ou o perfil criado que tem o destino. Gravar pede edição e a rede inteira
const podeArea = (c, area) => c.tipo === 'acesso_total'
  || (c.tipo === 'personalizado' && c.destinos.includes(area === 'equipe' && c.organizacao_id ? 'acessos' : area === 'pedidos' ? 'pessoas' : area));
function exigirArea(c, area, gravar = false) {
  if (!podeArea(c, area)) erro('sem_permissao', 'Seu perfil não abre esta área. Peça a quem tem Acesso total.');
  if (!gravar) return;
  exigir(c, 'editar');
  if (c.preso) erro('sem_permissao', 'Seu perfil vê só uma parte da rede. Esta mudança vale para a candidatura inteira.');
}
// quem abre a função: 1 dos destinos basta
const exigirDestino = (c, nomes) => { if (!nomes.some((n) => c.destinos.includes(n))) erro('sem_permissao', 'Seu perfil não abre esta área.'); };
const conviteVe = (c, l) => l.campanha_id === c.campanha_id && ((c.eu && l.dono_pessoa === c.eu) || (l.tipo !== 'pessoal' && podeArea(c, 'convites') && !c.preso && (c.ver || !l.dono_pessoa)));
const conviteEdita = (c, l) => !!l && l.campanha_id === c.campanha_id && ((!!c.eu && l.dono_pessoa === c.eu) || (podeArea(c, 'convites') && c.editar && !c.preso));

/* ---------- a conta única (conta_pessoas) ---------- */
function municipiosDaRegiao(id) {
  const ids = new Set([id]);
  for (let mudou = true; mudou;) { mudou = false; for (const r of B.regioes) if (ids.has(r.pai) && !ids.has(r.id)) { ids.add(r.id); mudou = true; } }
  return new Set(B.regioes.filter((r) => ids.has(r.id)).flatMap((r) => r.municipios));
}
function eLideranca(p) {
  return p.papel !== 'candidato' && (p.papel === 'lideranca' || diretasDe(p.id) >= 3);
}
// dia no fuso de São Paulo, como o banco (dia_br)
// criar o formatador a cada conta travava Hoje por quase 1 segundo
const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
const diaBr = (ms) => formatoDia.format(new Date(ms));
// dias do calendário de hoje até a data; null sem data
const diasAte = (dia) => (dia ? Math.round((Date.parse(dia) - Date.parse(diaBr(AGORA))) / DIA) : null);
const desdeDias = (n) => diaBr(AGORA - (n - 1) * DIA); // dias do calendário, hoje incluso
// a candidatura não conta. chave (1) e chaves (vários): a pessoa precisa estar em todos os grupos
function filtradas(campanha, area, eu, f = {}) {
  const grupos = [f.chave || 'rede_total', ...(f.chaves || [])];
  const reg = f.regiao ? municipiosDaRegiao(f.regiao) : null;
  const texto = semAcento(f.texto || '').toLowerCase().trim();
  const dig = digitos(f.texto || '');
  const entrou = (p, n) => diaBr(t(p.entrada_em)) >= desdeDias(n);
  const recentes14 = grupos.includes('liderancas_ativas')
    ? new Set(ativas(campanha).filter((d) => entrou(d, 14)).flatMap((d) => d.acima)) : null;
  const noGrupo = (p, g) => ({
    rede_total: () => true, cidades: () => true,
    diretas: () => p.indicado_por === eu,
    confirmados: () => p.situacao === 'confirmado',
    pendentes: () => p.situacao === 'pendente',
    novos_7d: () => entrou(p, 7),
    novos_14d: () => entrou(p, 14),
    liderancas: () => eLideranca(p),
    liderancas_ativas: () => eLideranca(p) && recentes14.has(p.id),
    sem_contato: () => !p.contatos.length,
  })[g]?.() ?? false;
  return ativas(campanha).filter((p) => p.papel !== 'candidato' && (!area?.raiz || p.acima.includes(area.raiz)) && (!area?.muns || area.muns.has(p.municipio_cod))
    && (!reg || reg.has(p.municipio_cod))
    && (!f.municipio || p.municipio_cod === f.municipio) && (!f.uf || p.uf === f.uf)
    && (!f.papel || p.papel === f.papel) && (!f.situacao || p.situacao === f.situacao)
    && (!f.fonte || (p.fonte_inicial === f.fonte && p.id !== f.fonte)) && (!f.indicado_por || p.indicado_por === f.indicado_por)
    && (!f.segmento || p.segmento === f.segmento) && (!f.canal || (p.canal === 'qr') === (f.canal === 'qr'))
    && (!f.link || p.link_slug === f.link) && (!f.rede || p.redes.some((r) => r.rede === f.rede))
    && (!f.entrada_de || diaBr(t(p.entrada_em)) >= f.entrada_de) && (!f.entrada_ate || diaBr(t(p.entrada_em)) <= f.entrada_ate)
    && (!f.consentimento || (f.consentimento === 'sem_mensagens' ? !podeMensagem(p) : p.consentimentos.some((k) => k.tipo === f.consentimento && !k.revogado_em)))
    && (!f.sub_rede_de || p.acima.includes(f.sub_rede_de))
    && (!texto || semAcento(`${p.nome}|${p.nome_exibicao || ''}`).toLowerCase().includes(texto) || (dig.length >= 4 && (p.celular || '').includes(dig)))
    && grupos.every((g) => noGrupo(p, g)));
}
function validarFiltro(f = {}) {
  const ok = ['chave', 'chaves', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede', 'texto', 'consentimento', 'campanha', 'entrada_de', 'entrada_ate', 'sub_rede_de', 'segmento'];
  for (const k of Object.keys(f)) if (!ok.includes(k)) erro('filtro_invalido', `Filtro desconhecido: ${k}.`);
  if (f.consentimento && !['cadastro', 'mensagens', 'organizacao', 'sem_mensagens'].includes(f.consentimento)) erro('filtro_invalido', 'Autorização desconhecida no filtro.');
  if (f.segmento && !LISTAS.segmentos.some((s) => s.chave === f.segmento)) erro('filtro_invalido', 'Área de atuação desconhecida no filtro.');
  if (f.chaves && !Array.isArray(f.chaves)) erro('filtro_invalido', 'Os grupos vêm em lista.');
  for (const k of [f.chave, ...(f.chaves || [])].filter(Boolean)) {
    const m = B.metricas.find((x) => x.chave === k);
    if (!m) erro('chave_invalida');
    if (m.lista === 'pedidos') erro('chave_de_outra_lista');
  }
  for (const k of ['entrada_de', 'entrada_ate']) if (f[k] && !/^\d{4}-\d{2}-\d{2}$/.test(f[k])) erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  return f;
}
// sem ver dado pessoal, o nome e o link pessoal não servem de busca (filtro_do_acesso)
function filtroDo(c, f = {}) {
  if (!c.ver && (f.texto || (f.link && linkDe(f.link)?.dono_pessoa))) erro('sem_permissao', 'Seu perfil não vê dados pessoais.');
  return validarFiltro({ ...f });
}
// as entradas divididas por link e por QR, contadas cada uma por si. canal é filtro só daqui: a tela não o manda
const porCanal = (c, f) => ({ por_link: valor(c.campanha_id, c.area, c.eu, 'rede_total', { ...f, canal: 'link' }), por_qr: valor(c.campanha_id, c.area, c.eu, 'rede_total', { ...f, canal: 'qr' }) });
// pedidos_do_acesso: o pedido do titular que está na área de quem pede
const pedidosDaArea = (campanha, area) => B.pedidos.filter((x) => x.campanha_id === campanha && !x.atendido_em && naArea(area, B.porId.get(x.pessoa_id))).sort((a, b) => t(a.prazo_em) - t(b.prazo_em));
function valor(campanha, area, eu, chave, extra = {}) {
  if (chave === 'pedidos_abertos') return pedidosDaArea(campanha, area).length;
  const ps = filtradas(campanha, area, eu, { ...extra, chave });
  return chave === 'cidades' ? new Set(ps.map((p) => p.municipio_cod)).size : ps.length;
}
const numeros = (campanha, area, eu, contextoNome) => B.metricas
  .filter((m) => m.contextos.includes(contextoNome) && (m.chave !== 'diretas' || eu))
  .map((m) => ({ chave: m.chave, rotulo: m.rotulo, medida: m.medida, cor: m.cor, lista: m.lista, valor: valor(campanha, area, eu, m.chave),
    // fora da organização, os 2 números que viram ação de mensagem dizem quantas autorizaram
    ...(contextoNome !== 'organizacao' && ['sem_contato', 'novos_7d'].includes(m.chave) ? { autorizaram: valor(campanha, area, eu, m.chave, { consentimento: 'mensagens' }) } : {}) }));

// a resposta para na área de quem pede, como na_area do banco (migração 64): sem área, a rede inteira
const naArea = (area, q) => !!q && (!area || q.id === area.eu || ((!area.raiz || q.id === area.raiz || q.acima.includes(area.raiz)) && (!area.muns || area.muns.has(q.municipio_cod))));
// quem está acima, sem furo, até o topo da área, como trilha_na_area do banco: para na 1ª pessoa de fora
const trilhaDe = (c, p) => { const l = p.acima.map((id) => B.porId.get(id)); return l.slice(l.findLastIndex((a) => !naArea(c.area, a)) + 1); };
// o link de entrada com dono de fora da área não sai: o endereço costuma ter o nome do dono
function linkDeEntrada(c, slug) {
  const dono = linkDe(slug)?.dono_pessoa;
  return !dono || (c.ver && naArea(c.area, B.porId.get(dono))) ? slug : undefined;
}
const segmentoDe = (p) => LISTAS.segmentos.find((s) => s.chave === p.segmento)?.nome;
function pessoaJson(p, ver, area) {
  const acima = B.porId.get(p.indicado_por), pai = naArea(area, acima) ? acima : undefined;
  const o = { id: p.id, nome: ver ? nomeMostrar(p) : undefined, celular: ver ? p.celular : undefined, email: ver ? p.email : undefined,
    municipio_cod: p.municipio_cod, municipio: munNome(p.municipio_cod), uf: p.uf, papel: p.papel, situacao: p.situacao, nivel: p.nivel,
    entrada_em: p.entrada_em, mensagens: podeMensagem(p), indicado_por: pai?.id, indicado_por_nome: ver && pai ? nomeMostrar(pai) : undefined, diretas: diretasDe(p.id, area) };
  return JSON.parse(JSON.stringify(o));
}

/* ---------- apresentacao: a única que decide o que aparece de Partido ou Frente ---------- */
function apresentacao(orgId, campId) {
  const o = orgId && org(orgId);
  const c = campId && camp(campId);
  let s;
  if (o?.tipo === 'frente') s = { contexto: 'frente', organizacao: o.exibicao === 'marca' ? { nome: o.marca_nome } : o.exibicao === 'responsavel' ? { nome: o.responsavel_nome } : null };
  else if (o?.tipo === 'partido') s = { contexto: 'partido', organizacao: o.exibicao === 'nada' ? null : { nome: o.marca_nome, sigla: o.partido_sigla } };
  else s = { contexto: 'campanha', organizacao: null };
  if (c) {
    const frente = o?.tipo === 'frente';
    s.candidatura = JSON.parse(JSON.stringify({ nome: c.nome, nome_urna: c.nome_urna, cargo: c.cargo, eleicao_ano: c.eleicao_ano, ufs: c.ufs, municipio: munNome(c.municipio_cod),
      numero: frente ? undefined : c.numero, partido: frente || !c.partido_sigla ? undefined : { sigla: c.partido_sigla, nome: B.partidos[c.partido_sigla] } }));
  }
  return s;
}
// O link pessoal de quem entrou por um link da Frente herda a Frente: no exemplo, a Frente vale para a candidatura do Caio.
const orgDoLink = (l) => l.organizacao_id || (l.campanha_id === 'c-caio' ? 'o-frente' : (l.campanha_id === 'c-renata' ? 'o-partido' : null));
// quem_ve do banco: a candidatura e cada organização ativa dela, pela escolha de cada uma; com "nada", a coordenação
function quemVe(l) {
  const c = camp(l.campanha_id);
  if (!c) return null;
  const frente = org(orgDoLink(l))?.tipo === 'frente';
  const itens = [...new Set(B.vinculos.filter((v) => v.campanha_id === c.id).map((v) => org(v.organizacao_id)).filter((o) => o.ativo !== false).map((o) =>
    (o.tipo === 'partido' && !frente && o.exibicao !== 'nada' ? o.marca_nome
      : o.tipo === 'frente' && o.exibicao === 'marca' ? o.marca_nome
        : o.tipo === 'frente' && o.exibicao === 'responsavel' ? o.responsavel_nome : 'a coordenação da candidatura')))].sort();
  const todos = [`a candidatura de ${c.nome}${c.nome.toLowerCase() === c.nome_urna.toLowerCase() ? '' : ` (${c.nome_urna})`}`, ...itens];
  return `Quem guarda e vê o seu cadastro: ${todos.length === 1 ? todos[0] : `${todos.slice(0, -1).join(', ')} e ${todos.at(-1)}`}.`;
}

/* ---------- funções públicas ---------- */
function linkAtivo(slug) {
  const l = linkAtual(String(slug || '').trim().toLowerCase());
  if (!l) erro('slug_nao_existe', 'Este convite não existe. Confira o link.');
  if (!l.ativo) erro('link_inativo');
  if (l.validade && t(l.validade) < AGORA) erro('link_vencido');
  return l;
}
// link de equipe: 1 pedido de acesso aberto por pessoa (acesso_pedir)
function pedirAcesso(l, p, email, ja_estava) {
  if (l.tipo !== 'equipe' || B.pedidos_acesso.some((x) => x.pessoa_id === p.id && x.situacao === 'aberto')) return;
  const pf = B.perfis.find((x) => x.campanha_id === l.campanha_id && (x.id === l.perfil || x.nome === l.perfil));
  B.pedidos_acesso.push({ id: `pa-${B.pedidos_acesso.length + 1}`, campanha_id: l.campanha_id, pessoa_id: p.id, link_slug: l.slug, perfil_id: pf.id, email: email || null, ja_estava, pedido_em: new Date(AGORA).toISOString(), situacao: 'aberto' });
}
let errosDeEntrada = 0;
const publicas = {
  convite_abrir({ p_slug }) {
    const l = linkAtivo(p_slug);
    const c = camp(l.campanha_id);
    const dono = B.porId.get(l.dono_pessoa);
    const dia = new Date(AGORA).toISOString().slice(0, 10);
    const d = B.link_dia.find((x) => x.slug === l.slug && x.dia === dia) || (B.link_dia.push({ slug: l.slug, dia, visitas: 0, cadastros: 0 }), B.link_dia.at(-1));
    d.visitas++;
    return { ok: true, slug: l.slug, tipo: l.tipo, rotulo: l.tipo === 'nomeado' ? l.rotulo : undefined,
      quem_chamou: dono ? (dono.papel === 'candidato' ? c.nome_urna : dono.nome_exibicao || dono.nome.split(' ')[0]) : undefined,
      trazidas: l.tipo === 'pessoal' ? diretasDe(dono.id) : undefined,
      espera_aprovacao: l.tipo === 'equipe' || undefined,
      apresentacao: apresentacao(orgDoLink(l), l.campanha_id), campos: [...new Set([...(c?.campos_cadastro || []), ...(l.tipo === 'equipe' ? ['email'] : [])])], texto: c?.convite_texto ?? null, termos: B.termos, quem_ve: quemVe(l), exclusao: B.exclusao };
  },
  convite_cadastrar({ p_slug, p_dados: d = {} }) {
    const l = linkAtivo(p_slug);
    if (l.tipo === 'candidatura') erro('link_de_candidatura');
    if (d.consentimentos?.cadastro !== true) erro('consentimento_obrigatorio');
    if (!d.municipio) erro('municipio_vazio');
    const nome = normNome(d.nome); if (nome.erro) erro('nome_incompleto', nome.erro);
    const apelido = normNomeExibicao(d.nome_exibicao); if (apelido.erro) erro('nome_exibicao_invalido');
    const cel = normCelular(d.pais || 'BR', d.celular, LISTAS); if (cel.erro) erro('celular_tamanho', cel.erro);
    const c = camp(l.campanha_id), campos = c.campos_cadastro || [], agora = new Date(AGORA).toISOString();
    if (campos.includes('nascimento') && d.tem_16_anos !== true) erro('idade_nao_declarada');
    const existe = B.pessoas.find((p) => p.campanha_id === c.id && p.celular === cel.valor);
    if (existe) {
      const primeiro = (s) => semAcento(String(s || '').trim()).toLowerCase().split(/\s+/)[0];
      if (!existe.removido_em && primeiro(existe.nome) === primeiro(d.nome)) {
        // quem saiu das mensagens volta por ato próprio: o convite, com a caixa marcada
        if (d.consentimentos.mensagens === true && !podeMensagem(existe)) existe.consentimentos.push({ tipo: 'mensagens', versao: 1, aceito_em: agora, revogado_em: null });
        return falha('celular_ja_na_rede', 'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.', (pedirAcesso(l, existe, d.email, true), { link: linkPessoal(existe.id), espera_aprovacao: l.tipo === 'equipe' || undefined }));
      }
      return falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.');
    }
    const indicador = l.dono_pessoa || ativas(c.id).find((p) => p.papel === 'candidato')?.id || null; // candidatura nova ainda não tem ninguém
    const id = `${c.id}-n${B.pessoas.length}`;
    const p = { id, campanha_id: c.id, nome: nome.valor, nome_exibicao: apelido.valor, celular: cel.valor, municipio_cod: d.municipio, uf: MUN.get(d.municipio)?.uf, papel: 'apoiador',
      situacao: 'pendente', indicado_por: indicador, entrada_em: new Date(AGORA).toISOString(), canal: d.canal || 'link', link_slug: l.slug,
      cep: (campos.includes('endereco') && d.cep) || undefined, segmento: (campos.includes('segmento') && d.segmento) || undefined, email: d.email || undefined,
      redes: (d.redes || []).map((r) => ({ rede: r.rede, identificador: r.conta })), contatos: [],
      consentimentos: ['cadastro', 'mensagens'].filter((k) => d.consentimentos?.[k]).map((tipo) => ({ tipo, versao: B.termos.find((x) => x.tipo === tipo).versao, aceito_em: new Date(AGORA).toISOString(), revogado_em: null })) };
    B.pessoas.push(p); B.porId.set(id, p); recalcularRede();
    let slug = slugDoNome(p.nome), n = 2;
    while (linkDe(slug)) slug = `${slugDoNome(p.nome)}-${n++}`;
    B.links.push({ slug, campanha_id: c.id, dono_pessoa: id, tipo: 'pessoal', ativo: true, criado_em: p.entrada_em });
    pedirAcesso(l, p, d.email, false);
    return { ok: true, slug, nome: nomeMostrar(p), nivel: p.nivel, situacao: p.situacao, espera_aprovacao: l.tipo === 'equipe' || undefined };
  },
  listas_cadastro: () => ({ ...LISTAS, filtra_segmento: true, eleicoes: Object.fromEntries(CARGOS.map(([chave, , abrangencia]) => [chave, eleicaoProxima(abrangencia, diaBr(AGORA))])), eleicao_faixa: eleicaoFaixa(diaBr(AGORA)), autorizacoes: [{ chave: 'mensagens', nome: 'Autorizou' }, { chave: 'sem_mensagens', nome: 'Não autorizou' }] }),
  municipios_buscar({ p_texto, p_uf }) {
    const q = semAcento(p_texto || '').toLowerCase().trim();
    if (q.length < 2) return { ok: true, municipios: [] };
    const achados = [...MUN.values()].filter((m) => (!p_uf || m.uf === p_uf) && m.busca.includes(q));
    achados.sort((a, b) => (b.busca.startsWith(q) - a.busca.startsWith(q)) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { ok: true, municipios: achados.slice(0, 20).map(({ cod, nome, uf }) => ({ cod, nome, uf })) };
  },
  titular_pedir({ p_slug, p_pais, p_celular, p_tipo }) {
    const tipo = String(p_tipo || '').trim().toLowerCase();
    if (!['excluir', 'parar_mensagens'].includes(tipo)) return falha('tipo_invalido', 'Escolha o pedido na lista.');
    const resposta = { ok: true, tipo, mensagem: tipo === 'excluir'
      ? 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, a campanha apaga os seus dados em até 48 horas.'
      : 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, as mensagens param a partir de agora.' };
    const l = linkDe(String(p_slug || '').toLowerCase());
    const p = l?.tipo === 'pessoal' ? B.porId.get(l.dono_pessoa) : null;
    const cel = normCelular(p_pais || 'BR', p_celular, LISTAS);
    if (!p || cel.erro || p.celular !== cel.valor) return resposta;
    if (tipo === 'excluir') {
      if (!B.pedidos.some((x) => x.pessoa_id === p.id && x.tipo === 'excluir' && !x.atendido_em)) {
        B.pedidos.push({ id: `pt-${B.pedidos.length + 1}`, campanha_id: p.campanha_id, pessoa_id: p.id, tipo, pedido_em: new Date(AGORA).toISOString(),
          prazo_em: new Date(AGORA + 48 * 3600000).toISOString(), atendido_em: null });
      }
    } else p.consentimentos.forEach((k) => { if (k.tipo === 'mensagens' && !k.revogado_em) k.revogado_em = new Date(AGORA).toISOString(); });
    return resposta;
  },
  entrar({ p_email, p_senha }) {
    const email = String(p_email || '').trim().toLowerCase();
    const c = B.contas.find((x) => x.email === email);
    const s = c && contaDe('exemplo:' + email);
    // do 5º erro seguido em diante, espera (seção 8.2); no exemplo, 3 segundos
    if (!c || p_senha !== s.senha) return falha('entrada_recusada', 'E-mail ou senha não conferem.', ++errosDeEntrada >= 5 ? { espere_segundos: 3 } : {});
    errosDeEntrada = 0;
    return { ok: true, token: 'exemplo:' + email, trocar_senha: s.trocar_senha, conta: { nome: nomeMostrar(c), email } };
  },
};

/* ---------- "Esqueci a senha" ---------- */
// no exemplo nenhum e-mail sai: o código é sempre 000000, e a tela diz isso
Object.assign(publicas, {
  senha_codigo_pedir: () => ({ ok: true }),
  senha_codigo_usar({ p_email, p_codigo, p_nova }) {
    const email = String(p_email || '').trim().toLowerCase(), regra = conferirSenha(String(p_nova || ''), email);
    if (regra) return falha(regra, '');
    if (p_codigo !== '000000' || !B.contas.some((x) => x.email === email)) return falha('codigo_invalido', '');
    sessionStorage.setItem(SENHAS, JSON.stringify({ ...senhas(), [email]: { senha: p_nova } }));
    return { ok: true };
  },
});

/* ---------- funções com sessão ---------- */
const comSessao = {
  sair: () => ({ ok: true }),
  conta_minha(_, token) {
    const c = contaDe(token);
    return { id: c.email, nome: nomeMostrar(c), nome_completo: c.nome, nome_exibicao: c.nome_exibicao || null, email: c.email, trocar_senha: c.trocar_senha,
      plataforma: B.admins.some((a) => a.conta === c.email && a.ativo) };
  },
  // a conta da sessão muda o próprio nome que aparece; vazio volta ao nome completo
  conta_nome_mudar({ p_nome_exibicao }, token) {
    const c = contaDe(token);
    const r = normNomeExibicao(p_nome_exibicao);
    if (r.erro) erro('nome_exibicao_invalido');
    const conta = B.contas.find((x) => x.email === c.email);
    conta.nome_exibicao = r.valor;
    guardar('contas', c.email, { nome_exibicao: r.valor });
    return comSessao.conta_minha({}, token);
  },
  senha_trocar({ p_atual, p_nova }, token) {
    const c = contaDe(token);
    if (p_atual !== c.senha) erro('senha_atual_errada');
    const n = String(p_nova || '');
    if (n.length < 10 || n.length > 72 || !/\p{L}/u.test(n) || !/\d/.test(n)) erro('senha_fraca');
    if (n.toLowerCase() === c.email) erro('senha_igual_email');
    if (n === c.senha) erro('senha_repetida');
    sessionStorage.setItem(SENHAS, JSON.stringify({ ...senhas(), [c.email]: { senha: n } }));
    return { ok: true };
  },
  meus_acessos(_, token) {
    const c = contaDe(token);
    const diretos = B.membros.filter((m) => m.conta === c.email && m.ativo && (!m.campanha_id || camp(m.campanha_id).situacao !== 'encerrada') && (!m.organizacao_id || org(m.organizacao_id).ativo !== false)).map((m) => {
      const ca = camp(m.campanha_id), o = org(m.organizacao_id), pf = perfilDe(m);
      return { acesso: m.id, tipo: ca ? 'campanha' : 'organizacao', campanha_id: m.campanha_id, organizacao_id: m.organizacao_id, via_organizacao: null,
        nome: ca ? ca.nome_urna : o.nome, cargo: ca?.cargo ?? null, perfil: pf.nome, perfil_tipo: pf.tipo, destinos: pf.destinos, dado_pessoal: pf.ver_dados_pessoais, editar: pf.editar,
        ...(pf.financeiro ? { financeiro: true, mais: true } : {}), // @parte
        so_propria_rede: !!pf.so_propria_rede, preso_a_regiao: !!pf.preso_a_regiao };
    });
    // as candidaturas que a organização abre: o acesso é o id da campanha
    const vias = [...new Set(B.vinculos.map((v) => v.campanha_id))].filter((id) => camp(id).situacao !== 'encerrada').map((id) => [id, viaOrganizacao(c.email, id)]).filter(([, m]) => m)
      .map(([id, m]) => { const ca = camp(id), pf = perfilDe(m);
        return { acesso: id, tipo: 'campanha', campanha_id: id, organizacao_id: null, via_organizacao: m.organizacao_id, organizacao: org(m.organizacao_id).nome,
          nome: ca.nome_urna, cargo: ca.cargo, perfil: pf.nome, perfil_tipo: pf.tipo, destinos: destinosPelaOrganizacao(pf, id), dado_pessoal: pf.ver_dados_pessoais, editar: pf.editar,
          ...(pf.financeiro ? { financeiro: true, mais: true } : {}), // @parte
          so_propria_rede: false, preso_a_regiao: false }; });
    return [...diretos, ...vias];
  },
  metricas: () => B.metricas.map((m) => ({ ...m, filtro: { chave: m.chave } })),
  organizacao_resumo({ p_acesso }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'organizacao');
    const o = org(c.organizacao_id);
    return { organizacao: apresentacao(c.organizacao_id, null), organizacao_nome: o.nome, exibicao: o.exibicao, candidaturas: B.vinculos.filter((v) => v.organizacao_id === c.organizacao_id)
      .map((v) => ({ campanha_id: v.campanha_id, desde: v.desde, apresentacao: apresentacao(c.organizacao_id, v.campanha_id).candidatura,
        numeros: numeros(v.campanha_id, null, null, 'organizacao') })) };
  },
  inicio({ p_acesso }, token) {
    const c = contexto(token, p_acesso);
    if (c.organizacao_id) return { contexto: 'organizacao', ...comSessao.organizacao_resumo({ p_acesso }, token) };
    const ctx = c.tipo === 'lideranca' ? 'lideranca' : 'acesso_total';
    let nums = numeros(c.campanha_id, c.area, c.eu, ctx);
    if (!podeArea(c, 'pedidos')) nums = nums.filter((n) => n.chave !== 'pedidos_abertos');
    const v = (k) => nums.find((n) => n.chave === k)?.valor || 0;
    const chamar = nums.find((n) => n.chave === 'sem_contato')?.autorizaram || 0, saudar = nums.find((n) => n.chave === 'novos_7d')?.autorizaram || 0;
    const pl = (n, um, varios) => (n === 1 ? um : varios);
    const acoes = [];
    if (v('pedidos_abertos') > 0) {
      const p = pedidosDaArea(c.campanha_id, c.area)[0];
      const prazo = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(p.prazo_em)).replace(', ', ' às ');
      acoes.push({ texto: `Atenda o pedido de exclusão de um titular. Prazo até ${prazo}.`, chave: 'pedidos_abertos', valor: v('pedidos_abertos'), pedido: p.id, prazo_em: p.prazo_em });
    }
    const acesso = podeArea(c, 'equipe') ? B.pedidos_acesso.filter((x) => x.campanha_id === c.campanha_id && x.situacao === 'aberto' && !B.porId.get(x.pessoa_id).removido_em && naArea(c.area, B.porId.get(x.pessoa_id))).length : 0;
    if (acesso) acoes.push({ texto: `${acesso} ${pl(acesso, 'pedido', 'pedidos')} de acesso à equipe ${pl(acesso, 'espera', 'esperam')} resposta.`, chave: 'pedidos_acesso', valor: acesso, destino: 'equipe' });
    if (chamar > 0) acoes.push({ texto: `Chame ${chamar} ${pl(chamar, 'pessoa', 'pessoas')} sem contato que ${pl(chamar, 'autorizou', 'autorizaram')} mensagens.`, chave: 'sem_contato', valor: chamar, filtro: { chave: 'sem_contato', consentimento: 'mensagens' } });
    if (v('pendentes') > 0) acoes.push({ texto: `Confirme o celular de ${v('pendentes')} ${pl(v('pendentes'), 'pessoa', 'pessoas')}.`, chave: 'pendentes', valor: v('pendentes') });
    if (saudar > 0) acoes.push({ texto: `Dê boas-vindas a ${saudar} ${pl(saudar, 'pessoa que entrou', 'pessoas que entraram')} em 7 dias e ${pl(saudar, 'autorizou', 'autorizaram')} mensagens.`, chave: 'novos_7d', valor: saudar, filtro: { chave: 'novos_7d', consentimento: 'mensagens' } });
    const todas = filtradas(c.campanha_id, c.area, c.eu, {});
    const hoje = new Date(new Date(AGORA).toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const crescimento = Array.from({ length: 30 }, (_, i) => {
      const dia = diaBr(hoje.getTime() - (29 - i) * DIA + 3 * 3600000);
      return { dia, entradas: todas.filter((p) => diaBr(t(p.entrada_em)) === dia).length };
    });
    const fontes = ctx === 'acesso_total' ? Object.entries(filtradas(c.campanha_id, c.area, c.eu, { chave: 'novos_14d' })
      .filter((p) => p.fonte_inicial !== p.id).reduce((a, p) => ({ ...a, [p.fonte_inicial]: (a[p.fonte_inicial] || 0) + 1 }), {}))
      .filter(([id]) => naArea(c.area, B.porId.get(id))).sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([id, n]) => ({ pessoa_id: id, nome: c.ver ? nomeMostrar(B.porId.get(id)) : undefined, novos_14d: n, filtro: { fonte: id, chave: 'novos_14d' } })) : undefined;
    const ca = camp(c.campanha_id);
    return { contexto: 'campanha', perfil: c.tipo, candidatura: apresentacao(null, c.campanha_id).candidatura, meu_link: linkPessoal(c.eu),
      acoes: acoes.slice(0, 3), numeros: nums, meta: ctx === 'acesso_total' && !c.area ? { pessoas: ca.meta_pessoas, ate: ca.meta_ate || null, dias_restantes: diasAte(ca.meta_ate), entradas_7d: v('novos_7d'), valor: v('rede_total') } : undefined,
      crescimento, ultimas: [...todas].sort((a, b) => t(b.entrada_em) - t(a.entrada_em)).slice(0, 5).map((p) => pessoaJson(p, c.ver, c.area)), fontes };
  },
  pessoas_listar({ p_acesso, p_filtro = {}, p_pagina = 1 }, token) {
    const c = contexto(token, p_acesso);
    const f = filtroDo(c, p_filtro);
    let campanha = c.campanha_id;
    if (c.organizacao_id) { campanha = f.campanha; if (!B.vinculos.some((v) => v.organizacao_id === c.organizacao_id && v.campanha_id === campanha)) erro('fora_do_escopo'); }
    delete f.campanha;
    const todas = filtradas(campanha, c.area, c.eu, f).sort((a, b) => t(b.entrada_em) - t(a.entrada_em) || (a.id < b.id ? -1 : 1));
    const pg = Math.max(1, p_pagina || 1);
    return { total: todas.length, pagina: pg, por_pagina: 50, filtro: f, linhas: todas.slice((pg - 1) * 50, pg * 50).map((p) => pessoaJson(p, c.ver || !!c.organizacao_id, c.area)) };
  },
  // as lideranças, das mais ativas para as menos; no empate, quem entrou por último
  liderancas_listar({ p_acesso, p_filtro = {}, p_pagina = 1 }, token) {
    const c = contexto(token, p_acesso);
    const f = filtroDo(c, p_filtro);
    f.chaves = [...new Set([...(f.chaves || []), 'liderancas'])];
    const todas = filtradas(c.campanha_id, c.area, c.eu, f).map((p) => ({ ...pessoaJson(p, c.ver, c.area), ...daRede(p, c.area) }))
      .sort((a, b) => b.novos_14d - a.novos_14d || t(b.entrada_em) - t(a.entrada_em));
    const pg = Math.max(1, p_pagina || 1);
    return { total: todas.length, pagina: pg, por_pagina: 50, filtro: f, linhas: todas.slice((pg - 1) * 50, pg * 50) };
  },
  pessoa_abrir({ p_acesso, p_pessoa }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha');
    const p = escopo(c, p_pessoa);
    return JSON.parse(JSON.stringify({ ...pessoaJson(p, c.ver, c.area), nome_completo: c.ver ? p.nome : undefined, nome_exibicao: c.ver ? p.nome_exibicao || null : undefined,
      segmento: segmentoDe(p), endereco: c.ver && p.cep ? { cep: p.cep } : undefined,
      canal: p.canal === 'qr' ? 'QR do convite' : 'Link de convite', entrou_pelo_link: linkDeEntrada(c, p.link_slug), meu_link: c.ver ? linkPessoal(p.id) : undefined, fonte_inicial: naArea(c.area, B.porId.get(p.fonte_inicial)) ? p.fonte_inicial : undefined,
      trilha: trilhaDe(c, p).map((a) => ({ id: a.id, nome: c.ver ? nomeMostrar(a) : undefined, nivel: a.nivel, papel: a.papel })),
      redes: c.ver && p.redes.length ? p.redes.map((r) => { const x = normRede(r.rede, r.identificador, LISTAS); return { rede: r.rede, identificador: r.identificador, exibir: x.rotulo, link: x.link }; }) : undefined,
      consentimentos: p.consentimentos, contatos: p.contatos.length ? [...p.contatos].sort((a, b) => t(b.quando) - t(a.quando)) : undefined,
      rede: daRede(p, c.area).rede }));
  },
  pessoa_acao({ p_acesso, p_ids = [], p_acao, p_valor = {} }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha');
    if (!p_ids.length) erro('nada_escolhido');
    const ps = p_ids.map((id) => escopo(c, id));
    let n = 0, linhas, mensagens_retiradas;
    if (p_acao === 'registrar_contato') {
      if (c.tipo !== 'lideranca') exigir(c, 'editar');
      if (!['mensagem', 'ligacao', 'visita', 'evento'].includes(p_valor.tipo) || !['respondeu', 'sem_resposta', 'confirmou_apoio', 'numero_errado', 'pediu_para_sair'].includes(p_valor.resultado)) erro('contato_invalido');
      const sem = p_valor.tipo === 'mensagem' ? ps.filter((p) => !podeMensagem(p)).length : 0;
      if (sem) erro('mensagem_sem_autorizacao', `${sem} ${sem === 1 ? 'pessoa não autorizou' : 'pessoas não autorizaram'} mensagens. Tire da escolha ou registre outro tipo de contato.`);
      ps.forEach((p) => p.contatos.push({ tipo: p_valor.tipo, resultado: p_valor.resultado, quando: new Date(AGORA).toISOString() })); n = ps.length;
      if (p_valor.resultado === 'pediu_para_sair') {
        const dadas = ps.flatMap((p) => p.consentimentos).filter((k) => k.tipo === 'mensagens' && !k.revogado_em);
        dadas.forEach((k) => { k.revogado_em = new Date(AGORA).toISOString(); });
        mensagens_retiradas = dadas.length;
      }
    } else if (p_acao === 'marcar_confirmado' || p_acao === 'marcar_pendente') {
      exigir(c, 'editar');
      const alvo = p_acao === 'marcar_confirmado' ? 'confirmado' : 'pendente';
      ps.filter((p) => p.situacao !== alvo).forEach((p) => { p.situacao = alvo; n++; });
    } else if (p_acao === 'mudar_papel') {
      exigir(c, 'acesso_total'); exigir(c, 'editar');
      if (!['lideranca', 'apoiador', 'coordenacao'].includes(p_valor.papel)) erro('papel_invalido');
      ps.filter((p) => p.papel !== 'candidato' && p.papel !== p_valor.papel).forEach((p) => { p.papel = p_valor.papel; n++; });
    } else if (p_acao === 'baixar_planilha') { linhas = ps.map((p) => ({ ...pessoaJson(p, c.ver, c.area), segmento: segmentoDe(p) })); n = ps.length; } else erro('acao_invalida');
    return JSON.parse(JSON.stringify({ acao: p_acao, afetadas: n, mensagens_retiradas, linhas }));
  },
  pessoa_trocar_indicador({ p_acesso, p_pessoa, p_novo }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
    const p = escopo(c, p_pessoa), novo = escopo(c, p_novo);
    if (p.id === novo.id) erro('nao_pode_a_si');
    if (novo.acima.includes(p.id)) erro('indicador_ciclo');
    p.indicado_por = novo.id; recalcularRede();
    return { pessoa: p.id, indicado_por: novo.id, afetadas: 1 + B.pessoas.filter((d) => d.acima.includes(p.id)).length };
  },
  // 1 nível da árvore, com o filtro. total: quem está no filtro neste ramo; fora: dos que estão, quantos não aparecem abaixo
  rede_abrir({ p_acesso, p_pessoa = null, p_filtro = null, p_raizes = false }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha');
    const f = filtroDo(c, p_filtro || {});
    const novo = p_filtro !== null || p_raizes;
    const alvo = p_pessoa || (c.raiz || !p_raizes ? c.eu : null);
    const p = alvo && (alvo === c.eu ? B.porId.get(alvo) : escopo(c, alvo));
    const conta = filtradas(c.campanha_id, c.area, c.eu, f).filter((d) => !p || d.acima.includes(p.id));
    const abaixo = (x) => conta.filter((d) => d.acima.includes(x.id));
    const sem = Object.keys(f).length === 0;
    const visiveis = ativas(c.campanha_id).filter((x) => (p ? x.indicado_por === p.id : x.nivel === 0) && (!c.area?.muns || c.area.muns.has(x.municipio_cod))).sort((a, b) => t(a.entrada_em) - t(b.entrada_em))
      .map((x) => ({ x, ela: conta.includes(x), rede: abaixo(x) })).filter((v) => sem || v.ela || v.rede.length);
    const visto = visiveis.reduce((s, v) => s + v.rede.length + (v.ela ? 1 : 0), 0);
    const r = { pessoa: null, diretas: visiveis.map(({ x, ela, rede }) => ({ ...pessoaJson(x, c.ver, c.area), rede: rede.length, novos_14d: rede.filter((d) => diaBr(t(d.entrada_em)) >= desdeDias(14)).length, ...(novo ? { combina: ela } : {}) })),
      ...(novo ? { filtro: f, total: conta.length, fora: conta.length - visto } : {}) };
    if (!p) return r;
    const { rede, novos_14d } = daRede(p, c.area);
    const dela = filtradas(c.campanha_id, c.area, c.eu, { sub_rede_de: p.id });
    return { ...r, pessoa: pessoaJson(p, c.ver, c.area), meu_link: c.ver || p.id === c.eu ? linkPessoal(p.id) : null,
      numeros: { rede, novos_14d, diretas: diretasDe(p.id, c.area), novos_7d: dela.filter((d) => diaBr(t(d.entrada_em)) >= desdeDias(7)).length, cidades: new Set(dela.map((d) => d.municipio_cod)).size },
      trilha: trilhaDe(c, p).map((a) => JSON.parse(JSON.stringify({ id: a.id, nome: c.ver ? nomeMostrar(a) : undefined, nivel: a.nivel }))) };
  },
  // quem a árvore não mostra pelo caminho: a mais alta de cada caminho sem quem a trouxe à vista. total = fora de rede_abrir
  rede_de_fora({ p_acesso, p_pessoa = null, p_filtro = null, p_pagina = 1 }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha');
    const f = filtroDo(c, p_filtro || {}), alvo = p_pessoa || (c.raiz ? c.eu : null);
    const p = alvo && (alvo === c.eu ? B.porId.get(alvo) : escopo(c, alvo));
    const conta = filtradas(c.campanha_id, c.area, c.eu, f), area = new Set(ativas(c.campanha_id).filter((x) => (!c.raiz || x.acima.includes(c.raiz)) && (!c.area?.muns || c.area.muns.has(x.municipio_cod))).map((x) => x.id));
    const ramos = ativas(c.campanha_id).filter((x) => { const i = p ? x.acima.indexOf(p.id) : -1;
      return area.has(x.id) && (!p || i >= 0) && x.acima.length > i + 1 && !x.acima.slice(i + 1).some((id) => area.has(id)); })
      .map((x) => ({ x, ela: conta.includes(x), rede: conta.filter((d) => d.acima.includes(x.id)) })).filter((v) => v.ela || v.rede.length)
      .sort((a, b) => t(a.x.entrada_em) - t(b.x.entrada_em) || (a.x.id < b.x.id ? -1 : 1));
    const soma = (l) => l.reduce((s, v) => s + v.rede.length + (v.ela ? 1 : 0), 0), pg = Math.max(1, p_pagina || 1);
    const saiu = ({ x }) => { const pai = B.porId.get(x.indicado_por); return !!pai?.removido_em && naArea(c.area, pai); };
    return { filtro: f, total: soma(ramos), sairam: soma(ramos.filter(saiu)), maior: Math.max(0, ...ramos.map((v) => v.rede.length)), ramos: ramos.length, pagina: pg, por_pagina: 50,
      linhas: ramos.slice((pg - 1) * 50, pg * 50).map(({ x, ela, rede }) => ({ ...pessoaJson(x, c.ver, c.area), rede: rede.length, novos_14d: rede.filter((d) => diaBr(t(d.entrada_em)) >= desdeDias(14)).length, combina: ela })) };
  },
  mapa_dados({ p_acesso, p_indicador = 'rede_total', p_campanha, p_filtro = null }, token) {
    const c = contexto(token, p_acesso);
    validarFiltro({ chave: p_indicador });
    const f = filtroDo(c, p_filtro || {});
    let campanha = c.campanha_id;
    if (c.organizacao_id) { if (!B.vinculos.some((v) => v.organizacao_id === c.organizacao_id && v.campanha_id === p_campanha)) erro('fora_do_escopo'); campanha = p_campanha; }
    const com = { ...f, chaves: [...(f.chaves || []), p_indicador] };
    const por = new Map();
    for (const p of filtradas(campanha, c.area, c.eu, com)) por.set(p.municipio_cod, p_indicador === 'cidades' ? 1 : (por.get(p.municipio_cod) || 0) + 1);
    return { indicador: p_indicador, total: [...por.values()].reduce((s, v) => s + v, 0), ...(p_filtro ? { filtro: f } : {}),
      municipios: [...por].map(([cod, v]) => ({ cod, nome: munNome(cod), uf: MUN.get(cod).uf, valor: v })).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR')) };
  },
  // o ano e a fonte vêm com os números, do mesmo arquivo
  async populacao_listar({ p_acesso, p_uf }, token) {
    contexto(token, p_acesso);
    const uf = String(p_uf || '').trim().toUpperCase();
    if (!LISTAS.ufs.some((u) => u.sigla === uf)) erro('uf_invalida');
    POPULACAO ||= await ler('populacao.json');
    const { ano, fonte, endereco, publicada_em, municipios } = POPULACAO;
    return { ano, fonte, endereco, publicada_em, uf, municipios: Object.fromEntries(Object.entries(municipios).filter(([cod]) => MUN.get(cod).uf === uf)) };
  },
  regiao_listar({ p_acesso }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha');
    return B.regioes.filter((r) => r.campanha_id === c.campanha_id).sort((a, b) => a.nivel - b.nivel || a.nome.localeCompare(b.nome, 'pt-BR'))
      .map((r) => ({ id: r.id, nome: r.nome, nivel: r.nivel, pai: r.pai, cor: null, municipios: r.municipios.map((cod) => ({ cod, excecao: false })), pessoas: valor(c.campanha_id, c.area, c.eu, 'rede_total', { regiao: r.id }) }));
  },
  regiao_criar({ p_acesso, p_nome, p_nivel = 0, p_pai = null }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
    const nome = String(p_nome || '').trim();
    if (NOME_REGIAO.norm(nome).erro) erro('regiao_nome_invalido');
    const id = `r-${B.regioes.length + 1}-${Date.now() % 100000}`;
    B.regioes.push({ id, campanha_id: c.campanha_id, nome, nivel: p_nivel, pai: p_pai, municipios: [] });
    return id;
  },
  regiao_mudar({ p_acesso, p_regiao, p_dados = {} }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
    const r = regiao(c, p_regiao);
    if (p_dados.nome != null && NOME_REGIAO.norm(p_dados.nome).erro) erro('regiao_nome_invalido');
    if (p_dados.nome) r.nome = String(p_dados.nome).trim();
    return null;
  },
  regiao_municipio_incluir({ p_acesso, p_regiao, p_municipios = [] }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
    const r = regiao(c, p_regiao);
    if (p_municipios.some((cod) => !MUN.has(cod) || !camp(c.campanha_id).ufs.includes(MUN.get(cod).uf))) erro('municipio_fora_da_campanha');
    let n = 0;
    for (const cod of p_municipios) { if (!r.municipios.includes(cod)) r.municipios.push(cod); n++; }
    return n;
  },
  regiao_municipio_tirar({ p_acesso, p_regiao, p_municipios = [] }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
    const r = regiao(c, p_regiao);
    const antes = r.municipios.length;
    r.municipios = r.municipios.filter((cod) => !p_municipios.includes(cod));
    return antes - r.municipios.length;
  },
  link_listar({ p_acesso }, token) {
    const c = contexto(token, p_acesso);
    exigirDestino(c, ['convites', 'planilhas']);
    const desde = new Date(AGORA - 29 * DIA).toISOString().slice(0, 10);
    const soma = (slug, k) => B.link_dia.filter((d) => d.slug === slug).reduce((s, d) => s + d[k], 0);
    if (c.organizacao_id) return B.links.filter((l) => l.organizacao_id === c.organizacao_id && l.tipo === 'candidatura').map((l) => ({ slug: l.slug, tipo: l.tipo, rotulo: l.rotulo, ativo: l.ativo, visitas: soma(l.slug, 'visitas') }));
    const ordem = { pessoal: 0, nomeado: 1, equipe: 2, candidatura: 3 };
    return B.links.filter((l) => conviteVe(c, l))
      .sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || t(a.criado_em) - t(b.criado_em))
      .map((l) => JSON.parse(JSON.stringify({ slug: l.slug, tipo: l.tipo, rotulo: l.rotulo, ativo: l.ativo, validade: l.validade, dono: l.dono_pessoa,
        dono_nome: c.ver ? nomeMostrar(B.porId.get(l.dono_pessoa)) : undefined, perfil: perfilOculto(c, B.perfis.find((x) => x.id === l.perfil)) ? 'Outro perfil' : B.perfis.find((x) => x.id === l.perfil)?.nome ?? l.perfil, vencido: !!l.validade && t(l.validade) < AGORA, pode_mudar: conviteEdita(c, l),
        visitas: soma(l.slug, 'visitas'), cadastros: valor(c.campanha_id, c.area, c.eu, 'rede_total', { link: l.slug }), ...porCanal(c, { link: l.slug }), filtro: { link: l.slug },
        dias: B.link_dia.filter((d) => d.slug === l.slug && d.dia >= desde).map(({ dia, visitas }) => ({ dia, visitas,
          cadastros: valor(c.campanha_id, c.area, c.eu, 'rede_total', { link: l.slug, entrada_de: dia, entrada_ate: dia }), filtro: { link: l.slug, entrada_de: dia, entrada_ate: dia } })) })));
  },
  slug_livre({ p_slug }, token) {
    contaDe(token);
    const r = normSlug(p_slug);
    if (r.erro) {
      const reservado = /reservado/.test(r.erro);
      return { livre: false, motivo: reservado ? 'slug_reservado' : 'slug_invalido', mensagem: r.erro, sugestao: reservado ? undefined : livreDe(slugDoNome(String(p_slug || ''))) };
    }
    if (linkDe(r.valor)) return { livre: false, slug: r.valor, motivo: 'slug_em_uso', mensagem: 'Este final do link já está em uso. Escolha outro.', sugestao: livreDe(r.valor) };
    return { livre: true, slug: r.valor };
  },
  link_criar({ p_acesso, p_slug, p_tipo, p_rotulo, p_dono, p_perfil, p_validade }, token) {
    const c = contexto(token, p_acesso);
    if (c.organizacao_id) erro('sem_permissao', 'A organização usa o próprio convite de candidatura.');
    if (!['nomeado', 'equipe'].includes(p_tipo)) erro('tipo_de_link_invalido');
    let dono = p_dono || null;
    if (!(podeArea(c, 'convites') && c.editar && !c.preso)) { if (!c.eu || p_tipo !== 'nomeado' || (dono && dono !== c.eu)) erro('sem_permissao', 'Seu perfil cria só link nomeado em seu nome.'); dono = c.eu; } else { if (dono) escopo(c, dono); if (p_tipo === 'equipe') { exigirArea(c, 'equipe', true); S.exigirPerfilQueCabe(c, p_perfil); } }
    const s = normSlug(p_slug); if (s.erro) erro(/reservado/.test(s.erro) ? 'slug_reservado' : 'slug_invalido');
    if (linkDe(s.valor)) erro('slug_em_uso');
    const l = { slug: s.valor, campanha_id: c.campanha_id, organizacao_id: null, dono_pessoa: dono, tipo: p_tipo, rotulo: (p_rotulo || '').trim() || null,
      perfil: p_perfil || null, validade: p_validade || null, ativo: true, criado_em: new Date(AGORA).toISOString() };
    B.links.push(l);
    return { slug: l.slug, tipo: l.tipo, rotulo: l.rotulo };
  },
  link_desativar({ p_acesso, p_slug }, token) {
    const c = contexto(token, p_acesso);
    const l = linkDe(String(p_slug || '').trim().toLowerCase());
    if (!conviteEdita(c, l)) erro('fora_do_escopo', 'Este link não está na sua área.');
    l.ativo = false;
    return null;
  },
  link_reativar({ p_acesso, p_slug }, token) {
    const c = contexto(token, p_acesso);
    const l = linkDe(String(p_slug || '').trim().toLowerCase());
    if (!conviteEdita(c, l)) erro('fora_do_escopo', 'Este link não está na sua área.');
    if (l.validade && t(l.validade) < AGORA) erro('link_vencido', 'Este link venceu e não volta a valer. Crie um link novo.');
    l.ativo = true;
    return null;
  },
  link_mudar({ p_acesso, p_slug, p_dados: d = {} }, token) {
    const c = contexto(token, p_acesso);
    const l = linkDe(String(p_slug || '').trim().toLowerCase());
    if (!conviteEdita(c, l)) erro('fora_do_escopo', 'Este link não está na sua área.');
    if (!['nomeado', 'equipe'].includes(l.tipo)) erro('tipo_de_link_invalido', 'Só o link nomeado e o de equipe mudam.');
    if (!Object.keys(d).length) erro('dados_invalidos', 'Informe o que muda no convite: nome, dono ou prazo.');
    if (Object.keys(d).some((k) => !['rotulo', 'dono', 'validade'].includes(k))) erro('campo_nao_editavel');
    const n = {};
    if ('rotulo' in d) { n.rotulo = String(d.rotulo || '').trim().replace(/\s+/g, ' '); if (n.rotulo.length < 2 || n.rotulo.length > 60 || /[<>]/.test(n.rotulo)) erro('rotulo_invalido', 'O nome do convite tem de 2 a 60 caracteres, sem os sinais < e >.'); }
    if ('dono' in d && (d.dono || null) !== (l.dono_pessoa || null)) {
      if (!(podeArea(c, 'convites') && c.editar)) erro('sem_permissao', 'Seu perfil não troca o dono do convite.');
      if (d.dono) escopo(c, d.dono);
      n.dono_pessoa = d.dono || null;
    }
    if ('validade' in d) { n.validade = d.validade ? `${String(d.validade).slice(0, 10)}T23:59:59-03:00` : null; if (n.validade && t(n.validade) < AGORA) erro('validade_invalida', 'O prazo do convite fica no futuro. Para parar agora, desative o convite.'); }
    Object.assign(l, n);
    return { slug: l.slug, tipo: l.tipo, rotulo: l.rotulo, dono: l.dono_pessoa, validade: l.validade, ativo: l.ativo };
  },
  link_dias({ p_acesso, p_slug, p_de = null, p_ate = null }, token) {
    const c = contexto(token, p_acesso); exigirDestino(c, ['convites']);
    const l = linkDe(String(p_slug || '').trim().toLowerCase());
    if (!l || !conviteVe(c, l)) erro('fora_do_escopo', 'Este link não está na sua área.');
    const ate = p_ate || diaBr(AGORA), de = p_de || diaBr(t(`${ate}T12:00:00-03:00`) - 29 * DIA);
    const n = Math.round((t(`${ate}T12:00:00Z`) - t(`${de}T12:00:00Z`)) / DIA);
    if (n < 0 || n > 365) erro('periodo_invalido', 'Escolha um período de 1 a 366 dias, com o início antes do fim.');
    const dias = Array.from({ length: n + 1 }, (_, i) => {
      const dia = new Date(t(`${de}T12:00:00Z`) + i * DIA).toISOString().slice(0, 10), filtro = { link: l.slug, entrada_de: dia, entrada_ate: dia };
      return { dia, visitas: B.link_dia.find((d) => d.slug === l.slug && d.dia === dia)?.visitas || 0, cadastros: valor(c.campanha_id, c.area, c.eu, 'rede_total', filtro), filtro };
    });
    const soma = (k) => dias.reduce((s, d) => s + d[k], 0);
    return { slug: l.slug, de, ate, visitas: soma('visitas'), cadastros: soma('cadastros'), ...porCanal(c, { link: l.slug, entrada_de: de, entrada_ate: ate }), filtro: { link: l.slug, entrada_de: de, entrada_ate: ate }, dias };
  },

  titular_listar({ p_acesso }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigirArea(c, 'pedidos');
    const linhas = pedidosDaArea(c.campanha_id, c.area)
      .map((x) => JSON.parse(JSON.stringify({ pedido: x.id, tipo: x.tipo, pessoa_id: x.pessoa_id, nome: c.ver ? nomeMostrar(B.porId.get(x.pessoa_id)) : undefined,
        nome_completo: c.ver ? B.porId.get(x.pessoa_id).nome : undefined,
        pedido_em: x.pedido_em, prazo_em: x.prazo_em, vencido: t(x.prazo_em) < AGORA })));
    return { total: linhas.length, linhas };
  },
  titular_atender({ p_acesso, p_pedido }, token) {
    const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigirArea(c, 'pedidos', true);
    const x = B.pedidos.find((y) => y.id === p_pedido && y.campanha_id === c.campanha_id);
    if (!x) erro('pedido_nao_existe');
    if (x.atendido_em) erro('pedido_ja_atendido');
    if (x.tipo === 'excluir') {
      const p = B.porId.get(x.pessoa_id);
      Object.assign(p, { nome: 'Pessoa removida', nome_exibicao: null, celular: null, email: null, cep: null, segmento: null, redes: [], removido_em: p.removido_em || new Date(AGORA).toISOString() });
      B.links.filter((l) => l.dono_pessoa === p.id).forEach((l) => { l.ativo = false; });
    }
    x.atendido_em = new Date(AGORA).toISOString();
    return { pedido: x.id, tipo: x.tipo, atendido_em: x.atendido_em };
  },
};
// a rede abaixo da pessoa, sem ela; para o preso à região, só quem está na região
function daRede(p, area) {
  const dela = B.pessoas.filter((d) => d.acima.includes(p.id) && !d.removido_em && (!area?.muns || area.muns.has(d.municipio_cod)));
  return { rede: dela.length, novos_14d: dela.filter((d) => diaBr(t(d.entrada_em)) >= desdeDias(14)).length };
}
function escopo(c, id) {
  const p = B.porId.get(id);
  if (!p || p.removido_em || p.campanha_id !== c.campanha_id || !naArea(c.area, p)) erro('fora_do_escopo', 'Esta pessoa não está na sua área.');
  return p;
}
function regiao(c, id) {
  const r = B.regioes.find((x) => x.id === id && x.campanha_id === c.campanha_id);
  if (!r) erro('fora_do_escopo', 'Esta região não é da campanha.');
  return r;
}
function livreDe(base) {
  let s = base, n = 2;
  while (linkDe(s)) s = `${base}-${n++}`;
  return s;
}

// as funções das telas de Mais, Organização e Plataforma (gestao.js) usam a mesma base e as mesmas regras
const S = {
  get B() { return B; }, get MUN() { return MUN; }, get AGORA() { return AGORA; },
  erro, contexto, exigir, exigirArea, exigirDestino, podeArea, conviteVe, naArea, linkDeEntrada, daRede, diaBr, diasAte, contaDe, esquecerSenha, escopo, camp, org, linkDe, linkAtual, antigoDe, trocarFinal, munNome, frenteDa, valor, apresentacao, nomeMostrar, guardar, guardarTroca,
  municipiosDaRegiao, destinosPelaOrganizacao, perfilOculto, segmentoDe,
  organizacaoResumo: (p_acesso, token) => comSessao.organizacao_resumo({ p_acesso }, token),
  pessoasDe: (campanha, area, eu, f, ver) => filtradas(campanha, area, eu, validarFiltro(f)).sort((a, b) => t(b.entrada_em) - t(a.entrada_em) || (a.id < b.id ? -1 : 1)).map((p) => pessoaJson(p, ver, area)),
  filtroDo,
  numerosDe: (c) => numeros(c.campanha_id, c.area, c.eu, c.tipo === 'lideranca' ? 'lideranca' : 'acesso_total').filter((n) => podeArea(c, 'pedidos') || n.chave !== 'pedidos_abertos'),
  numerosOrg: (campanha) => numeros(campanha, null, null, 'organizacao'),
  chamar: (nome, args, token) => comSessao[nome](args, token),
};
Object.assign(comSessao, funcoesGestao(S));

// Mesmo caminho de resposta do banco: público devolve { ok: false } (vira erro em lerResposta); com sessão levanta o erro.
// Gancho de teste: sessionStorage 'multiplica.exemplo.falhar' = { "funcao": "codigo" } faz a função falhar com o código,
// ou ficar sem resposta com "segurar". "gravou:codigo" grava e só depois falha: a resposta que se perdeu no caminho. Serve para os estados de erro, carregando e sessão terminada.
function falhaDeTeste(nome) {
  try { return JSON.parse(sessionStorage.getItem('multiplica.exemplo.falhar') || '{}')[nome] || null; } catch { return null; }
}

// a mesma chave da mesma sessão não grava 2 vezes. chave indefinida: chamada direta de teste, sem conferir
const feitas = new Map();
export async function chamar(nome, args, token, chave) {
  if (chave !== undefined && !!chave !== grava(nome, args)) throw new Error(`${nome}: ${chave ? 'leitura com' : 'gravação sem'} a chave única`);
  const f = falhaDeTeste(nome);
  if (f === 'segurar') return new Promise(() => {});
  const perdida = f?.startsWith('gravou:') ? f.slice(7) : '';
  if (f && !perdida) throw new ErroDados(f);
  await carregar();
  const publica = publicas[nome], dona = chave && `${publica ? 'publico' : token}|${chave}`;
  if (dona && feitas.has(dona)) throw new ErroDados('gravacao_repetida', '', publica ? feitas.get(dona) : {});
  if (!publica && !comSessao[nome]) throw new ErroDados('funcao_ausente');
  if (!publica) contaDe(token);
  const r = publica ? lerResposta(200, structuredClone(publica(args))) : await comSessao[nome](args, token);
  if (dona) feitas.set(dona, JSON.parse(JSON.stringify({ link: r?.slug, espera_aprovacao: r?.espera_aprovacao })));
  if (perdida) throw new ErroDados(perdida);
  return r === undefined ? null : structuredClone(r);
}

// as partes que só alguns acessos têm (js/a-mais.js). No banco, quem as entrega é o Worker
export const partes = () => import('../total/partes.js'); // @parte
// @publico export const partes = async () => { throw new ErroDados('funcao_ausente'); };
