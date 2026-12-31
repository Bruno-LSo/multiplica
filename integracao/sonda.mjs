/* integracao/sonda.mjs
   Tabela de permissão: cada função que o público pode chamar x cada perfil, por HTTP, na candidatura do perfil e numa alheia.
   Usa as pessoas e os ids que o roteiro criou. Toda chamada leva Prefer: tx=rollback: nada fica gravado.
   Depois varre a resposta inteira de cada leitura, por perfil: nenhum id, link, celular, e-mail ou nome de pessoa fora da
   área dele (a rede da Liderança, a região de quem é preso a ela, a candidatura dos outros).
   Por fim, a varredura de Gastos: cada função com cada perfil sem a permissão. Nenhuma resposta traz dado, contagem, nome de
   perfil nem palavra do assunto. Vale da migração 69 em diante; antes, conta como defeito conhecido.
   Da migração 90 em diante, prova também o código que só alguns acessos recebem, com o Worker e o banco de verdade, e lê todos os
   endereços do pacote servido: nenhum cita o assunto.
   Uso: node integracao/sonda.mjs --banco 50 --saida <pasta>. Grava sonda.json, permissoes.md, area.md e gastos.md.
   Falha se uma função não tiver prova aqui, se um perfil ler ou mudar candidatura alheia, se uma resposta trouxer pessoa de
   fora da área (antes da migração 64, e da 65 no Histórico, isso conta como defeito conhecido, à vista) ou se houver resposta 5xx. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BANCO, PASTA, WEB, psql } from './pilha.mjs';
import { CITA_PARTE, listar } from '../publicacao/montar.mjs';
import { PARTE } from '../publicacao/rotas.mjs';
import { SUPABASE_CHAVE_PUBLICA } from '../web/js/config.js';
import { grava } from '../web/js/gravacao.js';

const args = process.argv.slice(2);
const valor = (nome) => args[args.indexOf(nome) + 1];
const banco = Number(valor('--banco')), saida = valor('--saida');
const e = JSON.parse(readFileSync(join(saida, 'estado.json'), 'utf8'));
const sql = (q) => psql(`multiplica_${banco}`, ['-A', '-t', '-c', `set search_path = multiplica, extensions, public; ${q}`]).trim();
const um = (q) => sql(q).split('\n')[0] || null;

let origem = 0;
async function chamar(funcao, corpo, token = null, desfazer = true) {
  origem = (origem + 1) % 250; // o banco limita por origem: cada chamada vem de uma
  const r = await fetch(`${BANCO}/rest/v1/rpc/${funcao}`, { method: 'POST', body: JSON.stringify(corpo), headers: { apikey: SUPABASE_CHAVE_PUBLICA, 'Content-Type': 'application/json', 'Content-Profile': 'multiplica',
    'x-prova-rotulo': 'sonda', 'x-prova-origem': `198.51.110.${origem + 1}`, ...(token ? { 'x-multiplica-sessao': token } : {}), ...(desfazer ? { Prefer: 'tx=rollback' } : {}) } });
  const texto = await r.text();
  let c = null; try { c = texto ? JSON.parse(texto) : null; } catch { c = texto; }
  return { status: r.status, corpo: c };
}

const PERFIS = [['plataforma', 'Plataforma'], ['frente', 'Frente, Acesso total'], ['partido', 'Partido, Acesso total'], ['a', 'Candidatura, Acesso total'], ['lideranca', 'Liderança'], ['financeiro', 'Financeiro'], ['semnomes', 'Sem dados pessoais'], ['consulta', 'Só leitura']];
// o que existe numa candidatura, para montar os argumentos
function mundo(k) {
  const c = e.ids[k];
  const membro = um(`select m.id from membro m join perfil p on p.id = m.perfil_id where m.campanha_id = '${c}' and p.tipo = 'acesso_total' order by m.criado_em limit 1`);
  const org = um(`select organizacao_id from organizacao_campanha where campanha_id = '${c}'`);
  const uma = (t, extra = '') => um(`select id from ${t} where campanha_id = '${c}' ${extra} limit 1`) || '00000000-0000-4000-8000-000000000000';
  return { campanha: c, membro, org, orgMembro: um(`select id from membro where organizacao_id = '${org}' limit 1`), pessoa: uma('pessoa', "and removido_em is null and indicado_por is not null order by nivel desc"), outra: uma('pessoa', 'and indicado_por is null and removido_em is null'),
    regiao: uma('regiao'), gasto: uma('gasto', 'and aprovado_em is null'), perfil: uma('perfil', 'and not fixo'), fixo: uma('perfil', "and tipo = 'acesso_total'"), aliado: uma('aliado'), cenario: uma('cenario'), meta: uma('meta'), pedido: uma('pedido_titular', 'and atendido_em is null'), alvo: uma('membro', `and id <> '${membro}'`).replace(/^0{8}.*/, membro), acesso: uma('pedido_acesso', "and situacao = 'aberto'"), orgPerfil: um(`select id from perfil where organizacao_id = '${org}' and tipo = 'acesso_total'`),
    slug: e.slugs[`nomeado_${k}`], conta: um(`select usuario from membro where id = '${membro}'`) };
}
const cen = { tipo: 'quociente', nome: 'Sonda', parametros: { vagas: 10, nossa: 0, listas: [{ nome: 'Um', votos: 5000 }, { nome: 'Dois', votos: 3000 }] } };
// 1 de cada coisa em cada candidatura, criada pelo próprio Acesso total dela: sem isso, "id alheio" não provaria nada
const tokens = {};
async function entrar(k) {
  const r = await chamar('entrar', { p_email: e.contas[k].email, p_senha: e.contas[k].senha }, null, false);
  if (!r.corpo?.token) throw new Error(`${k} não entrou: ${JSON.stringify(r.corpo)}`);
  return r.corpo.token;
}
for (const k of ['plataforma', 'frente', 'partido', 'a', 'b', 'c', 'lideranca', 'financeiro', 'semnomes', 'consulta']) tokens[k] = await entrar(k);
for (const k of ['a', 'b', 'c']) {
  const { membro: ac } = mundo(k);
  const [slug, cel] = sql(`select l.slug || ' ' || substr(p.celular_e164, 4) from link l join pessoa p on p.id = l.dono_pessoa where p.campanha_id = '${e.ids[k]}' and l.tipo = 'pessoal' and l.ativo and p.celular_e164 like '+55%' order by p.nivel desc limit 1`).split(' ');
  for (const [f, corpo] of [['aliado_gravar', { p_acesso: ac, p_dados: { nome: 'Aliada da Sonda', forca: 'forte', relacao: 'outro_partido', base: 100 } }], ['meta_gravar', { p_acesso: ac, p_dados: { alvo_tipo: 'municipio', alvo_id: '3509502', pessoas: 20 } }],
    ['cenario_gravar', { p_acesso: ac, p_dados: cen }], ['gasto_incluir', { p_acesso: ac, p_dados: { tipo_gasto: 'outros', valor_combinado: 80 } }], ['perfil_criar', { p_acesso: ac, p_dados: { nome: 'Perfil da Sonda', destinos: ['convites'] } }],
    ['titular_pedir', { p_slug: slug, p_pais: 'BR', p_celular: cel, p_tipo: 'excluir' }],
    ['link_criar', { p_acesso: ac, p_slug: `sonda-equipe-${k}`, p_tipo: 'equipe', p_rotulo: 'Equipe da Sonda', p_perfil: um(`select id from perfil where campanha_id = '${e.ids[k]}' and tipo = 'acesso_total'`) }],
    ['convite_cadastrar', { p_slug: `sonda-equipe-${k}`, p_dados: { nome: 'Pedido da Sonda', celular: `1199000950${'abc'.indexOf(k)}`, email: `pedido.${k}@exemplo.com.br`, municipio: '3550308', canal: 'link', tem_16_anos: true, consentimentos: { cadastro: true } } }]]) {
    const x = await chamar(f, corpo, tokens[k], false);
    if (x.status >= 300 || x.corpo?.ok === false) throw new Error(`preparar ${k}, ${f}: ${JSON.stringify(x.corpo)}`);
  }
}
// 2º administrador da plataforma: tirar o único é recusado por desenho
await chamar('plataforma_admin_incluir', { p_nome: 'Administradora da Sonda', p_email: 'sonda.admin@exemplo.com.br' }, tokens.plataforma, false);
const admin = um("select id from conta where email = 'sonda.admin@exemplo.com.br'");
const A = mundo('a'), B = mundo('b'), C = mundo('c');

