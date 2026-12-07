/* web/js/exemplo/gestao.js
   Servidor de exemplo das telas de Mais, Organização e Plataforma: Equipe e perfis, Gastos, Simular votos, Planilhas,
   Histórico, Ajustes e metas, organização (marca, candidatura nova, vínculo) e plataforma. Mesma entrada e mesma
   saída das funções do banco (migrações 14 a 19 e TAREFA-A4). S traz a base e as regras de servidor.js.
   A senha inicial sai só na resposta de quem cria: nunca em lista, histórico nem planilha. */
import { CARGOS, TIPOS_GASTO, PARTIDOS, FORMAS_PAGAMENTO } from '../referencias.js';
import { normEmail, normNome, normSlug } from '../regras.js';

const PALAVRAS = ['trigo', 'lagoa', 'serra', 'ponte', 'vento', 'folha', 'praia', 'pedra', 'campo', 'nuvem', 'farol', 'ribeira'];
let seq = 0;
const novoId = (p) => `${p}-${Date.now() % 100000}-${++seq}`;
const senhaInicial = () => `${PALAVRAS[seq % 12]}-${PALAVRAS[(seq * 5 + 3) % 12]}-${String(1000 + ((seq * 7919) % 9000))}`;

export function funcoesGestao(S) {
  const { erro, contexto, exigir } = S;
  const B = () => S.B;
  const agoraIso = () => new Date(S.AGORA).toISOString();
  const conta = (email) => B().contas.find((c) => c.email === email);
  const perfil = (id) => B().perfis.find((p) => p.id === id);
  const noEscopo = (x, c) => (x.campanha_id || null) === (c.campanha_id || null) && (x.organizacao_id || null) === (c.organizacao_id || null);
  const auditar = (c, acao, alvo_tipo, alvo_id, detalhe = {}, extra = {}) => B().auditoria.unshift({ quando: agoraIso(), conta: c.conta.email,
    campanha_id: c.campanha_id || null, organizacao_id: c.organizacao_id || null, acao, alvo_tipo, alvo_id, detalhe, ...extra });
  const admin = (email) => B().admins.some((a) => a.conta === email && a.ativo);
  const exigirPlataforma = (token) => { const c = S.contaDe(token); if (!admin(c.email)) erro('sem_permissao', 'Só a administração da plataforma faz isso.'); return { conta: c }; };

  // conta_garantir: a conta existe (sem senha nova) ou nasce com a senha inicial, que sai 1 vez
  function garantirConta(nome, email) {
    const e = normEmail(email || '');
    if (!String(email || '').trim()) erro('email_obrigatorio');
    if (e.erro) erro('dados_invalidos', 'Confira o e-mail.');
    const existe = conta(e.valor);
    if (existe) return { conta: existe, senha: null };
    const n = normNome(nome || '');
    if (n.erro) erro('dados_invalidos', 'Informe o nome completo da pessoa.');
    const senha = senhaInicial();
    const nova = { email: e.valor, nome: n.valor, trocar_senha: true, senha_inicial: senha };
    B().contas.push(nova);
    return { conta: nova, senha };
  }
  const membroJson = (m) => {
    const co = conta(m.conta) || {};
    const pf = perfil(m.perfil_id) || {};
    return JSON.parse(JSON.stringify({ id: m.id, conta: m.conta, nome: co.nome, email: co.email, perfil_id: m.perfil_id, perfil: pf.nome,
      regiao_id: m.regiao_id || null, pessoa_id: m.pessoa_id || null, pessoa: m.pessoa_id ? S.B.porId.get(m.pessoa_id)?.nome : null,
      ativo: m.ativo !== false, criado_em: m.criado_em || null }));
  };
  const perfilJson = ({ campanha_id, organizacao_id, ...p }) => ({ ...p });

  /* ---------- gastos ---------- */
  const gastoJson = (g) => ({ id: g.id, tipo_gasto: g.tipo_gasto, tipo_nome: (TIPOS_GASTO.find((t) => t[0] === g.tipo_gasto) || [])[1],
    pessoa_id: g.pessoa_id, pessoa: g.pessoa_id ? S.B.porId.get(g.pessoa_id)?.nome ?? null : null, valor_combinado: g.valor_combinado,
    pago: g.pagamentos.reduce((s, p) => s + p.valor, 0), contrato_arquivo: g.contrato_arquivo, lancado_spce: g.lancado_spce,
    registrado_por: g.registrado_por, aprovado_por: g.aprovado_por, aprovado_em: g.aprovado_em, criado_em: g.criado_em,
    pagamentos: g.pagamentos.map((p) => ({ ...p })) });
  const gastoDa = (c, id) => { const g = B().gastos.find((x) => x.id === id && x.campanha_id === c.campanha_id); if (!g) erro('fora_do_escopo', 'Este gasto não é da campanha.'); return g; };
  const exigirFinanceiro = (c) => { exigir(c, 'campanha'); if (!c.financeiro) erro('sem_permissao', 'Seu perfil não vê gastos.'); };
  const valorOk = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && Math.round(v * 100) === v * 100;

  /* ---------- simular votos: a regra do protótipo (quociente, sobras por maior média, alianças, meta) ---------- */
  const TAXA = { forte: 25, media: 15, fraca: 5 };
  function distribuir(partidos, vagas) {
    const validos = partidos.reduce((s, p) => s + p.votos, 0);
    if (!validos || !vagas) return { validos, qe: 0, cadeiras: partidos.map((p) => ({ ...p, qp: 0, sobra: 0, cadeiras: 0 })) };
    const bruto = validos / vagas;
    const qe = Math.max(1, bruto % 1 > 0.5 ? Math.ceil(bruto) : Math.floor(bruto));
    const linhas = partidos.map((p) => ({ ...p, qp: Math.floor(p.votos / qe), sobra: 0 }));
    let livres = vagas - linhas.reduce((s, p) => s + p.qp, 0);
    const rodada = (aptos) => {
      while (livres > 0 && aptos.length) {
        const m = aptos.reduce((a, p) => (p.votos / (p.qp + p.sobra + 1) > a.votos / (a.qp + a.sobra + 1) ? p : a));
        m.sobra++; livres--;
      }
    };
    rodada(linhas.filter((p) => p.votos >= 0.8 * qe));
    rodada(linhas);
    return { validos, qe, cadeiras: linhas.map((p) => ({ ...p, cadeiras: p.qp + p.sobra })) };
  }
  function calcular(campanha, d) {
    const partidos = (d.partidos || []).filter((p) => p && String(p.nome || '').trim()).map((p) => ({ nome: String(p.nome).trim(), votos: Math.max(0, Math.floor(+p.votos || 0)) }));
    const vagas = Math.floor(+d.vagas || 0);
    const aliados = B().aliados.filter((a) => a.campanha_id === campanha);
    const alianca = aliados.map((a) => ({ nome: a.nome, base: a.base, forca: a.forca, taxa: TAXA[a.forca], esperado: Math.round((a.base * TAXA[a.forca]) / 100) }));
    const somaAlianca = alianca.reduce((s, a) => s + a.esperado, 0);
    const r = distribuir(partidos, vagas);
    const meu = r.cadeiras.find((p) => p.nome === d.meu_partido) || null;
    // falta para a próxima cadeira: menor acréscimo de votos que dá 1 cadeira a mais ao meu partido
    let falta = null;
    if (meu && vagas) {
      let lo = 1, hi = Math.max(1, r.qe * 2);
      const ganha = (x) => (distribuir(partidos.map((p) => (p.nome === meu.nome ? { ...p, votos: p.votos + x } : p)), vagas).cadeiras.find((p) => p.nome === meu.nome).cadeiras > meu.cadeiras);
      if (ganha(hi)) { while (lo < hi) { const m = Math.floor((lo + hi) / 2); if (ganha(m)) hi = m; else lo = m + 1; } falta = lo; }
    }
    const meta = Math.floor(+d.meta_votos || 0);
    const vpc = +d.votos_por_contato || 0, cpl = +d.contatos_por_lideranca || 0;
    const contatos = meta && vpc ? Math.ceil(meta / vpc) : null;
    return { validos: r.validos, vagas, quociente: r.qe || null, partidos: r.cadeiras, meu_partido: meu ? { nome: meu.nome, votos: meu.votos, cadeiras: meu.cadeiras, falta_proxima: falta } : null,
      alianca: { aliados: alianca, votos_esperados: somaAlianca }, meta: meta ? { votos: meta, contatos, liderancas: contatos && cpl ? Math.ceil(contatos / cpl) : null } : null };
  }

  /* ---------- planilhas ---------- */
  const PLANILHAS_CAMPANHA = ['pessoas', 'numeros', 'liderancas', 'links', 'gastos', 'equipe', 'historico'];

  const f = {
    /* ---------- equipe e perfis ---------- */
    equipe_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total');
      return B().membros.filter((m) => noEscopo(m, c)).sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em))).map(membroJson);
    },
    equipe_incluir({ p_acesso, p_nome, p_email, p_perfil, p_regiao = null, p_pessoa = null }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const pf = perfil(p_perfil);
      if (!pf || !noEscopo(pf, c)) erro('perfil_de_outro_lugar');
      const g = garantirConta(p_nome, p_email);
      if (B().membros.some((m) => m.conta === g.conta.email && noEscopo(m, c))) erro('ja_na_equipe', 'Esta conta já está na equipe.');
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: c.campanha_id || null, organizacao_id: c.organizacao_id || null, perfil_id: pf.id,
        regiao_id: p_regiao || null, pessoa_id: p_pessoa || null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      auditar(c, 'equipe_incluir', 'membro', m.id, { perfil: pf.id, conta_nova: !!g.senha });
      return JSON.parse(JSON.stringify({ acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined }));
    },
    equipe_senha_nova({ p_acesso, p_membro }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const m = B().membros.find((x) => x.id === p_membro && noEscopo(x, c));
      if (!m) erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
      if (m.conta === c.conta.email) erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
      if (admin(m.conta) || B().membros.some((x) => x.conta === m.conta && x.ativo !== false && x.id !== m.id)) erro('conta_em_outro_lugar');
      const co = conta(m.conta);
      co.senha_inicial = senhaInicial(); co.trocar_senha = true;
      S.esquecerSenha(co.email);
      auditar(c, 'senha_nova', 'conta', co.email, {});
      return { conta: co.email, senha_inicial: co.senha_inicial };
    },
    equipe_mudar({ p_acesso, p_membro, p_dados = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const m = B().membros.find((x) => x.id === p_membro && noEscopo(x, c));
      if (!m) erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
      if (m.conta === c.conta.email) erro('nao_pode_a_si', 'Você não muda o próprio acesso. Peça a outra pessoa com Acesso total.');
      if ('perfil' in p_dados) { const pf = perfil(p_dados.perfil); if (!pf || !noEscopo(pf, c)) erro('perfil_de_outro_lugar'); m.perfil_id = pf.id; }
      if ('regiao' in p_dados) m.regiao_id = p_dados.regiao || null;
      if ('pessoa' in p_dados) m.pessoa_id = p_dados.pessoa || null;
      if ('ativo' in p_dados) m.ativo = !!p_dados.ativo;
      auditar(c, 'equipe_mudar', 'membro', m.id, p_dados);
      return null;
    },
    perfil_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total');
      return B().perfis.filter((p) => noEscopo(p, c)).sort((a, b) => (b.fixo - a.fixo) || a.nome.localeCompare(b.nome, 'pt-BR')).map(perfilJson);
    },
    perfil_criar({ p_acesso, p_dados = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const nome = String(p_dados.nome || '').trim();
      if (nome.length < 2 || nome.length > 60) erro('dados_invalidos', 'O nome do perfil tem de 2 a 60 caracteres.');
      const id = novoId('pf');
      B().perfis.push({ id, campanha_id: c.campanha_id || null, organizacao_id: c.organizacao_id || null, nome, tipo: 'personalizado', fixo: false,
        destinos: p_dados.destinos || [], ver_dados_pessoais: !!p_dados.ver_dados_pessoais, editar: !!p_dados.editar, financeiro: !!p_dados.financeiro,
        so_propria_rede: !!p_dados.so_propria_rede, preso_a_regiao: !!p_dados.preso_a_regiao });
      auditar(c, 'perfil_criar', 'perfil', id, p_dados);
      return id;
    },
    perfil_mudar({ p_acesso, p_perfil, p_dados = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const pf = perfil(p_perfil);
      if (!pf || !noEscopo(pf, c)) erro('fora_do_escopo', 'Este perfil não é da campanha.');
      if (pf.fixo) erro('perfil_fixo', 'Os perfis fixos não mudam. Crie um perfil novo.');
      for (const k of ['nome', 'destinos', 'ver_dados_pessoais', 'editar', 'financeiro', 'so_propria_rede', 'preso_a_regiao']) if (k in p_dados) pf[k] = p_dados[k];
      auditar(c, 'perfil_mudar', 'perfil', pf.id, p_dados);
      return null;
    },

    /* ---------- gastos ---------- */
    gasto_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c);
      return B().gastos.filter((g) => g.campanha_id === c.campanha_id).sort((a, b) => b.criado_em.localeCompare(a.criado_em)).map(gastoJson);
    },
    gasto_incluir({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c); exigir(c, 'editar');
      if (!TIPOS_GASTO.some((t) => t[0] === d.tipo_gasto)) erro('tipo_gasto_invalido');
      const v = d.tipo_gasto === 'apoio' && !d.valor_combinado ? 0 : d.valor_combinado;
      if (!(v === 0 || valorOk(v))) erro('dados_invalidos', 'Informe o valor combinado em reais.');
      if (d.pessoa) S.escopo(c, d.pessoa);
      const g = { id: novoId('g'), campanha_id: c.campanha_id, tipo_gasto: d.tipo_gasto, pessoa_id: d.pessoa || null, valor_combinado: v, contrato_arquivo: d.contrato_arquivo || null,
        lancado_spce: !!d.lancado_spce, registrado_por: c.conta.email, aprovado_por: null, aprovado_em: null, criado_em: agoraIso(), pagamentos: [] };
      B().gastos.push(g);
      auditar(c, 'gasto_incluir', 'gasto', g.id, d);
      return g.id;
    },
    gasto_mudar({ p_acesso, p_gasto, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c); exigir(c, 'editar');
      const g = gastoDa(c, p_gasto);
      if (g.aprovado_em) erro('gasto_ja_aprovado', 'Gasto aprovado não muda.');
      if ('tipo_gasto' in d) { if (!TIPOS_GASTO.some((t) => t[0] === d.tipo_gasto)) erro('tipo_gasto_invalido'); g.tipo_gasto = d.tipo_gasto; }
      if ('valor_combinado' in d) {
        if (!valorOk(d.valor_combinado)) erro('dados_invalidos', 'Informe o valor combinado em reais.');
        if (d.valor_combinado < g.pagamentos.reduce((s, p) => s + p.valor, 0)) erro('pagamento_acima_do_combinado');
        g.valor_combinado = d.valor_combinado;
      }
      auditar(c, 'gasto_mudar', 'gasto', g.id, d);
      return null;
    },
    pagamento_incluir({ p_acesso, p_gasto, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c); exigir(c, 'editar');
      const g = gastoDa(c, p_gasto);
      if (!FORMAS_PAGAMENTO.some((x) => x[0] === d.forma)) erro('forma_invalida', 'Escolha a forma de pagamento na lista.');
      if (!valorOk(d.valor) || !/^\d{4}-\d{2}-\d{2}$/.test(d.data || '')) erro('dados_invalidos', 'Informe a data e o valor do pagamento.');
      if (g.pagamentos.reduce((s, p) => s + p.valor, 0) + d.valor > g.valor_combinado + 1e-9) erro('pagamento_acima_do_combinado');
      const p = { id: novoId('pg'), data: d.data, valor: d.valor, forma: d.forma, comprovante_arquivo: d.comprovante_arquivo || null };
      g.pagamentos.push(p);
      auditar(c, 'pagamento_incluir', 'gasto', g.id, d);
      return p.id;
    },
    gasto_aprovar({ p_acesso, p_gasto }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c); exigir(c, 'editar');
      const g = gastoDa(c, p_gasto);
      if (g.registrado_por === c.conta.email) erro('quem_registra_nao_aprova');
      if (g.aprovado_em) erro('gasto_ja_aprovado');
      g.aprovado_por = c.conta.email; g.aprovado_em = agoraIso();
      auditar(c, 'gasto_aprovar', 'gasto', g.id, {});
      return null;
    },

    /* ---------- simular votos ---------- */
    aliado_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total');
      return B().aliados.filter((a) => a.campanha_id === c.campanha_id).map(({ campanha_id, ...a }) => a);
    },
    aliado_gravar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const nome = String(d.nome || '').trim();
      if (nome.length < 2 || !(d.base >= 0) || !TAXA[d.forca]) erro('dados_invalidos', 'Informe o nome, a base de votos e a força do aliado.');
      let a = d.id && B().aliados.find((x) => x.id === d.id && x.campanha_id === c.campanha_id);
      if (d.id && !a) erro('fora_do_escopo');
      if (!a) { a = { id: novoId('al'), campanha_id: c.campanha_id }; B().aliados.push(a); }
      Object.assign(a, { nome, base: Math.floor(d.base), forca: d.forca });
      auditar(c, 'aliado_gravar', 'aliado', a.id, { nome });
      return a.id;
    },
    aliado_tirar({ p_acesso, p_aliado }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const i = B().aliados.findIndex((x) => x.id === p_aliado && x.campanha_id === c.campanha_id);
      if (i < 0) erro('fora_do_escopo');
      B().aliados.splice(i, 1);
      auditar(c, 'aliado_tirar', 'aliado', p_aliado, {});
      return null;
    },
    cenario_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total');
      return B().cenarios.filter((x) => x.campanha_id === c.campanha_id).map(({ campanha_id, ...x }) => structuredClone(x));
    },
    cenario_gravar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const nome = String(d.nome || '').trim();
      if (nome.length < 2) erro('dados_invalidos', 'Dê um nome ao cenário.');
      let x = d.id && B().cenarios.find((y) => y.id === d.id && y.campanha_id === c.campanha_id);
      if (d.id && !x) erro('fora_do_escopo');
      if (!x) { x = { id: novoId('cn'), campanha_id: c.campanha_id }; B().cenarios.push(x); }
      Object.assign(x, { nome, vagas: Math.floor(+d.vagas || 0), partidos: (d.partidos || []).map((p) => ({ nome: String(p.nome || '').trim(), votos: Math.floor(+p.votos || 0) })),
        meu_partido: d.meu_partido || null, votos_por_contato: +d.votos_por_contato || null, contatos_por_lideranca: +d.contatos_por_lideranca || null, meta_votos: Math.floor(+d.meta_votos || 0) || null });
      auditar(c, 'cenario_gravar', 'cenario', x.id, { nome });
      return x.id;
    },
    cenario_tirar({ p_acesso, p_cenario }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const i = B().cenarios.findIndex((x) => x.id === p_cenario && x.campanha_id === c.campanha_id);
      if (i < 0) erro('fora_do_escopo');
      B().cenarios.splice(i, 1);
      auditar(c, 'cenario_tirar', 'cenario', p_cenario, {});
      return null;
    },
    cenario_calcular({ p_acesso, p_dados = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total');
      return calcular(c.campanha_id, p_dados);
    },

    /* ---------- ajustes e metas ---------- */
    campanha_abrir({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total');
      const ca = S.camp(c.campanha_id);
      const frente = S.frenteDa(c.campanha_id);
      return JSON.parse(JSON.stringify({ campanha_id: ca.id, nome: ca.nome, nome_urna: ca.nome_urna, cargo: ca.cargo, ufs: ca.ufs, municipio: S.munNome(ca.municipio_cod),
        numero: frente ? undefined : ca.numero, partido: frente || !ca.partido_sigla ? undefined : { sigla: ca.partido_sigla },
        slug: ca.slug, situacao: ca.situacao, campos_cadastro: ca.campos_cadastro, texto_convite: ca.texto_convite || null,
        meta: { pessoas: ca.meta_pessoas, ate: ca.meta_ate || null }, organizacoes: B().vinculos.filter((v) => v.campanha_id === ca.id).map((v) => ({ nome: S.org(v.organizacao_id).nome, desde: v.desde })) }));
    },
    campanha_ajustar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const ca = S.camp(c.campanha_id);
      for (const k of Object.keys(d)) if (!['nome_urna', 'campos_cadastro', 'texto_convite', 'situacao'].includes(k)) erro('campo_nao_editavel', 'Partido, cargo, estado e número mudam só pela organização ou pela plataforma.');
      if ('nome_urna' in d) { const n = String(d.nome_urna || '').trim(); if (n.length < 2 || n.length > 60) erro('dados_invalidos', 'O nome de exibição tem de 2 a 60 caracteres.'); ca.nome_urna = n; }
      if ('texto_convite' in d) { const t = String(d.texto_convite || '').trim(); if (t.length > 140) erro('texto_longo', 'O texto do convite tem até 140 caracteres.'); if (/[<>]/.test(t)) erro('texto_invalido', 'Use só texto simples.'); ca.texto_convite = t || null; }
      if ('campos_cadastro' in d) { const ok = ['email', 'cpf', 'nascimento', 'segmento', 'endereco', 'redes']; if (!Array.isArray(d.campos_cadastro) || d.campos_cadastro.some((x) => !ok.includes(x))) erro('campos_invalidos', 'Escolha os campos na lista.'); ca.campos_cadastro = d.campos_cadastro; }
      if ('situacao' in d) { if (!['ativa', 'suspensa'].includes(d.situacao)) erro('situacao_invalida', 'Escolha a situação: ativa ou suspensa.'); ca.situacao = d.situacao; }
      auditar(c, 'campanha_ajustar', 'campanha', ca.id, d);
      return f.campanha_abrir({ p_acesso }, token);
    },
    meta_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha');
      const ca = S.camp(c.campanha_id);
      const filtroDe = (m) => ({ regiao: { regiao: m.alvo_id }, municipio: { municipio: m.alvo_id }, pessoa: { sub_rede_de: m.alvo_id } })[m.alvo_tipo] || {};
      const nomeDe = (m) => ({ regiao: () => B().regioes.find((r) => r.id === m.alvo_id)?.nome, municipio: () => `${S.munNome(m.alvo_id)} (${S.MUN.get(m.alvo_id)?.uf})`, pessoa: () => (c.ver ? S.B.porId.get(m.alvo_id)?.nome : null) })[m.alvo_tipo]();
      const linhas = ca.meta_pessoas ? [{ id: ca.id, alvo_tipo: 'campanha', alvo_id: null, alvo_nome: ca.nome_urna, pessoas: ca.meta_pessoas, ate: ca.meta_ate || null,
        atual: S.valor(ca.id, c.raiz, c.eu, 'rede_total'), filtro: {} }] : [];
      const ordem = { regiao: 1, municipio: 2, pessoa: 3 };
      return linhas.concat(B().metas.filter((m) => m.campanha_id === c.campanha_id).sort((a, b) => ordem[a.alvo_tipo] - ordem[b.alvo_tipo])
        .map((m) => ({ id: m.id, alvo_tipo: m.alvo_tipo, alvo_id: m.alvo_id, alvo_nome: nomeDe(m), pessoas: m.pessoas, ate: m.ate, atual: S.valor(ca.id, c.raiz, c.eu, 'rede_total', filtroDe(m)), filtro: filtroDe(m) })));
    },
    meta_gravar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      if (!['campanha', 'regiao', 'municipio', 'pessoa'].includes(d.alvo_tipo)) erro('alvo_invalido', 'Escolha o alvo da meta: campanha, região, município ou pessoa.');
      if (!Number.isInteger(d.pessoas) || d.pessoas < 1 || (d.ate && !/^\d{4}-\d{2}-\d{2}$/.test(d.ate))) erro('meta_invalida', 'Informe a meta em pessoas (número inteiro maior que 0) e a data no formato AAAA-MM-DD.');
      const ca = S.camp(c.campanha_id);
      if (d.alvo_tipo === 'campanha') { ca.meta_pessoas = d.pessoas; ca.meta_ate = d.ate || null; auditar(c, 'meta_gravar', 'campanha', ca.id, d); return { meta: ca.id, ...d }; }
      if (d.alvo_tipo === 'regiao' && !B().regioes.some((r) => r.id === d.alvo_id && r.campanha_id === ca.id)) erro('alvo_invalido', 'Esta região não é da campanha.');
      if (d.alvo_tipo === 'municipio' && (!S.MUN.has(d.alvo_id) || !ca.ufs.includes(S.MUN.get(d.alvo_id).uf))) erro('alvo_invalido', 'Este município não existe ou fica fora da área da candidatura.');
      if (d.alvo_tipo === 'pessoa') S.escopo(c, d.alvo_id);
      let m = B().metas.find((x) => x.campanha_id === ca.id && x.alvo_tipo === d.alvo_tipo && x.alvo_id === d.alvo_id);
      if (!m) { m = { id: novoId('mt'), campanha_id: ca.id, alvo_tipo: d.alvo_tipo, alvo_id: d.alvo_id }; B().metas.push(m); }
      Object.assign(m, { pessoas: d.pessoas, ate: d.ate || null });
      auditar(c, 'meta_gravar', 'meta', m.id, d);
      return { meta: m.id, alvo_tipo: m.alvo_tipo, alvo_id: m.alvo_id, pessoas: m.pessoas, ate: m.ate };
    },
    meta_tirar({ p_acesso, p_meta }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const i = B().metas.findIndex((x) => x.id === p_meta && x.campanha_id === c.campanha_id);
      if (i < 0) erro('meta_nao_existe', 'Esta meta não existe.');
      B().metas.splice(i, 1);
      auditar(c, 'meta_tirar', 'meta', p_meta, {});
      return { meta: p_meta };
    },

    /* ---------- planilhas e histórico ---------- */
    planilha({ p_acesso, p_qual, p_filtro = {} }, token) {
      const c = contexto(token, p_acesso);
      let linhas;
      if (c.organizacao_id) {
        if (p_qual === 'numeros') linhas = S.organizacaoResumo(p_acesso, token).candidaturas.flatMap((x) => x.numeros.map((n) => ({ candidatura: x.apresentacao.nome_urna, cargo: x.apresentacao.cargo, chave: n.chave, rotulo: n.rotulo, medida: n.medida, valor: n.valor })));
        else if (p_qual === 'pessoas') {
          if (!B().vinculos.some((v) => v.organizacao_id === c.organizacao_id && v.campanha_id === p_filtro.campanha)) erro('fora_do_escopo');
          if (!c.ver) erro('sem_permissao', 'Seu perfil não vê dados pessoais.');
          linhas = S.pessoasDe(p_filtro.campanha, null, null, { ...p_filtro, campanha: undefined }, true);
        } else erro('planilha_invalida', 'A organização baixa números ou pessoas.');
      } else {
        if (!PLANILHAS_CAMPANHA.includes(p_qual)) erro('planilha_invalida', 'Escolha a planilha na lista.');
        if (['equipe', 'historico'].includes(p_qual)) exigir(c, 'acesso_total');
        if (p_qual === 'gastos' && !c.financeiro) erro('sem_permissao', 'Seu perfil não vê gastos.');
        linhas = {
          pessoas: () => S.pessoasDe(c.campanha_id, c.raiz, c.eu, p_filtro, c.ver),
          numeros: () => S.numerosDe(c),
          liderancas: () => S.pessoasDe(c.campanha_id, c.raiz, c.eu, { ...p_filtro, chave: 'liderancas' }, c.ver),
          links: () => S.chamar('link_listar', { p_acesso }, token).map(({ dias, filtro, ...l }) => l),
          gastos: () => f.gasto_listar({ p_acesso }, token).map(({ pagamentos, ...g }) => ({ ...g, saldo: g.valor_combinado - g.pago })),
          equipe: () => f.equipe_listar({ p_acesso }, token),
          historico: () => f.historico_listar({ p_acesso, p_pagina: 1, p_filtro: {} }, token, 100000).linhas,
        }[p_qual]();
      }
      auditar(c, 'planilha', 'planilha', p_qual, { filtro: p_filtro, linhas: linhas.length });
      return { qual: p_qual, linhas };
    },
    historico_listar({ p_acesso, p_filtro = {}, p_pagina = 1 }, token, porPagina = 50) {
      const c = contexto(token, p_acesso); exigir(c, 'acesso_total');
      const h = B().auditoria.filter((a) => ((c.campanha_id && a.campanha_id === c.campanha_id) || (c.organizacao_id && a.organizacao_id === c.organizacao_id))
        && (!p_filtro.acao || a.acao === p_filtro.acao) && (!p_filtro.alvo_tipo || a.alvo_tipo === p_filtro.alvo_tipo)
        && (!p_filtro.desde || a.quando.slice(0, 10) >= p_filtro.desde) && (!p_filtro.ate || a.quando.slice(0, 10) <= p_filtro.ate))
        .sort((x, y) => new Date(y.quando) - new Date(x.quando));
      const pg = Math.max(1, p_pagina || 1);
      return { total: h.length, pagina: pg, por_pagina: porPagina,
        linhas: h.slice((pg - 1) * porPagina, pg * porPagina).map((a) => ({ quando: a.quando, quem: a.conta, acao: a.acao, alvo_tipo: a.alvo_tipo, alvo_id: a.alvo_id, detalhe: structuredClone(a.detalhe) })) };
    },

    /* ---------- organização ---------- */
    organizacao_ajustar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'organizacao'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const o = S.org(c.organizacao_id);
      if (o.tipo === 'partido' && d.exibicao && d.exibicao !== 'marca') erro('partido_exibe_marca');
      if (d.exibicao && !['marca', 'responsavel', 'nada'].includes(d.exibicao)) erro('exibicao_invalida');
      if (d.exibicao === 'responsavel' && !String(d.responsavel_nome ?? o.responsavel_nome ?? '').trim()) erro('dados_invalidos', 'Informe o nome do responsável.');
      for (const k of ['exibicao', 'marca_nome', 'marca_logo', 'responsavel_nome']) if (k in d) o[k] = typeof d[k] === 'string' ? d[k].trim() || null : d[k];
      auditar(c, 'organizacao_ajustar', 'organizacao', o.id, d);
      return S.apresentacao(o.id, null);
    },
    organizacao_campanha_incluir({ p_acesso, p_slug_organizacao }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const l = S.linkDe(String(p_slug_organizacao || '').trim().toLowerCase());
      if (!l || l.tipo !== 'candidatura' || !l.ativo) erro('slug_nao_existe', 'Este convite de organização não existe ou foi desativado.');
      const o = S.org(l.organizacao_id);
      const ca = S.camp(c.campanha_id);
      if (o.tipo === 'partido') {
        if (B().vinculos.some((v) => v.campanha_id === ca.id && v.organizacao_id !== o.id && S.org(v.organizacao_id).tipo === 'partido')) erro('campanha_ja_tem_partido');
        if (ca.partido_sigla && ca.partido_sigla !== o.partido_sigla) erro('partido_diferente');
      }
      if (!B().vinculos.some((v) => v.campanha_id === ca.id && v.organizacao_id === o.id)) B().vinculos.push({ organizacao_id: o.id, campanha_id: ca.id, desde: agoraIso() });
      auditar(c, 'organizacao_campanha_incluir', 'organizacao', o.id, {});
      return { organizacao: o.nome, campanha_id: ca.id };
    },
    organizacao_candidatura_criar({ p_acesso, p_dados: d = {}, p_admin_nome, p_admin_email }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'organizacao'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const o = S.org(c.organizacao_id);
      const s = normSlug(d.slug || '');
      if (s.erro) erro(/reservado/.test(s.erro) ? 'slug_reservado' : 'slug_invalido');
      if (S.linkDe(s.valor) || B().campanhas.some((x) => x.slug === s.valor)) erro('slug_em_uso');
      const cargo = CARGOS.find((x) => x[0] === d.cargo);
      if (!String(d.nome || '').trim() || !String(d.nome_urna || '').trim() || !cargo || !(d.ufs || []).length) erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
      if (cargo[2] === 'municipio' && !d.municipio) erro('campanha_sem_municipio');
      const id = novoId('c');
      const partido = o.partido_sigla || (d.partido_sigla ? String(d.partido_sigla).toUpperCase() : null);
      if (partido && !PARTIDOS.some((p) => p[0] === partido) && !(partido in B().partidos)) erro('partido_invalido');
      const g = garantirConta(p_admin_nome, p_admin_email);
      B().campanhas.push({ id, nome: d.nome.trim(), nome_urna: d.nome_urna.trim(), cargo: cargo[1], numero: d.numero || null, partido_sigla: partido, ufs: d.ufs,
        municipio_cod: d.municipio || null, meta_pessoas: d.meta_pessoas || null, slug: s.valor, campos_cadastro: d.campos_cadastro || [], situacao: 'ativa' });
      B().vinculos.push({ organizacao_id: o.id, campanha_id: id, desde: agoraIso() });
      const pf = { ...B().perfis.find((p) => p.campanha_id === 'c-renata' && p.tipo === 'acesso_total'), id: novoId('pf'), campanha_id: id };
      B().perfis.push(pf, { ...B().perfis.find((p) => p.campanha_id === 'c-renata' && p.tipo === 'lideranca'), id: novoId('pf'), campanha_id: id });
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: id, organizacao_id: null, perfil_id: pf.id, pessoa_id: null, regiao_id: null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      auditar(c, 'organizacao_candidatura_criar', 'campanha', id, { nome_urna: d.nome_urna, cargo: cargo[0], conta_nova: !!g.senha });
      return JSON.parse(JSON.stringify({ campanha_id: id, slug: s.valor, acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined }));
    },

    /* ---------- plataforma ---------- */
    plataforma_resumo(_, token) {
      exigirPlataforma(token);
      const json = (ca, desde) => ({ campanha_id: ca.id, nome_urna: ca.nome_urna, cargo: ca.cargo, slug: ca.slug, situacao: ca.situacao,
        numeros: S.numerosOrg(ca.id), ...(desde ? { desde } : {}) });
      return {
        organizacoes: B().organizacoes.map((o) => ({ organizacao_id: o.id, tipo: o.tipo, nome: o.nome, slug: o.slug, ativo: o.ativo !== false,
          candidaturas: B().vinculos.filter((v) => v.organizacao_id === o.id).map((v) => json(S.camp(v.campanha_id), v.desde)) })),
        avulsas: B().campanhas.filter((ca) => !B().vinculos.some((v) => v.campanha_id === ca.id)).map((ca) => json(ca)),
      };
    },
    plataforma_organizacao_criar({ p_dados: d = {}, p_admin_nome, p_admin_email }, token) {
      const pc = exigirPlataforma(token);
      if (!['partido', 'frente'].includes(d.tipo)) erro('tipo_invalido', 'Escolha o tipo: Partido ou Frente.');
      const nome = String(d.nome || '').trim();
      if (nome.length < 3 || nome.length > 80) erro('dados_invalidos', 'Confira os dados: nome, partido do Partido, exibição e nome do responsável.');
      if (d.tipo === 'partido' && !PARTIDOS.some((p) => p[0] === d.partido_sigla)) erro('partido_invalido');
      const s = normSlug(d.slug || '');
      if (s.erro) erro(/reservado/.test(s.erro) ? 'slug_reservado' : 'slug_invalido');
      if (S.linkDe(s.valor)) erro('slug_em_uso');
      const g = garantirConta(p_admin_nome, p_admin_email);
      const id = novoId('o');
      B().organizacoes.push({ id, tipo: d.tipo, nome, partido_sigla: d.tipo === 'partido' ? d.partido_sigla : null, exibicao: d.tipo === 'partido' ? 'marca' : (d.exibicao || 'marca'),
        marca_nome: d.marca_nome || nome, responsavel_nome: d.responsavel_nome || null, slug: s.valor, ativo: true });
      B().links.push({ slug: s.valor, campanha_id: null, organizacao_id: id, dono_pessoa: null, tipo: 'candidatura', rotulo: 'Convite de candidatura', perfil: null, validade: null, ativo: true, criado_em: agoraIso() });
      const pf = { id: novoId('pf'), organizacao_id: id, nome: 'Acesso total', tipo: 'acesso_total', fixo: true, ver_dados_pessoais: true, editar: true, financeiro: true, so_propria_rede: false, preso_a_regiao: false,
        destinos: d.tipo === 'frente' ? ['candidaturas', 'convites', 'acessos', 'marca', 'historico'] : ['candidaturas', 'convites', 'acessos', 'historico'] };
      B().perfis.push(pf, { ...pf, id: novoId('pf'), nome: 'Organização (só números)', tipo: 'organizacao', ver_dados_pessoais: false, editar: false, financeiro: false, destinos: ['candidaturas'] });
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: null, organizacao_id: id, perfil_id: pf.id, pessoa_id: null, regiao_id: null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      auditar({ conta: pc.conta }, 'plataforma_organizacao_criar', 'conta', g.conta.email, { tipo: d.tipo, nome, conta_nova: !!g.senha }, { organizacao_id: id });
      return JSON.parse(JSON.stringify({ organizacao_id: id, slug: s.valor, acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined }));
    },
    plataforma_organizacao_mudar({ p_organizacao, p_dados: d = {} }, token) {
      const pc = exigirPlataforma(token);
      const o = S.org(p_organizacao);
      if (!o) erro('organizacao_nao_existe');
      if ('nome' in d) { const n = String(d.nome || '').trim(); if (n.length < 3 || n.length > 80) erro('dados_invalidos', 'Confira o nome (de 3 a 80 caracteres) e a situação.'); o.nome = n; }
      if ('ativo' in d) o.ativo = !!d.ativo;
      auditar({ conta: pc.conta }, 'plataforma_organizacao_mudar', 'organizacao', o.id, d, { organizacao_id: o.id });
      return { organizacao_id: o.id, nome: o.nome, ativo: o.ativo !== false };
    },
    plataforma_candidatura_mudar({ p_campanha, p_dados: d = {} }, token) {
      const pc = exigirPlataforma(token);
      const ca = S.camp(p_campanha);
      if (!ca) erro('campanha_nao_existe');
      if ('situacao' in d && !['ativa', 'suspensa', 'encerrada'].includes(d.situacao)) erro('dados_invalidos', 'Confira o nome, o nome de urna e a situação: ativa, suspensa ou encerrada.');
      for (const k of ['nome', 'nome_urna', 'situacao']) if (k in d) ca[k] = d[k];
      auditar({ conta: pc.conta }, 'plataforma_candidatura_mudar', 'campanha', ca.id, d, { campanha_id: ca.id });
      return { campanha_id: ca.id, nome_urna: ca.nome_urna, situacao: ca.situacao };
    },
    plataforma_acessos({ p_alvo = null }, token) {
      exigirPlataforma(token);
      if (!p_alvo) return B().admins.map((a) => ({ conta: a.conta, nome: conta(a.conta).nome, email: a.conta, ativo: a.ativo, desde: a.desde })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      if (!S.org(p_alvo) && !S.camp(p_alvo)) erro('alvo_nao_existe');
      return B().membros.filter((m) => m.organizacao_id === p_alvo || m.campanha_id === p_alvo).map((m) => {
        const pf = perfil(m.perfil_id), co = conta(m.conta);
        return { acesso: m.id, conta: co.email, nome: co.nome, email: co.email, perfil_id: pf.id, perfil: pf.nome, perfil_tipo: pf.tipo, ativo: m.ativo !== false, conta_ativa: true, criado_em: m.criado_em || null };
      });
    },
    plataforma_acesso_incluir({ p_alvo, p_nome, p_email, p_perfil }, token) {
      const pc = exigirPlataforma(token);
      const pf = perfil(p_perfil);
      if (!pf || (pf.organizacao_id !== p_alvo && pf.campanha_id !== p_alvo)) erro('perfil_de_outro_lugar');
      const g = garantirConta(p_nome, p_email);
      if (B().membros.some((m) => m.conta === g.conta.email && (m.organizacao_id === p_alvo || m.campanha_id === p_alvo))) erro('ja_na_equipe', 'Esta conta já tem acesso aqui.');
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: pf.campanha_id || null, organizacao_id: pf.organizacao_id || null, perfil_id: pf.id, pessoa_id: null, regiao_id: null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      auditar({ conta: pc.conta }, 'plataforma_acesso_incluir', 'conta', g.conta.email, { acesso: m.id, perfil: pf.id, conta_nova: !!g.senha }, { campanha_id: m.campanha_id, organizacao_id: m.organizacao_id });
      return JSON.parse(JSON.stringify({ acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined }));
    },
    plataforma_acesso_tirar({ p_membro }, token) {
      const pc = exigirPlataforma(token);
      const m = B().membros.find((x) => x.id === p_membro);
      if (!m) erro('acesso_nao_existe');
      m.ativo = false;
      auditar({ conta: pc.conta }, 'plataforma_acesso_tirar', 'conta', m.conta, { acesso: m.id }, { campanha_id: m.campanha_id, organizacao_id: m.organizacao_id });
      return { acesso: m.id, ativo: false };
    },
    plataforma_senha_nova({ p_conta }, token) {
      const pc = exigirPlataforma(token);
      const co = conta(p_conta);
      if (!co) erro('conta_nao_existe');
      if (co.email === pc.conta.email) erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
      co.senha_inicial = senhaInicial(); co.trocar_senha = true;
      S.esquecerSenha(co.email);
      auditar({ conta: pc.conta }, 'senha_nova', 'conta', co.email, {});
      return { conta: co.email, senha_inicial: co.senha_inicial };
    },
    plataforma_admin_incluir({ p_nome, p_email }, token) {
      const pc = exigirPlataforma(token);
      const g = garantirConta(p_nome, p_email);
      if (admin(g.conta.email)) erro('ja_administrador');
      const a = B().admins.find((x) => x.conta === g.conta.email);
      if (a) a.ativo = true; else B().admins.push({ conta: g.conta.email, desde: agoraIso(), ativo: true });
      auditar({ conta: pc.conta }, 'plataforma_admin_incluir', 'conta', g.conta.email, { conta_nova: !!g.senha });
      return JSON.parse(JSON.stringify({ conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined }));
    },
    plataforma_admin_tirar({ p_conta }, token) {
      const pc = exigirPlataforma(token);
      if (!admin(p_conta)) erro('nao_e_administrador');
      const n = B().admins.filter((a) => a.ativo).length;
      if (n <= 1) erro('ultimo_administrador');
      B().admins.find((a) => a.conta === p_conta).ativo = false;
      auditar({ conta: pc.conta }, 'plataforma_admin_tirar', 'conta', p_conta, {});
      return { conta: p_conta, administradores: n - 1 };
    },
    plataforma_historico({ p_filtro = {}, p_pagina = 1 }, token) {
      const pc = exigirPlataforma(token);
      for (const k of ['desde', 'ate']) if (p_filtro[k] && !/^\d{4}-\d{2}-\d{2}$/.test(p_filtro[k])) erro('filtro_invalido', 'Filtro inválido.');
      // detalhe só onde a conta também é membro (decisão D16 e TAREFA-A4, prova 4)
      const membroDe = (a) => B().membros.some((m) => m.conta === pc.conta.email && m.ativo !== false && ((a.campanha_id && m.campanha_id === a.campanha_id) || (a.organizacao_id && m.organizacao_id === a.organizacao_id)));
      const h = B().auditoria.filter((a) => (!p_filtro.acao || a.acao === p_filtro.acao) && (!p_filtro.alvo_tipo || a.alvo_tipo === p_filtro.alvo_tipo)
        && (!p_filtro.campanha || a.campanha_id === p_filtro.campanha) && (!p_filtro.organizacao || a.organizacao_id === p_filtro.organizacao)
        && (!p_filtro.desde || a.quando.slice(0, 10) >= p_filtro.desde) && (!p_filtro.ate || a.quando.slice(0, 10) <= p_filtro.ate))
        .sort((x, y) => new Date(y.quando) - new Date(x.quando)); // como o banco: do mais novo ao mais antigo
      const pg = Math.max(1, p_pagina || 1);
      return { total: h.length, pagina: pg, por_pagina: 50, linhas: h.slice((pg - 1) * 50, pg * 50).map((a) => JSON.parse(JSON.stringify({ quando: a.quando, quem: a.conta,
        campanha_id: a.campanha_id, organizacao_id: a.organizacao_id, acao: a.acao, alvo_tipo: a.alvo_tipo, completo: membroDe(a), alvo_id: membroDe(a) ? a.alvo_id : undefined, detalhe: membroDe(a) ? a.detalhe : undefined }))) };
    },
  };
  return f;
}
