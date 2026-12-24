/* integracao/sonda.mjs
   Tabela de permissão: cada função que o público pode chamar x cada perfil, por HTTP, na candidatura do perfil e numa alheia.
   Usa as pessoas e os ids que o roteiro criou. Toda chamada leva Prefer: tx=rollback: nada fica gravado.
   Uso: node integracao/sonda.mjs --banco 50 --saida <pasta>. Grava sonda.json e permissoes.md.
   Falha se uma função não tiver prova aqui, se um perfil ler ou mudar candidatura alheia, ou se houver resposta 5xx. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BANCO, psql } from './pilha.mjs';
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
    regiao: uma('regiao'), gasto: uma('gasto', 'and aprovado_em is null'), perfil: uma('perfil', 'and not fixo'), fixo: uma('perfil', "and tipo = 'lideranca'"), aliado: uma('aliado'), cenario: uma('cenario'), meta: uma('meta'), pedido: uma('pedido_titular', 'and atendido_em is null'), alvo: uma('membro', `and id <> '${membro}'`).replace(/^0{8}.*/, membro), acesso: uma('pedido_acesso', "and situacao = 'aberto'"), orgPerfil: um(`select id from perfil where organizacao_id = '${org}' and tipo = 'acesso_total'`),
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
    ['convite_cadastrar', { p_slug: `sonda-equipe-${k}`, p_dados: { nome: 'Pedido da Sonda', celular: `1199000950${'abc'.indexOf(k)}`, email: `pedido.${k}@exemplo.com.br`, municipio: '3550308', canal: 'link', consentimentos: { cadastro: true } } }]]) {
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
  convite_abrir: (ac, m) => ({ p_slug: m.slug }), convite_cadastrar: (ac, m) => ({ p_slug: m.slug, p_dados: { nome: 'Sonda de Teste', celular: '11990009999', municipio: '3550308', canal: 'link', consentimentos: { cadastro: true } } }),
  listas_cadastro: () => ({}), municipios_buscar: () => ({ p_texto: 'campinas' }), titular_pedir: (ac, m) => ({ p_slug: m.slug, p_pais: 'BR', p_celular: '11990009999', p_tipo: 'excluir' }), entrar: () => ({ p_email: email, p_senha: 'senha-que-nao-existe-1' }),
  sair: () => ({}), conta_minha: () => ({}), senha_trocar: (ac, m, k) => ({ p_atual: e.contas[k]?.senha || 'senha-errada-1', p_nova: 'senha-qualquer-22' }), meus_acessos: () => ({}), metricas: () => ({}), conta_nome_mudar: () => ({ p_nome_exibicao: 'Sonda' }),
  inicio: (ac) => ({ p_acesso: ac }), organizacao_resumo: (ac) => ({ p_acesso: ac }), pessoas_listar: (ac) => ({ p_acesso: ac, p_filtro: {}, p_pagina: 1 }), liderancas_listar: (ac) => ({ p_acesso: ac, p_filtro: {}, p_pagina: 1 }),
  pessoa_abrir: (ac, m) => ({ p_acesso: ac, p_pessoa: m.pessoa }), pessoa_acao: (ac, m) => ({ p_acesso: ac, p_ids: [m.pessoa], p_acao: 'registrar_contato', p_valor: { tipo: 'mensagem', resultado: 'respondeu' } }),
  pessoa_trocar_indicador: (ac, m) => ({ p_acesso: ac, p_pessoa: m.pessoa, p_novo: m.outra }), rede_abrir: (ac, m) => ({ p_acesso: ac, p_pessoa: m.pessoa }), mapa_dados: (ac) => ({ p_acesso: ac, p_indicador: 'rede_total' }),
  regiao_listar: (ac) => ({ p_acesso: ac }), regiao_criar: (ac) => ({ p_acesso: ac, p_nome: 'Sonda', p_nivel: 0 }), regiao_mudar: (ac, m) => ({ p_acesso: ac, p_regiao: m.regiao, p_dados: { nome: 'Sonda' } }),
  regiao_municipio_incluir: (ac, m) => ({ p_acesso: ac, p_regiao: m.regiao, p_municipios: ['3548500'] }), regiao_municipio_tirar: (ac, m) => ({ p_acesso: ac, p_regiao: m.regiao, p_municipios: ['3509502'] }),
  link_listar: (ac) => ({ p_acesso: ac }), link_criar: (ac) => ({ p_acesso: ac, p_slug: novoSlug, p_tipo: 'nomeado', p_rotulo: 'Sonda' }), link_desativar: (ac, m) => ({ p_acesso: ac, p_slug: m.slug }), link_reativar: (ac, m) => ({ p_acesso: ac, p_slug: m.slug }),
  link_mudar: (ac, m) => ({ p_acesso: ac, p_slug: m.slug, p_dados: { rotulo: 'Sonda' } }), link_dias: (ac, m) => ({ p_acesso: ac, p_slug: m.slug, p_de: '2026-12-01', p_ate: '2026-12-31' }), slug_livre: () => ({ p_slug: novoSlug }),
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
  plataforma_candidatura_mudar: (ac, m) => ({ p_campanha: m.campanha, p_dados: { situacao: 'ativa' } }), plataforma_acessos: (ac, m) => ({ p_alvo: m.campanha }), plataforma_acesso_incluir: (ac, m) => ({ p_alvo: m.campanha, p_nome: 'Sonda de Teste', p_email: email, p_perfil: m.perfil }), plataforma_acesso_tirar: (ac, m) => ({ p_membro: m.membro }),
  plataforma_senha_nova: (ac, m) => ({ p_conta: m.conta }), plataforma_admin_incluir: () => ({ p_nome: 'Sonda de Teste', p_email: email }), plataforma_admin_tirar: () => ({ p_conta: admin }), plataforma_historico: () => ({ p_filtro: {}, p_pagina: 1 }), plataforma_planilha: (ac, m) => ({ p_qual: 'acessos', p_alvo: m.campanha }),
  gestao_resumo: (ac) => ({ p_acesso: ac }), planilhas_contar: (ac) => ({ p_acesso: ac }), planilha_pagina: (ac) => ({ p_acesso: ac, p_qual: 'pessoas', p_filtro: {}, p_depois: null }),
  equipe_pedido_listar: (ac) => ({ p_acesso: ac }), equipe_pedido_aprovar: (ac, m) => ({ p_acesso: ac, p_pedido: m.acesso, p_dados: {} }), equipe_pedido_recusar: (ac, m) => ({ p_acesso: ac, p_pedido: m.acesso }),
};
const funcoes = sql("select distinct proname from pg_proc where pronamespace = 'multiplica'::regnamespace and has_function_privilege('anon', oid, 'execute') order by 1").split('\n').map((x) => x.trim());
const semProva = funcoes.filter((f) => !(f in ARGS));
const PUBLICAS = new Set(['convite_abrir', 'convite_cadastrar', 'listas_cadastro', 'municipios_buscar', 'titular_pedir', 'entrar']);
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
const lidas = linhas.filter((l) => (l.alvo !== 'própria' && l.codigo === 'devolveu') || (/^Sess|^Sem s/.test(l.perfil) && !PUBLICAS.has(l.funcao) && l.funcao !== 'sair' && l.codigo !== 'sessao_invalida'));
// perfil sem edição que gravou na candidatura
const gravou = linhas.filter((l) => ['Só leitura', 'Sem dados pessoais'].includes(l.perfil) && l.codigo === 'devolveu' && l.alvo === 'própria' && !daConta.has(l.funcao) && grava(l.funcao));
// função que ninguém conseguiu chamar: os argumentos daqui estão errados, e a recusa dos outros não prova nada
const nunca = funcoes.filter((f) => f in ARGS && f !== 'entrar' && !linhas.some((l) => l.funcao === f && l.codigo === 'devolveu'));
const cinco = linhas.filter((l) => l.status >= 500 || l.status === 0);
writeFileSync(join(saida, 'sonda.json'), JSON.stringify(linhas, null, 1));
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
process.exit(semProva.length || nunca.length || lidas.length || cinco.length || gravou.length ? 1 : 0);