const daOrganizacao = (k) => k === 'frente' || k === 'partido';
const novoSlug = 'sonda-de-permissao', email = 'sonda@exemplo.com.br';
// função -> argumentos. ac: o acesso de quem chama; m: a candidatura alvo
const ARGS = {
  convite_abrir: (ac, m) => ({ p_slug: m.slug }), convite_cadastrar: (ac, m) => ({ p_slug: m.slug, p_dados: { nome: 'Sonda de Teste', celular: '11990009999', municipio: '3550308', canal: 'link', tem_16_anos: true, consentimentos: { cadastro: true } } }),
  listas_cadastro: () => ({}), municipios_buscar: () => ({ p_texto: 'campinas' }), titular_pedir: (ac, m) => ({ p_slug: m.slug, p_pais: 'BR', p_celular: '11990009999', p_tipo: 'excluir' }), entrar: () => ({ p_email: email, p_senha: 'senha-que-nao-existe-1' }),
  senha_codigo_pedir: () => ({ p_email: email }), senha_codigo_usar: () => ({ p_email: email, p_codigo: '000000', p_nova: 'senha-qualquer-22' }), plataforma_emails: () => ({ p_filtro: { email } }),
  sair: () => ({}), conta_minha: () => ({}), senha_trocar: (ac, m, k) => ({ p_atual: e.contas[k]?.senha || 'senha-errada-1', p_nova: 'senha-qualquer-22' }), meus_acessos: () => ({}), metricas: () => ({}), conta_nome_mudar: () => ({ p_nome_exibicao: 'Sonda' }),
  inicio: (ac) => ({ p_acesso: ac }), organizacao_resumo: (ac) => ({ p_acesso: ac }), pessoas_listar: (ac) => ({ p_acesso: ac, p_filtro: {}, p_pagina: 1 }), liderancas_listar: (ac) => ({ p_acesso: ac, p_filtro: {}, p_pagina: 1 }),
  pessoa_abrir: (ac, m) => ({ p_acesso: ac, p_pessoa: m.pessoa }), pessoa_acao: (ac, m) => ({ p_acesso: ac, p_ids: [m.pessoa], p_acao: 'registrar_contato', p_valor: { tipo: 'mensagem', resultado: 'respondeu' } }),
  pessoa_trocar_indicador: (ac, m) => ({ p_acesso: ac, p_pessoa: m.pessoa, p_novo: m.outra }), rede_abrir: (ac, m) => ({ p_acesso: ac, p_pessoa: m.pessoa }), rede_de_fora: (ac, m) => ({ p_acesso: ac, p_pessoa: m.pessoa }), mapa_dados: (ac) => ({ p_acesso: ac, p_indicador: 'rede_total' }), populacao_listar: (ac) => ({ p_acesso: ac, p_uf: 'SP' }),
  regiao_listar: (ac) => ({ p_acesso: ac }), regiao_criar: (ac) => ({ p_acesso: ac, p_nome: 'Sonda', p_nivel: 0 }), regiao_mudar: (ac, m) => ({ p_acesso: ac, p_regiao: m.regiao, p_dados: { nome: 'Sonda' } }),
  regiao_municipio_incluir: (ac, m) => ({ p_acesso: ac, p_regiao: m.regiao, p_municipios: ['3548500'] }), regiao_municipio_tirar: (ac, m) => ({ p_acesso: ac, p_regiao: m.regiao, p_municipios: ['3509502'] }),
  link_listar: (ac) => ({ p_acesso: ac }), link_criar: (ac) => ({ p_acesso: ac, p_slug: novoSlug, p_tipo: 'nomeado', p_rotulo: 'Sonda' }), link_desativar: (ac, m) => ({ p_acesso: ac, p_slug: m.slug }), link_reativar: (ac, m) => ({ p_acesso: ac, p_slug: m.slug }),
  link_mudar: (ac, m) => ({ p_acesso: ac, p_slug: m.slug, p_dados: { rotulo: 'Sonda' } }), link_dias: (ac, m) => ({ p_acesso: ac, p_slug: m.slug, p_de: '2026-12-01', p_ate: '2026-12-31' }), slug_livre: () => ({ p_slug: novoSlug }), link_final_mudar: (ac) => ({ p_acesso: ac, p_final: novoSlug }),
  perfil_listar: (ac) => ({ p_acesso: ac }), perfil_criar: (ac) => ({ p_acesso: ac, p_dados: { nome: 'Sonda', destinos: ['convites'] } }), perfil_mudar: (ac, m) => ({ p_acesso: ac, p_perfil: m.perfil, p_dados: { nome: 'Sonda' } }),
  titular_listar: (ac) => ({ p_acesso: ac }), titular_atender: (ac, m) => ({ p_acesso: ac, p_pedido: m.pedido }), equipe_listar: (ac) => ({ p_acesso: ac }),
  equipe_incluir: (ac, m, k) => ({ p_acesso: ac, p_nome: 'Sonda de Teste', p_email: email, p_perfil: daOrganizacao(k) ? m.orgPerfil : m.perfil }), equipe_senha_nova: (ac, m) => ({ p_acesso: ac, p_membro: m.alvo }), equipe_mudar: (ac, m) => ({ p_acesso: ac, p_membro: m.alvo, p_dados: { ativo: true } }),
  gasto_listar: (ac) => ({ p_acesso: ac }), gasto_incluir: (ac) => ({ p_acesso: ac, p_dados: { tipo_gasto: 'outros', valor_combinado: 10 } }), gasto_aprovar: (ac, m) => ({ p_acesso: ac, p_gasto: m.gasto }), gasto_mudar: (ac, m) => ({ p_acesso: ac, p_gasto: m.gasto, p_dados: { valor_combinado: 5000 } }),
  pagamento_incluir: (ac, m) => ({ p_acesso: ac, p_gasto: m.gasto, p_dados: { data: '2026-12-20', valor: 1, forma: 'pix' } }), planilha: (ac) => ({ p_acesso: ac, p_qual: 'pessoas', p_filtro: {} }), historico_listar: (ac) => ({ p_acesso: ac, p_filtro: {}, p_pagina: 1 }),
  meta_listar: (ac) => ({ p_acesso: ac }), meta_gravar: (ac) => ({ p_acesso: ac, p_dados: { alvo_tipo: 'municipio', alvo_id: '3509502', pessoas: 10 } }), meta_tirar: (ac, m) => ({ p_acesso: ac, p_meta: m.meta }),
  campanha_abrir: (ac) => ({ p_acesso: ac }), campanha_ajustar: (ac) => ({ p_acesso: ac, p_dados: { convite_texto: 'Sonda' } }), aliado_listar: (ac) => ({ p_acesso: ac }), aliado_gravar: (ac) => ({ p_acesso: ac, p_dados: { nome: 'Sonda Aliada', forca: 'forte', relacao: 'outro_partido', base: 10 } }), aliado_tirar: (ac, m) => ({ p_acesso: ac, p_aliado: m.aliado }),
  cenario_listar: (ac) => ({ p_acesso: ac }), cenario_gravar: (ac) => ({ p_acesso: ac, p_dados: cen }), cenario_tirar: (ac, m) => ({ p_acesso: ac, p_cenario: m.cenario }), cenario_calcular: (ac) => ({ p_acesso: ac, p_dados: { tipo: cen.tipo, parametros: cen.parametros } }),
  organizacao_campanha_incluir: (ac) => ({ p_acesso: ac, p_slug_organizacao: um("select slug from organizacao where tipo = 'partido'") }), organizacao_ajustar: (ac) => ({ p_acesso: ac, p_dados: { exibicao: 'nada' } }),
  organizacao_candidatura_criar: (ac) => ({ p_acesso: ac, p_dados: { nome: 'Sonda de Teste', nome_urna: 'Sonda', cargo: 'depest', ufs: ['SP'], slug: novoSlug }, p_admin_nome: 'Sonda de Teste', p_admin_email: email }), organizacao_candidatura_ajustar: (ac, m) => ({ p_acesso: ac, p_campanha: m.campanha, p_dados: { cargo: 'depest' } }),
  plataforma_resumo: () => ({}), plataforma_organizacao_criar: () => ({ p_dados: { tipo: 'frente', nome: 'Sonda Frente', slug: novoSlug, exibicao: 'nada' }, p_admin_nome: 'Sonda de Teste', p_admin_email: email }), plataforma_organizacao_mudar: (ac, m) => ({ p_organizacao: m.org, p_dados: { ativo: true } }),
  plataforma_candidatura_mudar: (ac, m) => ({ p_campanha: m.campanha, p_dados: { situacao: 'ativa' } }), plataforma_acessos: (ac, m) => ({ p_alvo: m.campanha }), plataforma_perfis: (ac, m) => ({ p_alvo: m.campanha }), plataforma_acesso_incluir: (ac, m) => ({ p_alvo: m.campanha, p_nome: 'Sonda de Teste', p_email: email, p_perfil: m.fixo }), plataforma_acesso_tirar: (ac, m) => ({ p_membro: m.membro }),
  plataforma_senha_nova: (ac, m) => ({ p_conta: m.conta }), plataforma_admin_incluir: () => ({ p_nome: 'Sonda de Teste', p_email: email }), plataforma_admin_tirar: () => ({ p_conta: admin }), plataforma_historico: () => ({ p_filtro: {}, p_pagina: 1 }), plataforma_planilha: (ac, m) => ({ p_qual: 'acessos', p_alvo: m.campanha }),
  acesso_abrir: (ac) => ({ p_acesso: ac }), acesso_conferir: () => ({ p_bilhete: 'a'.repeat(64), p_sessao: 'b'.repeat(64) }),
  gestao_resumo: (ac) => ({ p_acesso: ac }), planilhas_contar: (ac) => ({ p_acesso: ac }), planilha_pagina: (ac) => ({ p_acesso: ac, p_qual: 'pessoas', p_filtro: {}, p_depois: null }),
  equipe_pedido_listar: (ac) => ({ p_acesso: ac }), equipe_pedido_aprovar: (ac, m) => ({ p_acesso: ac, p_pedido: m.acesso, p_dados: {} }), equipe_pedido_recusar: (ac, m) => ({ p_acesso: ac, p_pedido: m.acesso }),
};
const funcoes = sql("select distinct proname from pg_proc where pronamespace = 'multiplica'::regnamespace and has_function_privilege('anon', oid, 'execute') order by 1").split('\n').map((x) => x.trim());
const semProva = funcoes.filter((f) => !(f in ARGS));
const PUBLICAS = new Set(['convite_abrir', 'convite_cadastrar', 'listas_cadastro', 'municipios_buscar', 'titular_pedir', 'entrar', 'senha_codigo_pedir', 'senha_codigo_usar', 'acesso_conferir']);
const daConta = new Set(['sair', 'conta_minha', 'senha_trocar', 'meus_acessos', 'metricas', 'conta_nome_mudar', 'slug_livre']);
const comAcesso = (f) => 'p_acesso' in ARGS[f]('x', A);

// os campos que vieram, sem os valores: serve para comparar os 2 bancos
function campos(v, c = '', s = new Set()) {
  if (Array.isArray(v)) v.slice(0, 50).forEach((x) => campos(x, `${c}[]`, s));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (x !== null) s.add(`${c}.${k}`); campos(x, `${c}.${k}`, s); }
  return s;
}
const codigo = (r) => (r.status >= 200 && r.status < 300 ? (r.corpo?.ok === false ? r.corpo.erro : 'devolveu') : r.corpo?.message || String(r.status));

const linhas = [];
const fila = [];
const provar = (...x) => fila.push(x);
async function provarJa(funcao, perfil, alvo, token, ac, m, k) {
  const r = await chamar(funcao, ARGS[funcao](ac, m, k), token);
  linhas.push({ funcao, perfil, alvo, status: r.status, codigo: codigo(r), campos: r.status === 200 ? [...campos(r.corpo)].sort() : [] });
}
const acessoDe = (k) => um(`select m.id from membro m join conta c on c.id = m.usuario where c.email = '${e.contas[k].email}' limit 1`);
for (const f of funcoes.filter((x) => x in ARGS)) {
  provar(f, 'Sem sessão', 'própria', null, A.membro, A);
  provar(f, 'Sessão forjada', 'própria', 'e'.repeat(64), A.membro, A);
  if (PUBLICAS.has(f)) continue;
  for (const [k, nome] of PERFIS) {
    const m = k === 'partido' ? C : A, daOrg = daOrganizacao(k);
    const ac = acessos(k) || A.membro;
    // a organização chama as funções dela com o próprio acesso e as da candidatura com o id da campanha (via organização)
    const proprio = daOrg && !/^organizacao_|^perfil_|^equipe_|^link_|^historico_/.test(f) ? m.campanha : ac;
    provar(f, nome, 'própria', tokens[k], proprio, m, k);
    if (daConta.has(f) || k === 'plataforma') continue;
    if (!comAcesso(f)) continue;
    // alheia: o acesso de outra candidatura; a campanha de outra pelo id; e o próprio acesso com os ids de outra
    const alheia = k === 'frente' ? C : k === 'partido' ? A : B;
    provar(f, nome, 'alheia, acesso de outro', tokens[k], alheia.membro, alheia, k);
    provar(f, nome, 'alheia, id da campanha', tokens[k], alheia.campanha, alheia, k);
    if (JSON.stringify(ARGS[f](ac, m, k)) !== JSON.stringify(ARGS[f](ac, alheia, k))) provar(f, nome, 'próprio acesso, id alheio', tokens[k], proprio, alheia, k);
  }
}
function acessos(k) { return (acessos.mapa ||= {})[k] ??= acessoDe(k); }

// 4 por vez; sair fica por último, para não encerrar a sessão de outra prova
fila.sort((x, y) => (x[0] === 'sair') - (y[0] === 'sair'));
await Promise.all(Array.from({ length: 4 }, async () => { for (let x = fila.shift(); x; x = fila.shift()) await provarJa(...x); }));
linhas.sort((x, y) => x.funcao.localeCompare(y.funcao));
// quem devolveu o que não era dele
const lidas = linhas.filter((l) => (l.alvo !== 'própria' && l.codigo === 'devolveu') || (/^Sess|^Sem s/.test(l.perfil) && !PUBLICAS.has(l.funcao) && l.funcao !== 'sair' && l.codigo !== 'sessao_invalida' && !(l.funcao === 'acesso_abrir' && l.status === 404))); // a recusa dela é a de função que não existe: conferida no fim
// perfil sem edição que gravou na candidatura
const gravou = linhas.filter((l) => ['Só leitura', 'Sem dados pessoais'].includes(l.perfil) && l.codigo === 'devolveu' && l.alvo === 'própria' && !daConta.has(l.funcao) && grava(l.funcao));
// função que ninguém conseguiu chamar: os argumentos daqui estão errados, e a recusa dos outros não prova nada. O código da senha só existe no e-mail: o roteiro prova o uso
const nunca = funcoes.filter((f) => f in ARGS && !['entrar', 'senha_codigo_usar'].includes(f) && !linhas.some((l) => l.funcao === f && l.codigo === 'devolveu'));
const cinco = linhas.filter((l) => l.status >= 500 || l.status === 0);
writeFileSync(join(saida, 'sonda.json'), JSON.stringify(linhas, null, 1));

/* ---------- só a própria área ---------- */
// A área é calculada aqui, sobre as linhas cruas de pessoa. O perfil preso à região nasce aqui: o roteiro não cria nenhum.
const daRegiao = new Set(sql(`select municipio_cod from regiao_municipio where regiao_id = '${A.regiao}'`).split('\n').map((x) => x.trim()));
const gravar = async (f, corpo) => { const r = await chamar(f, corpo, tokens.a, false); if (r.status >= 300) throw new Error(`área, ${f}: ${JSON.stringify(r.corpo)}`); return r.corpo; };
const perfilPreso = await gravar('perfil_criar', { p_acesso: A.membro, p_dados: { nome: 'Região da Sonda', destinos: ['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'planilhas', 'historico', 'ajustes', 'simular'], ver_dados_pessoais: true, editar: true, preso_a_regiao: true } });
const contaPresa = await gravar('equipe_incluir', { p_acesso: A.membro, p_nome: 'Regional da Sonda', p_email: 'sonda.regiao@exemplo.com.br', p_perfil: perfilPreso, p_regiao: A.regiao });
const abrirPresa = async (senha) => (await chamar('entrar', { p_email: 'sonda.regiao@exemplo.com.br', p_senha: senha }, null, false)).corpo.token;
const trocou = await chamar('senha_trocar', { p_atual: contaPresa.senha_inicial, p_nova: 'regiao-da-sonda-2026' }, await abrirPresa(contaPresa.senha_inicial), false);
if (trocou.status >= 300) throw new Error(`área, senha: ${JSON.stringify(trocou.corpo)}`);
tokens.preso = await abrirPresa('regiao-da-sonda-2026');
// ação antiga que cita pessoa de fora: a cidade dela entra na região, o preso à região age, e a cidade sai
const vizinha = JSON.parse(sql(`select json_build_object('id', p.id, 'm', p.municipio_cod, 'slug', l.slug) from pessoa p join link l on l.dono_pessoa = p.id and l.tipo = 'pessoal' where p.campanha_id = '${A.campanha}' and p.removido_em is null and p.papel <> 'candidato'
  and p.municipio_cod not in (select municipio_cod from regiao_municipio where regiao_id = '${A.regiao}') order by p.seq limit 1`));
await gravar('regiao_municipio_incluir', { p_acesso: A.membro, p_regiao: A.regiao, p_municipios: [vizinha.m] });
for (const [f, corpo] of [['pessoa_acao', { p_ids: [vizinha.id], p_acao: 'registrar_contato', p_valor: { tipo: 'ligacao', resultado: 'respondeu' } }], ['planilha', { p_qual: 'pessoas', p_filtro: { link: vizinha.slug } }]]) {
  const r = await chamar(f, { p_acesso: contaPresa.acesso, ...corpo }, tokens.preso, false);
  if (r.status >= 300) throw new Error(`área, histórico, ${f}: ${JSON.stringify(r.corpo)}`);
}
await gravar('regiao_municipio_tirar', { p_acesso: A.membro, p_regiao: A.regiao, p_municipios: [vizinha.m] });
if (Number(sql(`select count(*) from auditoria where membro = '${contaPresa.acesso}' and (detalhe::text like '%${vizinha.id}%' or detalhe::text like '%${vizinha.slug}%')`)) !== 2) throw new Error('área, histórico: as 2 ações sobre a pessoa de fora não ficaram na trilha');

const gente = JSON.parse(sql(`select coalesce(json_agg(json_build_object('id', p.id, 'pai', p.indicado_por, 'c', p.campanha_id, 'm', p.municipio_cod, 'nome', p.nome, 'cel', p.celular_e164, 'email', p.email, 'papel', p.papel, 'fora', p.removido_em is not null, 'slug', l.slug)), '[]') from pessoa p left join link l on l.dono_pessoa = p.id and l.tipo = 'pessoal'`));
const porId = new Map(gente.map((x) => [x.id, x]));
const ligada = um(`select pessoa_id from membro where id = '${acessos('lideranca')}'`);
const naRedeDela = (x) => { for (let y = x; y; y = porId.get(y.pai)) if (y.id === ligada) return true; return false; };
// perfil, sessão, acesso, candidatura, quem está na área
const AREAS = [['Liderança', tokens.lideranca, acessos('lideranca'), A.campanha, naRedeDela], ['Preso à região', tokens.preso, contaPresa.acesso, A.campanha, (x) => daRegiao.has(x.m)],
  ['Sem dados pessoais', tokens.semnomes, acessos('semnomes'), A.campanha, () => true], ['Consulta', tokens.consulta, acessos('consulta'), A.campanha, () => true], ['Partido na candidatura', tokens.partido, C.campanha, C.campanha, () => true]];
const LEITURAS = ['inicio', 'pessoas_listar', 'liderancas_listar', 'link_listar', 'mapa_dados', 'regiao_listar', 'meta_listar', 'equipe_listar', 'equipe_pedido_listar', 'titular_listar', 'gestao_resumo', 'planilhas_contar', 'campanha_abrir', 'aliado_listar', 'cenario_listar', 'historico_listar'];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const area = [], semAlcance = [];
for (const [perfil, token, ac, campanha, dentroDaArea] of AREAS) {
  const dentro = gente.filter((x) => x.c === campanha && dentroDaArea(x)), ids = new Set(dentro.map((x) => x.id));
  const textos = (x) => [x.slug, x.cel, x.email, x.nome].filter(Boolean), repetidos = new Set(dentro.flatMap(textos));
  // o nome de quem concorre é o da candidatura, que todo perfil lê
  const concorre = new Set(gente.filter((x) => x.papel === 'candidato').map((x) => x.nome));
  const marcas = new Set(gente.filter((x) => !ids.has(x.id)).flatMap(textos).filter((t) => !repetidos.has(t) && !concorre.has(t)));
  const valores = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(valores) : []);
  const olhar = async (funcao, corpo, rotulo = funcao) => {
    if (!funcoes.includes(funcao)) return;
    const r = await chamar(funcao, { p_acesso: ac, ...corpo }, token), l = area.find((x) => x.perfil === perfil && x.funcao === rotulo) || (area.push({ perfil, funcao: rotulo, lidas: 0, recusas: 0, fora: [], outros: [] }), area.at(-1));
    if (r.status >= 300) { if (r.corpo?.message === 'sem_permissao') l.recusas++; else l.outros.push(codigo(r)); return; }
    l.lidas++;
    for (const v of valores(r.corpo)) if (marcas.has(v) || (v.match(UUID) || []).some((i) => porId.has(i) && !ids.has(i))) l.fora.push(v);
  };
  for (const f of LEITURAS) await olhar(f, f === 'pessoas_listar' || f === 'liderancas_listar' || f === 'historico_listar' ? { p_filtro: {}, p_pagina: 1 } : {});
  for (const p_qual of ['pessoas', 'liderancas', 'links', 'equipe']) await olhar('planilha', { p_qual, p_filtro: {} });
  await olhar('planilha', { p_qual: 'historico', p_filtro: {} }, 'planilha do histórico');
  for (const p_qual of ['pessoas', 'liderancas']) await olhar('planilha_pagina', { p_qual, p_filtro: {}, p_depois: null });
  await olhar('rede_abrir', {});
  await olhar('rede_abrir', { p_pessoa: null, p_filtro: {}, p_raizes: true });
  await olhar('rede_de_fora', {});
  const vivas = dentro.filter((x) => !x.fora);
  for (const x of vivas) { await olhar('pessoa_abrir', { p_pessoa: x.id }); await olhar('rede_abrir', { p_pessoa: x.id }); await olhar('rede_de_fora', { p_pessoa: x.id }); }
  await olhar('pessoa_acao', { p_ids: vivas.filter((x) => x.id !== ligada).map((x) => x.id), p_acao: 'baixar_planilha' });
  // sem pessoa dos 2 lados, a varredura não provaria nada
  if (vivas.length < 2 || marcas.size < 2 || !area.some((x) => x.perfil === perfil && x.funcao === 'pessoa_abrir' && x.lidas)) semAlcance.push(`${perfil}: ${vivas.length} pessoas na área, ${marcas.size} marcas de fora`);
}
const beira = gente.filter((x) => x.c === A.campanha && !x.fora && daRegiao.has(x.m) && porId.has(x.pai) && !daRegiao.has(porId.get(x.pai).m)).length;
if (!beira) semAlcance.push('Preso à região: ninguém da região foi trazido por pessoa de fora');
for (const f of ['historico_listar', 'planilha do histórico']) if (!area.some((x) => x.perfil === 'Preso à região' && x.funcao === f && x.lidas)) semAlcance.push(`Preso à região: ${f} não foi lida`);
const vazou = area.filter((x) => x.fora.length), errou = area.filter((x) => x.outros.length);
// antes da migração 64, só estes 2 perfis recebem pessoa de fora. O Histórico é corrigido na 65
const doHistorico = (x) => ['historico_listar', 'planilha do histórico'].includes(x.funcao);
const conhecido = (x) => banco < (doHistorico(x) ? 65 : 64) && ['Liderança', 'Preso à região'].includes(x.perfil);
writeFileSync(join(saida, 'area.md'), `| Função | ${AREAS.map(([p]) => p).join(' | ')} |\n|${'---|'.repeat(AREAS.length + 1)}\n` + [...new Set(area.map((x) => x.funcao))].sort().map((f) => `| \`${f}\` | ${AREAS.map(([p]) => { const x = area.find((y) => y.perfil === p && y.funcao === f); return !x ? 'não existe' : x.fora.length ? `${x.fora.length} valores de fora` : x.lidas ? 'nada de fora' : 'recusa'; }).join(' | ')} |`).join('\n') + '\n');

/* ---------- Gastos ---------- */
// Quem não tem a permissão não recebe sinal de que o assunto existe. As marcas saem das tabelas: ids e valores de gasto, e os perfis que têm a permissão.
await gravar('perfil_criar', { p_acesso: A.membro, p_dados: { nome: 'Tesouro da Sonda', destinos: ['inicio', 'gastos'], editar: true, financeiro: true } });
const marcasGasto = sql(`select id::text from gasto union select id::text from pagamento union select valor_combinado::text from gasto where valor_combinado >= 1000 union select id::text from perfil where financeiro and tipo = 'personalizado' union select nome from perfil where financeiro and tipo = 'personalizado'`).split('\n').map((x) => x.trim()).filter(Boolean);
const ASSUNTO = /gast[oa]|financeir|pagament|despesa|spce|prestação de contas|comprovante/i;
const comPermissao = new Set(JSON.parse(sql(`select coalesce(json_agg(m.id), '[]') from membro m join perfil p on p.id = m.perfil_id where p.financeiro and m.campanha_id is not null`)));
const SEM_GASTOS = [['Liderança', tokens.lideranca, acessos('lideranca'), 'lideranca'], ['Sem dados pessoais', tokens.semnomes, acessos('semnomes'), 'semnomes'], ['Só leitura', tokens.consulta, acessos('consulta'), 'consulta'], ['Preso à região', tokens.preso, contaPresa.acesso, 'preso'], ['Plataforma', tokens.plataforma, A.membro, 'plataforma'], ['Sem sessão', null, A.membro, null]];
const QUAIS = ['pessoas', 'liderancas', 'numeros', 'links', 'gastos', 'equipe', 'perfis', 'metas', 'cenarios', 'aliados', 'historico', 'nao_existe'];
const gastos = [], lerGastos = async (perfil, token, ac, funcao, corpo) => {
  if (!funcoes.includes(funcao)) return null;
  const r = await chamar(funcao, corpo, token), texto = JSON.stringify(r.corpo) || '';
  gastos.push({ perfil, funcao, status: r.status, texto, achado: texto.match(ASSUNTO)?.[0] || marcasGasto.find((m) => texto.includes(m)) || null });
  return gastos.at(-1);
};
const varrerGastos = async (perfil, token, ac, k) => {
  for (const f of funcoes.filter((x) => x in ARGS && x !== 'sair')) await lerGastos(perfil, token, ac, f, ARGS[f](ac, A, k));
  for (const p_qual of QUAIS) for (const f of ['planilha', 'planilha_pagina', 'plataforma_planilha']) await lerGastos(perfil, token, ac, f, f === 'plataforma_planilha' ? { p_qual, p_alvo: A.campanha } : { p_acesso: ac, p_qual, p_filtro: {}, ...(f === 'planilha_pagina' ? { p_depois: null } : {}) });
  for (const p_filtro of [{ acao: 'gasto_incluir' }, { alvo_tipo: 'gasto' }, { alvo_tipo: 'perfil' }]) { await lerGastos(perfil, token, ac, 'historico_listar', { p_acesso: ac, p_filtro, p_pagina: 1 }); await lerGastos(perfil, token, ac, 'plataforma_historico', { p_filtro, p_pagina: 1 }); }
};
for (const [perfil, token, ac, k] of SEM_GASTOS) await varrerGastos(perfil, token, ac, k);
const achadosGastos = gastos.filter((x) => x.achado), lidosGastos = gastos.length;
if (SEM_GASTOS.some(([, , ac, k]) => k && k !== 'plataforma' && comPermissao.has(ac))) semAlcance.push('Gastos: um dos perfis da varredura tem a permissão');
// a recusa é igual à de qualquer área fechada, e a planilha de gastos responde como a que não existe
const recusaDe = (perfil, funcao) => gastos.find((x) => x.perfil === perfil && x.funcao === funcao)?.texto;
const recusaDiferente = SEM_GASTOS.filter(([p]) => p === 'Liderança' && recusaDe(p, 'gasto_listar') !== recusaDe(p, 'campanha_abrir')).map(([p]) => p);
const planilhaDe = async (p_qual) => JSON.stringify((await chamar('planilha', { p_acesso: contaPresa.acesso, p_qual, p_filtro: {} }, tokens.preso)).corpo);
if (await planilhaDe('gastos') !== await planilhaDe('nao_existe')) recusaDiferente.push('Preso à região, planilha');
// a mesma varredura com quem tem a permissão precisa achar: sem isso, 0 não provaria nada
gastos.length = 0;
await varrerGastos('Candidatura, Acesso total', tokens.a, A.membro, 'a');
const comAchado = new Set(gastos.filter((x) => x.achado).map((x) => x.funcao));
if (comAchado.size < 6) semAlcance.push(`Gastos: com a permissão, só ${comAchado.size} funções trazem o assunto`);
const gastosNovo = banco >= 69;

/* ---------- o código que só alguns acessos recebem ---------- */
const parte = { casos: 0, falhas: [], enderecos: 0 };
if (banco >= 90) {
  const caso = (nome, ok, veio = '') => { parte.casos++; if (!ok) parte.falhas.push(`${nome} ${String(veio).slice(0, 300)}`); };
  const resumo = (x) => createHash('sha256').update(x).digest('hex'), prova = (token) => resumo(`bilhete|${resumo(token)}`);
  // tudo o que quem chama enxerga: código, texto do código, cabeçalhos (menos a hora) e corpo
  const inteira = async (r) => JSON.stringify([r.status, r.statusText, [...r.headers].filter(([k]) => k !== 'date').sort(), await r.text()]);
  const rpc = (f, token, ac) => fetch(`${BANCO}/rest/v1/rpc/${f}`, { method: 'POST', body: JSON.stringify({ p_acesso: ac }), headers: { apikey: SUPABASE_CHAVE_PUBLICA, 'Content-Type': 'application/json', 'Content-Profile': 'multiplica', 'x-prova-rotulo': 'sonda', ...(token ? { 'x-multiplica-sessao': token } : {}) } });
  const daWeb = async (caminho, bilhete, p) => inteira(await fetch(WEB + caminho, { headers: bilhete ? { Cookie: `bilhete=${bilhete}.${p}` } : {} }));
  // nome sem vizinho parecido e do mesmo tamanho: a função que não existe, sem sugestão
  const INVENTADA = 'xkqzwvyjbfhg', semFuncao = (await inteira(await rpc(INVENTADA, null, A.membro))).replaceAll(INVENTADA, 'acesso_abrir');
  for (const [perfil, token, ac] of [...SEM_GASTOS, ['Acesso total em candidatura alheia', tokens.a, B.membro], ['Sessão forjada', 'e'.repeat(64), A.membro]]) {
    const r = await inteira(await rpc('acesso_abrir', token, ac));
    caso(`${perfil}: acesso_abrir responde como função que não existe.`, r === semFuncao, `${r} e ${semFuncao}`);
  }
  const NAO_EXISTE = await daWeb('/js/naoexiste.js'), PARTES = readdirSync(new URL('../web/js/total/', import.meta.url));
  const abrir = async (k, ac) => (await chamar('acesso_abrir', { p_acesso: ac }, tokens[k], false)).corpo;
  const todas = async (nome, negada, b, p) => { for (const f of PARTES) { const r = await daWeb(PARTE + f, b, p); caso(`${nome}: ${f}.`, negada ? r === NAO_EXISTE : JSON.parse(r)[0] === 200 && JSON.parse(r)[3] === readFileSync(new URL(`../web/js/total/${f}`, import.meta.url), 'utf8') && /"cache-control","no-store"/.test(r), r); } };
  for (const [k, ac] of [['a', A.membro], ['financeiro', acessos('financeiro')], ['frente', A.campanha]]) {
    const { bilhete, modulo } = await abrir(k, ac);
    caso(`${k}: o banco diz o endereço.`, modulo === `${PARTE}partes.js`, modulo);
    await todas(`${k}, bilhete válido`, false, bilhete, prova(tokens[k]));
    await todas(`${k}, bilhete de outra sessão`, true, bilhete, prova(tokens.lideranca));
  }
  await todas('sem bilhete', true);
  await todas('bilhete inventado', true, 'a'.repeat(64), prova(tokens.a));
  const velho = (await abrir('a', A.membro)).bilhete;
  sql(`update acesso_bilhete set criado_em = now() - interval '61 seconds' where bilhete_hash = '${resumo(velho)}'`);
  await todas('bilhete vencido', true, velho, prova(tokens.a));
  const t = await entrar('financeiro'), b = (await chamar('acesso_abrir', { p_acesso: acessos('financeiro') }, t, false)).corpo.bilhete;
  await todas('antes de sair', false, b, prova(t));
  await chamar('sair', {}, t, false);
  await todas('depois de sair', true, b, prova(t));
  for (const f of PARTES) caso(`o endereço antigo de ${f} não existe.`, await daWeb(`/js/total/${f}`) === NAO_EXISTE);
  // cada endereço do pacote, como sai para qualquer pessoa
  for (const f of listar(join(PASTA, 'site', 'publicacao', 'pacote'))) {
    const r = await fetch(WEB + f), texto = await r.text(), achado = f.startsWith('/dados/') || /^(image\/(?!svg)|font)/.test(r.headers.get('content-type') || '') ? null : texto.match(CITA_PARTE)?.[0];
    parte.enderecos++;
    caso(`${f} não cita o assunto.`, !achado, achado);
  }
}
writeFileSync(join(saida, 'gastos.md'), `| Perfil | Função | Achado |\n|---|---|---|\n${achadosGastos.map((x) => `| ${x.perfil} | \`${x.funcao}\` | ${x.achado} |`).join('\n')}\n`);

const nomes = ['Sem sessão', ...PERFIS.map(([, n]) => n)];
const cel = (f, n) => { const l = linhas.find((x) => x.funcao === f && x.perfil === n && x.alvo === 'própria'); return !l ? 'igual a sem sessão' : l.codigo === 'devolveu' ? 'devolveu' : `\`${l.codigo}\``; };
writeFileSync(join(saida, 'permissoes.md'), `| Função | ${nomes.join(' | ')} | Candidatura alheia |\n|${'---|'.repeat(nomes.length + 2)}\n` + funcoes.filter((f) => f in ARGS).map((f) => {
  const alheias = linhas.filter((l) => l.funcao === f && l.alvo !== 'própria');
  const cods = [...new Set(alheias.map((l) => l.codigo))];
  return `| \`${f}\` | ${nomes.map((n) => cel(f, n)).join(' | ')} | ${alheias.length ? `${alheias.length} chamadas: ${cods.map((c) => (c === 'devolveu' ? 'devolveu' : `\`${c}\``)).join(', ')}` : 'não se aplica'} |`;
}).join('\n') + '\n');
console.log(`Sonda, banco ${banco}: ${funcoes.length} funções, ${linhas.length} chamadas, ${linhas.filter((l) => l.alvo !== 'própria').length} em candidatura alheia.`);
for (const f of semProva) console.log(`  FALHA função sem prova: ${f}`);
for (const f of nunca) console.log(`  FALHA ninguém conseguiu chamar: ${f}`);
for (const l of lidas) console.log(`  FALHA ${l.perfil}, ${l.funcao}, ${l.alvo}: ${l.codigo}`);
for (const l of gravou) console.log(`  FALHA ${l.perfil} gravou sem a permissão de editar: ${l.funcao}`);
for (const l of cinco) console.log(`  FALHA ${l.perfil}, ${l.funcao}: resposta ${l.status} ${l.codigo}`);
console.log(`Área de cada perfil: ${area.reduce((n, x) => n + x.lidas, 0)} respostas varridas em ${AREAS.length} perfis, ${vazou.length} pares de função e perfil com pessoa de fora.`);
console.log(`Gastos: ${lidosGastos} respostas lidas em ${SEM_GASTOS.length} perfis sem a permissão, ${achadosGastos.length} com dado, contagem ou palavra do assunto. Com a permissão, ${comAchado.size} funções trazem.`);
for (const x of achadosGastos.slice(0, 40)) console.log(`  ${gastosNovo ? 'FALHA' : 'DEFEITO CONHECIDO, corrigido na migração 69:'} ${x.perfil}, ${x.funcao}: ${x.achado}`);
if (gastosNovo) for (const x of recusaDiferente) console.log(`  FALHA Gastos: a recusa não é a genérica: ${x}`);
if (banco >= 90) console.log(`Código com bilhete: ${parte.casos} conferências, ${parte.falhas.length} falhas; ${parte.enderecos} endereços do pacote lidos.`);
for (const x of parte.falhas) console.log(`  FALHA código com bilhete: ${x}`);
for (const x of semAlcance) console.log(`  FALHA a varredura não prova nada: ${x}`);
for (const x of errou) console.log(`  FALHA ${x.perfil}, ${x.funcao}: ${[...new Set(x.outros)].join(', ')}`);
for (const x of vazou) console.log(`  ${conhecido(x) ? `DEFEITO CONHECIDO, corrigido na migração ${doHistorico(x) ? 65 : 64}:` : 'FALHA'} ${x.perfil}, ${x.funcao}: ${x.fora.length} valores de pessoa fora da área`);
process.exit(parte.falhas.length || semProva.length || nunca.length || lidas.length || cinco.length || gravou.length || semAlcance.length || errou.length || (gastosNovo && (achadosGastos.length || recusaDiferente.length)) || vazou.some((x) => !conhecido(x)) ? 1 : 0);
