/* web/js/exemplo/gestao.js
   Servidor de exemplo das telas de Mais, Organização e Plataforma: Equipe e perfis, Simular votos, Planilhas,
   Histórico, Ajustes e metas, organização (marca, candidatura nova, vínculo) e plataforma. Mesma entrada e mesma
   saída das funções do banco (contrato da versão 8). S traz a base e as regras de servidor.js.
   A senha inicial sai só na resposta de quem cria: nunca em lista, histórico nem planilha. */
import { CARGOS, PARTIDOS } from '../referencias.js';
import { LINK_DA_CAMPANHA, NOME_PERFIL, normEmail, normNome, normSlug, paraBusca } from '../regras.js';
import { fReais } from '../formato.js'; // @parte
import { eleicaoFaixa, eleicaoProxima } from './eleicao.js';
import { distribuirCadeiras, minimo, regraDe } from './cadeiras.js';

// @parte {
// as listas que o banco confere. Ficam aqui, e não em total/, para o exemplo não pedir o código de Gastos; onda-b9.test.mjs compara as 2
export const TIPOS_GASTO = [
  ['coordenacao', 'Coordenação de militância contratada (pessoal de campanha)'],
  ['mobilizacao', 'Mobilização de rua contratada (pessoal de campanha)'],
  ['espaco', 'Aluguel de espaço para comitê ou evento'],
  ['impulsionamento', 'Impulsionamento nas redes sociais'],
  ['transporte', 'Transporte e combustível para agenda'],
  ['material', 'Produção ou distribuição de material de campanha'],
  ['evento', 'Estrutura de evento (som, palco, alimentação)'],
  ['apoio', 'Apoio político sem valor (compromisso de agenda e indicação)'],
  ['outros', 'Outros gastos da campanha'],
];
export const FORMAS_PAGAMENTO = [['pix', 'Pix'], ['transferencia', 'Transferência'], ['boleto', 'Boleto'], ['cheque', 'Cheque'], ['especie', 'Dinheiro em espécie']];
// @parte }
const PALAVRAS = ['trigo', 'lagoa', 'serra', 'ponte', 'vento', 'folha', 'praia', 'pedra', 'campo', 'nuvem', 'farol', 'ribeira'];
let seq = 0;
const novoId = (p) => `${p}-${Date.now() % 100000}-${++seq}`;
const senhaInicial = () => `${PALAVRAS[seq % 12]}-${PALAVRAS[(seq * 5 + 3) % 12]}-${String(1000 + ((seq * 7919) % 9000))}`;

export function funcoesGestao(S) {
  const { erro, contexto, exigir, exigirArea, podeArea } = S;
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
  // perfil_cabe: quem não é Acesso total só dá e muda perfil com o mesmo ou menos
  const perfilCabe = (c, pf) => c.tipo === 'acesso_total' || !(pf.tipo === 'acesso_total' || (pf.ver_dados_pessoais && !c.ver) || (pf.editar && !c.editar)
    || pf.financeiro // @parte
    || (pf.destinos || []).some((d) => !c.destinos.includes(d) && !(d === 'minha_rede' && c.destinos.includes('pessoas'))));
  const exigirCabe = (c, pf) => { if (pf && !perfilCabe(c, pf)) erro('perfil_acima_do_seu'); };
// @parte {
  // só o Acesso total dá a permissão financeira, e ela não combina com área restrita (migração 68)
  function conferirFinanceiro(c, d, antes = {}) {
    if (c.tipo !== 'acesso_total') {
      if (d.destinos?.includes('gastos')) erro('perfil_telas_invalidas');
      if (d.financeiro) erro('perfil_acima_do_seu');
    }
    const novo = { ...antes, ...d };
    if (novo.financeiro && (novo.so_propria_rede || novo.preso_a_regiao)) erro('perfil_financeiro_restrito', 'Quem vê só uma parte da rede não vê gastos. Tire Gastos ou abra a rede inteira.');
  }
  const semGastos = (pf) => { if (!pf.financeiro) pf.destinos = pf.destinos.filter((d) => d !== 'gastos'); return pf; };
// @parte }
  const perfilVisto = (c, pf) => (S.perfilOculto(c, pf) ? { perfil_id: null, perfil: 'Outro perfil' } : { perfil_id: pf.id, perfil: pf.nome });
  const perfisDe = (c) => B().perfis.filter((p) => noEscopo(p, c) && !S.perfilOculto(c, p));
  S.exigirPerfilQueCabe = (c, id) => exigirCabe(c, perfil(id));
  // acesso_no_alcance: o perfil restrito vê o próprio acesso, os da região dele e os de quem está na área
  const alcanca = (m, c) => noEscopo(m, c) && (!c.preso || m.id === c.m.id || (!!c.perfil.preso_a_regiao && !!c.m.regiao_id && m.regiao_id === c.m.regiao_id) || (!!m.pessoa_id && S.naArea(c.area, S.B.porId.get(m.pessoa_id))));
  const membroJson = (m, c) => {
    const { ver, area } = c;
    const co = conta(m.conta) || {};
    const pf = perfil(m.perfil_id) || {}, pessoa = m.pessoa_id && S.naArea(area, S.B.porId.get(m.pessoa_id)) ? S.B.porId.get(m.pessoa_id) : null;
    return JSON.parse(JSON.stringify({ id: m.id, conta: ver ? m.conta : undefined, nome: ver ? S.nomeMostrar(co) : undefined, nome_completo: ver ? co.nome : undefined, email: ver ? co.email : undefined, ...(pf.id ? perfilVisto(c, pf) : {}),
      regiao_id: m.regiao_id || null, pessoa_id: pessoa?.id ?? null, pessoa: !ver ? undefined : pessoa ? S.nomeMostrar(pessoa) : null,
      ativo: m.ativo !== false, criado_em: m.criado_em || null }));
  };
  const perfilJson = (c, { campanha_id, organizacao_id, financeiro, ...p }) => (c.financeiro ? { ...p, financeiro } : semGastos({ ...p })); // @parte
  // @publico const perfilJson = (c, { campanha_id, organizacao_id, ...p }) => ({ ...p });

// @parte {
  /* ---------- gastos ---------- */
  const cent = (n) => Math.round(n * 100) / 100;
  const gastoJson = (g, ver = true) => ({ id: g.id, tipo_gasto: g.tipo_gasto, tipo_nome: (TIPOS_GASTO.find((t) => t[0] === g.tipo_gasto) || [])[1],
    pessoa_id: g.pessoa_id, pessoa: !ver ? undefined : g.pessoa_id ? S.nomeMostrar(S.B.porId.get(g.pessoa_id)) ?? null : null, valor_combinado: g.valor_combinado,
    pago: cent(g.pagamentos.reduce((s, p) => s + p.valor, 0)), saldo: cent(g.valor_combinado - g.pagamentos.reduce((s, p) => s + p.valor, 0)), contrato_arquivo: g.contrato_arquivo, lancado_spce: g.lancado_spce,
    registrado_por: g.registrado_por, aprovado_por: g.aprovado_por, aprovado_em: g.aprovado_em, criado_em: g.criado_em,
    pagamentos: g.pagamentos.map((p) => ({ ...p })) });
  const gastoDa = (c, id) => { const g = B().gastos.find((x) => x.id === id && x.campanha_id === c.campanha_id); if (!g) erro('fora_do_escopo', 'Este gasto não é da campanha.'); return g; };
  const exigirFinanceiro = (c) => { exigir(c, 'campanha'); if (!c.financeiro) erro('sem_permissao', 'Seu perfil não abre esta área. Peça a quem tem Acesso total.'); };
  const valorOk = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && Math.round(v * 100) === v * 100;
// @parte }

  /* ---------- simular votos: a conta do banco (cenario_conta e cenario_quociente, migrações 23 e 86), na mesma ordem e com os mesmos textos ---------- */
  const arred = (x) => Math.floor(x + 0.5); // Math.round do protótipo, como arredonda_js
  const invalido = (t) => erro('cenario_invalido', t);
  const inteiro = (v, min, t) => { if (typeof v !== 'number' || !Number.isFinite(v) || v !== Math.trunc(v) || v < min || v > 1e12) invalido(t); return v; };
  const numero = (v, min, max, padrao, t) => { if (v === undefined || v === null) return padrao; if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) invalido(t); return v; };
  const ehObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  // linhas com código IBGE: cada uma 1 vez, todas na lista de municípios
  function linhasMunicipio(lista, campos, minimo, vazio) {
    if (!Array.isArray(lista) || lista.length > 6000 || (minimo && !lista.length)) invalido(vazio);
    lista.forEach((e, i) => {
      const l = i + 1;
      if (!ehObjeto(e) || !S.MUN.has(e.cod)) invalido(`Município fora da lista na linha ${l}.`);
      for (const k of campos) inteiro(e[k], 0, `Os votos são número inteiro, 0 ou mais (linha ${l}).`);
      if (e.eleitores !== undefined && e.eleitores !== null) inteiro(e.eleitores, 1, `Eleitores é número inteiro, 1 ou mais (linha ${l}).`);
    });
    if (new Set(lista.map((e) => e.cod)).size !== lista.length) invalido('Cada município entra 1 vez só.');
  }
  const aliadosDa = (c) => B().aliados.filter((a) => a.campanha_id === c.campanha_id && !a.removido_em)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)) || String(a.id).localeCompare(String(b.id)));
  const aliadoJson = (a) => ({ id: a.id, nome: a.nome, cargo: a.cargo ?? null, municipio_cod: a.municipio_cod ?? null, municipio: a.municipio_cod ? S.munNome(a.municipio_cod) : null,
    uf: a.municipio_cod ? S.MUN.get(a.municipio_cod)?.uf ?? null : null, base: a.base, forca: a.forca, relacao: a.relacao, criado_em: a.criado_em });
  const porRegiao = (c, valorDe) => B().regioes.filter((r) => r.campanha_id === c.campanha_id && r.nivel === 0)
    .map((r) => ({ regiao_id: r.id, nome: r.nome, valor: valorDe(S.municipiosDaRegiao(r.id)) })).filter((x) => x.valor !== 0)
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome));

  const CAMPOS_OPCIONAIS = [['email', 'E-mail'], ['cpf', 'CPF'], ['nascimento', 'Declaração de 16 anos ou mais'], ['segmento', 'Área de atuação'], ['endereco', 'CEP'], ['redes', 'Redes sociais']];
  const cenariosDa = (c) => B().cenarios.filter((x) => x.campanha_id === c.campanha_id && !x.removido_em)
    .sort((a, b) => String(b.mudado_em || b.criado_em).localeCompare(String(a.mudado_em || a.criado_em)) || String(a.id).localeCompare(String(b.id)));
  const exigirSimular = (c, gravar) => {
    exigir(c, 'campanha');
    const destinos = c.via_organizacao ? S.destinosPelaOrganizacao(c.perfil, c.campanha_id) : c.perfil?.destinos;
    if (!(destinos || []).includes('simular')) erro('sem_permissao', 'Seu perfil não abre Simular votos.');
    if (gravar) exigir(c, 'editar');
  };

  function contaCenario(c, tipo, par = {}) {
    if (!ehObjeto(par)) invalido('As entradas do cenário vêm em formato inválido.');
    if (tipo === 'quociente') {
      const vagas = inteiro(par.vagas, 1, 'Informe as vagas em disputa: número inteiro, 1 ou mais.');
      if (!Array.isArray(par.listas) || !par.listas.length || par.listas.length > 60) invalido('Informe de 1 a 60 listas, cada uma com nome e votos.');
      const nomes = [], votos = [], candidatos = [];
      for (const e of par.listas) {
        const n = ehObjeto(e) ? String(e.nome ?? '').trim() : '';
        if (n.length < 1 || n.length > 80) invalido('Cada lista tem nome de 1 a 80 caracteres.');
        nomes.push(n);
        votos.push(inteiro(e.votos, 0, 'Os votos de cada lista são número inteiro, 0 ou mais.'));
        const dela = e.candidatos ?? [];
        if (!Array.isArray(dela) || dela.length > 200) invalido('Informe até 200 candidatos em cada lista, só com os votos.');
        const soma = dela.reduce((t, v) => t + inteiro(v, 0, 'Os votos de cada candidato são número inteiro, 0 ou mais.'), 0);
        if (soma > e.votos) invalido(`Os candidatos somam mais votos que a lista ${n}.`);
        candidatos.push(dela.length ? [...dela].sort((a, b) => b - a) : null);
      }
      const nossa = inteiro(par.nossa ?? 0, 0, 'Escolha a sua lista.');
      if (nossa >= votos.length) invalido('Escolha a sua lista.');
      if (!votos.some(Boolean)) invalido('A soma dos votos tem de ser maior que 0.');
      const r = regraDe(S.camp(c.campanha_id).eleicao_ano);
      const d = distribuirCadeiras(votos, vagas, candidatos, r), tot = d.cadeiras[nossa];
      // votos que faltam para a próxima cadeira: até 2 quocientes a mais, de quarto em quarto antes de fechar o número, como no banco
      const sobe = (x) => distribuirCadeiras(votos.map((v, i) => (i === nossa ? v + x : v)), vagas, candidatos, r).cadeiras[nossa] > tot;
      let falta = null, lo = 0;
      for (let k = 1, hi; k <= 8 && falta === null; k++) {
        hi = Math.floor((d.qe * k) / 4);
        if (sobe(hi)) { while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (sobe(m)) hi = m; else lo = m; } falta = hi; } else lo = hi;
      }
      const corte = minimo(d.qe, r.lista_sobras);
      return { tipo, vagas, validos: d.validos, quociente: d.qe, corte_sobras: corte, regra: { ...r }, minimo_quociente: minimo(d.qe, r.candidato_quociente), minimo_sobras: minimo(d.qe, r.candidato_sobras),
        nossa, nossa_cadeiras: tot, proxima_cadeira: tot + 1, falta_proxima: falta,
        listas: nomes.map((nome, k) => ({ nome, votos: votos[k], parte: (votos[k] / d.validos) * 100, quociente_partidario: d.qp[k], pelo_quociente: d.pelo_quociente[k], pelas_sobras: d.cadeiras[k] - d.pelo_quociente[k],
          na_fase_final: d.por_cadeira.filter((x) => x.lista === k && x.fase === 'final').length, cadeiras: d.cadeiras[k], candidatos_informados: !!candidatos[k], abaixo_80: votos[k] < corte })),
        por_cadeira: d.por_cadeira };
    }
    if (tipo === 'aliancas') {
      const txt = 'Informe as taxas de transferência de 0 a 100.';
      if ('taxas' in par && !ehObjeto(par.taxas)) invalido(txt);
      const t = par.taxas || {};
      const taxas = { forte: numero(t.forte, 0, 100, 25, txt), media: numero(t.media, 0, 100, 15, txt), fraca: numero(t.fraca, 0, 100, 5, txt) };
      const al = aliadosDa(c).map((a) => ({ ...aliadoJson(a), esperado: arred((a.base * taxas[a.forca]) / 100) }));
      return { tipo, taxas, total_esperado: al.reduce((s, a) => s + a.esperado, 0), aliados_fortes: al.filter((a) => a.forca === 'forte').length,
        base_somada: al.reduce((s, a) => s + a.base, 0), aliados: al.map(({ criado_em, ...a }) => a),
        por_regiao: porRegiao(c, (ms) => al.filter((a) => ms.has(a.municipio_cod)).reduce((s, a) => s + a.esperado, 0)) };
    }
    if (tipo === 'dobradinha') {
      const tx = numero(par.transferencia, 0, 100, 20, 'Informe a transferência de 0 a 100.');
      if ('parceiro' in par && (typeof par.parceiro !== 'string' || par.parceiro.length > 80)) invalido('O nome da candidatura parceira tem até 80 caracteres.');
      linhasMunicipio(par.municipios, ['nossos', 'parceiro'], true, 'Informe os votos de referência por município: código IBGE, nossos votos e votos do parceiro.');
      const sa = par.municipios.reduce((s, e) => s + e.nossos, 0), sb = par.municipios.reduce((s, e) => s + e.parceiro, 0);
      if (!sa || !sb) invalido('A soma dos nossos votos e a soma dos votos do parceiro têm de ser maiores que 0.');
      const x = par.municipios.map((e, i) => ({ ordem: i + 1, cod: e.cod, nome: S.munNome(e.cod), uf: S.MUN.get(e.cod).uf, nossos: e.nossos, parceiro: e.parceiro,
        eleitores: e.eleitores ?? null, g: Math.max(0, e.parceiro / sb - e.nossos / sa) * sb * (tx / 100) }));
      // correlação de Pearson dos votos por eleitor; sem o eleitorado de todos os municípios, nula
      let correlacao = null;
      if (x.every((m) => m.eleitores !== null)) {
        const xa = x.map((m) => m.nossos / m.eleitores), xb = x.map((m) => m.parceiro / m.eleitores), n = x.length;
        const media = (v) => v.reduce((s, y) => s + y, 0) / v.length;
        const dp = (v, m) => Math.sqrt(v.reduce((s, y) => s + (y - m) ** 2, 0) / (v.length - 1));
        const ma = media(xa), mb = media(xb), da = n > 1 ? dp(xa, ma) : 0, db = n > 1 ? dp(xb, mb) : 0;
        correlacao = n < 2 || !ma || !da || !db ? 0 : xa.reduce((s, a, i) => s + (a - ma) * (xb[i] - mb), 0) / ((n - 1) * da * db);
      }
      return { tipo, parceiro: par.parceiro ?? null, transferencia: tx, base_comum: x.reduce((s, m) => s + Math.min(m.nossos / sa, m.parceiro / sb), 0) * 100, correlacao,
        ganho: arred(x.reduce((s, m) => s + m.g, 0)),
        municipios_top: x.slice().sort((a, b) => b.g - a.g || a.ordem - b.ordem).slice(0, 10).map((m) => ({ cod: m.cod, nome: m.nome, uf: m.uf, nossos: m.nossos, parceiro: m.parceiro, ganho: arred(m.g) })),
        por_regiao: porRegiao(c, (ms) => arred(x.filter((m) => ms.has(m.cod)).reduce((s, m) => s + m.g, 0))) };
    }
    if (tipo === 'meta') {
      const votos = inteiro(par.votos, 1, 'Informe a meta de votos: número inteiro, 1 ou mais.');
      const vpc = numero(par.votos_por_contato, 0.5, 1000, 3, 'Votos por contato vai de 0,5 a 1.000.');
      const cpl = numero(par.contatos_por_lideranca, 1, 100000, 40, 'Contatos por liderança vai de 1 a 100.000.');
      const ok = par.referencia !== undefined && par.referencia !== null;
      if (ok) linhasMunicipio(par.referencia, ['votos'], false, 'Informe a votação de referência por município: código IBGE e votos.');
      const ref = ok ? par.referencia : [];
      const contatos = (f) => S.pessoasDe(c.campanha_id, c.area, c.eu, f, false).filter((p) => p.papel !== 'candidato').length;
      const r0 = B().regioes.filter((r) => r.campanha_id === c.campanha_id && r.nivel === 0).map((r) => {
        const ms = S.municipiosDaRegiao(r.id);
        return { r, ref: ref.filter((f) => ms.has(f.cod)).reduce((s, f) => s + f.votos, 0), cont: contatos({ regiao: r.id }), lid: S.valor(c.campanha_id, c.area, c.eu, 'liderancas', { regiao: r.id }) };
      });
      const soma = r0.reduce((s, x) => s + x.ref, 0) || 1;
      const por = r0.map(({ r, ref: rr, cont, lid }) => {
        const meta = ok ? arred((votos * rr) / soma) : null;
        const pc = meta === null ? null : Math.ceil(meta / vpc);
        return { regiao_id: r.id, nome: r.nome, meta, contatos_meta: pc, contatos_hoje: cont, falta: pc === null ? null : pc - cont,
          liderancas_meta: pc === null ? null : Math.ceil(pc / cpl), liderancas_hoje: lid, filtro: { regiao: r.id } };
      }).sort((a, b) => (a.falta === null) - (b.falta === null) || (b.falta ?? 0) - (a.falta ?? 0) || a.nome.localeCompare(b.nome));
      return { tipo, votos, votos_por_contato: vpc, contatos_por_lideranca: cpl, referencia_informada: ok, contatos_necessarios: Math.ceil(votos / vpc), contatos_hoje: contatos({}),
        liderancas_necessarias: Math.ceil(votos / vpc / cpl), liderancas_hoje: S.valor(c.campanha_id, c.area, c.eu, 'liderancas'), por_regiao: por };
    }
    return invalido('Escolha o tipo do cenário: quociente, aliancas, dobradinha ou meta.');
  }

  /* ---------- dados da candidatura (candidatura_gravar, migração 1802): a mesma regra para a organização e a plataforma ---------- */
  const CAMPOS_CANDIDATURA = ['partido_sigla', 'cargo', 'ufs', 'municipio', 'numero', 'eleicao_ano'];
  // o exemplo guarda o cargo pelo nome, às vezes no feminino ("Deputada Estadual"): compara sem a última vogal de cada palavra
  const raizCargo = (t) => String(t || '').toLowerCase().split(' ').map((w) => w.replace(/[ao]$/, '')).join(' ');
  const chaveCargo = (nome) => (CARGOS.find((x) => x[0] === nome || raizCargo(x[1]) === raizCargo(nome)) || [])[0] || null;
  const dadosDe = (ca, frente) => JSON.parse(JSON.stringify({ cargo: chaveCargo(ca.cargo), ufs: ca.ufs, municipio: ca.municipio_cod || undefined, eleicao_ano: ca.eleicao_ano,
    numero: frente ? undefined : ca.numero || undefined, partido_sigla: frente ? undefined : ca.partido_sigla || undefined }));
  // eleicao_ano_ler (migração 85): a mesma conferência na criação e em Mudar dados
  function anoLer(v) {
    const { de, ate } = eleicaoFaixa(S.diaBr(S.AGORA)), ano = /^\d{4}$/.test(String(v ?? '')) ? Number(v) : 0;
    if (ano < de || ano > ate) erro('ano_invalido', `O ano da eleição vai de ${de} a ${ate}.`);
    return ano;
  }
  function candidaturaGravar(ca, d, frente) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) erro('dados_invalidos', 'Confira os dados da candidatura.');
    for (const k of Object.keys(d)) {
      if (!CAMPOS_CANDIDATURA.includes(k)) erro('campo_nao_editavel', `Aqui mudam só partido, cargo, ano da eleição, UF, município e número. Este dado não muda aqui: ${k}.`);
      if (frente && ['partido_sigla', 'numero'].includes(k)) erro('campo_nao_editavel', 'A Frente não vê nem muda partido e número. Peça a mudança à plataforma.');
    }
    const antes = { partido_sigla: ca.partido_sigla || null, cargo: chaveCargo(ca.cargo), ufs: ca.ufs, municipio: ca.municipio_cod || null, numero: ca.numero || null, eleicao_ano: ca.eleicao_ano };
    const novo = { ...antes };
    if ('partido_sigla' in d) {
      novo.partido_sigla = String(d.partido_sigla ?? '').trim().toUpperCase() || null;
      if (novo.partido_sigla && !PARTIDOS.some((p) => p[0] === novo.partido_sigla) && !(novo.partido_sigla in B().partidos)) erro('partido_invalido');
    }
    if ('cargo' in d) novo.cargo = d.cargo;
    if ('ufs' in d) { if (!Array.isArray(d.ufs) || d.ufs.some((u) => typeof u !== 'string')) erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.'); novo.ufs = d.ufs.map((u) => u.trim().toUpperCase()); }
    if ('municipio' in d) novo.municipio = String(d.municipio ?? '').trim() || null;
    if ('numero' in d) novo.numero = String(d.numero ?? '').trim() || null;
    if ('eleicao_ano' in d) novo.eleicao_ano = anoLer(d.eleicao_ano);
    const partido = B().vinculos.filter((v) => v.campanha_id === ca.id).map((v) => S.org(v.organizacao_id)).find((o) => o.tipo === 'partido');
    if (partido && novo.partido_sigla !== partido.partido_sigla) erro('partido_diferente', 'O Partido só reúne candidaturas do próprio partido.');
    // as mesmas recusas do gatilho campanha_regras
    const cargo = CARGOS.find((x) => x[0] === novo.cargo);
    if (!cargo || !novo.ufs.length) erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
    if (cargo[2] === 'municipio' && !novo.municipio) erro('campanha_sem_municipio');
    if (cargo[2] !== 'nacional' && novo.ufs.length !== 1) erro('campanha_uf_unica');
    if (novo.municipio && (!S.MUN.has(novo.municipio) || !novo.ufs.includes(S.MUN.get(novo.municipio).uf))) erro('campanha_uf_municipio');
    if (cargo[2] !== 'municipio') novo.municipio = null;
    if (novo.numero && !/^\d{2,5}$/.test(novo.numero)) erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
    Object.assign(ca, { partido_sigla: novo.partido_sigla, cargo: novo.cargo === antes.cargo ? ca.cargo : cargo[1], ufs: novo.ufs, municipio_cod: novo.municipio, numero: novo.numero, eleicao_ano: novo.eleicao_ano });
    S.guardar('campanhas', ca.id, { partido_sigla: ca.partido_sigla, cargo: ca.cargo, ufs: ca.ufs, municipio_cod: ca.municipio_cod, numero: ca.numero, eleicao_ano: ca.eleicao_ano });
    const mudou = Object.keys(antes).filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(novo[k]));
    return { antes: Object.fromEntries(mudou.map((k) => [k, antes[k]])), depois: Object.fromEntries(mudou.map((k) => [k, novo[k]])) };
  }

  // 1 nome por lugar, sem contar maiúscula, acento e espaço a mais (perfil_nome_igual_campanha e perfil_nome_igual_organizacao)
  const igual = (n) => paraBusca(n).trim().replace(/\s+/g, ' ');
  const exigirNomeLivre = (c, nome, menos = null) => { if (B().perfis.some((p) => noEscopo(p, c) && igual(p.nome) === igual(nome) && p.id !== menos)) erro('perfil_repetido', 'Já existe um perfil com este nome. Escolha outro nome.'); };
  const pedidosAbertos = (c) => B().pedidos_acesso.filter((x) => x.campanha_id === c.campanha_id && x.situacao === 'aberto' && !S.B.porId.get(x.pessoa_id).removido_em && S.naArea(c.area, S.B.porId.get(x.pessoa_id)));
  function pedidoDe(c, id) {
    exigir(c, 'campanha'); exigirArea(c, 'equipe', true);
    const x = B().pedidos_acesso.find((y) => y.id === id && y.campanha_id === c.campanha_id);
    if (!x) erro('pedido_nao_existe');
    if (x.situacao !== 'aberto') erro('pedido_ja_decidido');
    return x;
  }
  const ligacoes = (c) => { const v = B().vinculos.filter((x) => x.campanha_id === c.campanha_id && S.org(x.organizacao_id).ativo !== false);
    const pelaFrente = c.via_organizacao && S.org(c.via_organizacao).tipo === 'frente';
    return { ligada: v.length > 0, lista: v.filter((x) => !(pelaFrente && S.org(x.organizacao_id).tipo === 'partido')).map((x) => ({ desde: x.desde, nome: S.apresentacao(x.organizacao_id, null).organizacao?.nome ?? null })) }; };
  const vePlanilhaDePessoas = (c) => S.exigirDestino(c, ['planilhas', 'pessoas', 'minha_rede', 'mapa']);
  // as linhas de pessoas e de lideranças, na ordem do banco
  function linhasDePessoas(c, qual, filtro) {
    const { campanha, ...fi } = S.filtroDo(c, filtro);
    if (c.organizacao_id) {
      if (!B().vinculos.some((v) => v.organizacao_id === c.organizacao_id && v.campanha_id === campanha)) erro('fora_do_escopo');
      if (!c.ver) erro('sem_permissao', 'Seu perfil não vê dados pessoais.');
    } else vePlanilhaDePessoas(c);
    const camp = campanha || c.campanha_id;
    const mais = (x) => { const p = S.B.porId.get(x.id); return { ...x, segmento: S.segmentoDe(p), ...(c.ver ? { nome_completo: p.nome } : {}) }; };
    if (qual === 'pessoas') return S.pessoasDe(camp, c.area, c.eu, fi, c.ver).map(mais);
    return S.pessoasDe(camp, c.area, c.eu, { ...fi, chaves: [...(fi.chaves || []), 'liderancas'] }, c.ver).map((x) => ({ ...mais(x), rede: S.daRede(S.B.porId.get(x.id), c.area).rede }));
  }
  // historico_fora (migração 65): a linha do perfil restrito continua, sem o identificador e sem o convite de quem está fora da área
  const FORA = 'Pessoa de fora da sua área';
  function semQuemEstaFora(c, a) {
    const o = { alvo_id: a.alvo_id, detalhe: structuredClone(a.detalhe) };
    if (!c.preso) return o;
    const longe = new Set(), fora = (id) => { const p = S.B.porId.get(id); if (!p || S.naArea(c.area, p)) return false; longe.add(id); return true; };
    const troca = (v) => (typeof v === 'string' ? (fora(v) ? FORA : v) : Array.isArray(v) ? v.map(troca) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, troca(x)])) : v);
    const pelo = a.alvo_tipo === 'link' ? a.alvo_id : a.detalhe?.filtro?.link, dono = pelo && S.linkDe(pelo)?.dono_pessoa;
    Object.assign(o, { alvo_id: troca(o.alvo_id), detalhe: troca(o.detalhe) });
    if (dono && fora(dono)) { if (a.alvo_tipo === 'link') o.alvo_id = FORA; else o.detalhe.filtro.link = FORA; }
    if (a.alvo_tipo === 'link' && longe.size) { o.alvo_id = FORA; for (const k of ['antes', 'depois']) if (o.detalhe?.[k]?.rotulo) o.detalhe[k].rotulo = FORA; }
    if (o.detalhe?.filtro?.texto) o.detalhe.filtro.texto = '[busca]';
    return longe.size ? { ...o, fora_da_area: longe.size } : o;
  }
// @parte {
  // historico_de_gasto e detalhe_sem_gasto (migração 69): sem a permissão, a linha de gasto não aparece e o resto não a cita
  const deGasto = (a, ocultos) => { const d = a.detalhe || {}, oculto = ocultos.includes(a.alvo_id);
    return a.alvo_tipo === 'gasto' || (a.alvo_tipo === 'planilha' && a.alvo_id === 'gastos')
      || (a.alvo_tipo === 'perfil' && (!!d.financeiro || 'motivo' in d || ('financeiro' in d && Object.keys(d).length === 1) || oculto)); };
  function semGasto(o, ocultos) {
    const { financeiro, ...d } = o.detalhe || {};
    if (ocultos.includes(d.perfil)) delete d.perfil;
    if (Array.isArray(d.destinos)) d.destinos = d.destinos.filter((x) => x !== 'gastos');
    return { ...o, detalhe: d };
  }
  const ocultosDe = (c) => B().perfis.filter((p) => S.perfilOculto(c, p)).map((p) => p.id);
// @parte }
  // o banco corta em 20.000 linhas; o teste baixa o limite para ver o aviso
  const limiteHistorico = () => Number(sessionStorage.getItem('multiplica.exemplo.limite')) || 20000;
  const porPagina = () => Number(sessionStorage.getItem('multiplica.exemplo.por_pagina')) || 10000;

  const f = {
    /* ---------- equipe e perfis ---------- */
    equipe_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, 'equipe');
      return B().membros.filter((m) => alcanca(m, c)).sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em))).map((m) => membroJson(m, c));
    },
    equipe_incluir({ p_acesso, p_nome, p_email, p_perfil, p_regiao = null, p_pessoa = null }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, 'equipe', true);
      const pf = perfil(p_perfil);
      if (!pf || !noEscopo(pf, c)) erro('perfil_de_outro_lugar');
      exigirCabe(c, pf);
      const g = garantirConta(p_nome, p_email);
      if (B().membros.some((m) => m.conta === g.conta.email && noEscopo(m, c))) erro('ja_na_equipe', 'Esta conta já está na equipe.');
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: c.campanha_id || null, organizacao_id: c.organizacao_id || null, perfil_id: pf.id,
        regiao_id: p_regiao || null, pessoa_id: p_pessoa || null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      auditar(c, 'equipe_incluir', 'membro', m.id, { perfil: pf.id, conta_nova: !!g.senha });
      return JSON.parse(JSON.stringify({ acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined, aviso_email: 'pedido' }));
    },
    equipe_senha_nova({ p_acesso, p_membro }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, 'equipe', true);
      const m = B().membros.find((x) => x.id === p_membro && noEscopo(x, c));
      if (!m) erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
      if (m.conta === c.conta.email) erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
      exigirCabe(c, perfil(m.perfil_id));
      if (admin(m.conta) || B().membros.some((x) => x.conta === m.conta && x.ativo !== false && x.id !== m.id)) erro('conta_em_outro_lugar');
      const co = conta(m.conta);
      co.senha_inicial = senhaInicial(); co.trocar_senha = true;
      S.esquecerSenha(co.email);
      auditar(c, 'senha_nova', 'conta', co.email, {});
      return { conta: co.email, senha_inicial: co.senha_inicial, aviso_email: 'pedido' };
    },
    equipe_mudar({ p_acesso, p_membro, p_dados = {} }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, 'equipe', true);
      const m = B().membros.find((x) => x.id === p_membro && noEscopo(x, c));
      if (!m) erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
      if (m.conta === c.conta.email) erro('nao_pode_a_si', 'Você não muda o próprio acesso. Peça a outra pessoa com Acesso total.');
      exigirCabe(c, perfil(m.perfil_id));
      if ('perfil' in p_dados) { const pf = perfil(p_dados.perfil); if (!pf || !noEscopo(pf, c)) erro('perfil_de_outro_lugar'); exigirCabe(c, pf); m.perfil_id = pf.id; }
      if ('regiao' in p_dados) m.regiao_id = p_dados.regiao || null;
      if ('pessoa' in p_dados) m.pessoa_id = p_dados.pessoa || null;
      if ('ativo' in p_dados) m.ativo = !!p_dados.ativo;
      auditar(c, 'equipe_mudar', 'membro', m.id, p_dados);
      return null;
    },
    // pedidos de acesso do link de equipe (seção 8.14)
    equipe_pedido_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigirArea(c, 'equipe');
      const linhas = pedidosAbertos(c).map((x) => { const p = S.B.porId.get(x.pessoa_id);
        return JSON.parse(JSON.stringify({ pedido: x.id, pessoa_id: p.id, pedido_em: x.pedido_em, ...perfilVisto(c, perfil(x.perfil_id)), ja_estava: x.ja_estava, link: S.linkDeEntrada(c, x.link_slug), tem_email: !!x.email,
          pode_decidir: c.editar && !c.preso && perfilCabe(c, perfil(x.perfil_id)), nome: c.ver ? S.nomeMostrar(p) : undefined, nome_completo: c.ver ? p.nome : undefined, celular: c.ver ? p.celular : undefined, email: c.ver && x.email ? x.email : undefined })); });
      return { total: linhas.length, linhas };
    },
    equipe_pedido_aprovar({ p_acesso, p_pedido, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso), x = pedidoDe(c, p_pedido), pf = perfil(d.perfil || x.perfil_id);
      exigirCabe(c, pf);
      const p = S.B.porId.get(x.pessoa_id);
      const g = garantirConta(p.nome, d.email || x.email);
      if (B().membros.some((m) => m.conta === g.conta.email && noEscopo(m, c))) erro('ja_na_equipe', 'Esta conta já está na equipe.');
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: c.campanha_id, organizacao_id: null, perfil_id: pf.id, regiao_id: d.regiao || null, pessoa_id: p.id, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      x.situacao = 'aprovado';
      auditar(c, 'equipe_pedido_aprovar', 'pedido_acesso', x.id, { perfil: pf.id, conta_nova: !!g.senha });
      return JSON.parse(JSON.stringify({ pedido: x.id, situacao: 'aprovado', acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined, aviso_email: 'pedido' }));
    },
    equipe_pedido_recusar({ p_acesso, p_pedido }, token) {
      const c = contexto(token, p_acesso), x = pedidoDe(c, p_pedido);
      Object.assign(x, { situacao: 'recusado', email: null });
      auditar(c, 'equipe_pedido_recusar', 'pedido_acesso', x.id, {});
      return { pedido: x.id, situacao: 'recusado' };
    },
    perfil_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, 'equipe');
      return perfisDe(c).sort((a, b) => (b.fixo - a.fixo) || a.nome.localeCompare(b.nome, 'pt-BR')).map((p) => perfilJson(c, p));
    },
    perfil_criar({ p_acesso, p_dados = {} }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, 'equipe', true);
      const nome = String(p_dados.nome || '').trim();
      if (NOME_PERFIL.norm(nome).erro) erro('perfil_nome_invalido');
      conferirFinanceiro(c, p_dados); // @parte
      exigirCabe(c, { tipo: 'personalizado', ...p_dados });
      exigirNomeLivre(c, nome);
      const id = novoId('pf');
      const novo = { id, campanha_id: c.campanha_id || null, organizacao_id: c.organizacao_id || null, nome, tipo: 'personalizado', fixo: false,
        destinos: p_dados.destinos || [], ver_dados_pessoais: !!p_dados.ver_dados_pessoais, editar: !!p_dados.editar,
        financeiro: !!p_dados.financeiro, // @parte
        so_propria_rede: !!p_dados.so_propria_rede, preso_a_regiao: !!p_dados.preso_a_regiao };
      semGastos(novo); // @parte
      B().perfis.push(novo);
      auditar(c, 'perfil_criar', 'perfil', id, p_dados);
      return id;
    },
    perfil_mudar({ p_acesso, p_perfil, p_dados = {} }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, 'equipe', true);
      const pf = perfil(p_perfil);
      if (!pf || !noEscopo(pf, c)) erro('fora_do_escopo', 'Este perfil não é da campanha.');
      if (pf.fixo) erro('perfil_fixo', 'Os perfis fixos não mudam. Crie um perfil novo.');
      exigirCabe(c, pf);
      conferirFinanceiro(c, p_dados, pf); // @parte
      exigirCabe(c, { ...pf, ...p_dados });
      if (p_dados.nome != null && NOME_PERFIL.norm(p_dados.nome).erro) erro('perfil_nome_invalido');
      if (p_dados.nome) exigirNomeLivre(c, p_dados.nome.trim(), pf.id);
      for (const k of ['nome', 'destinos', 'ver_dados_pessoais', 'editar', 'so_propria_rede', 'preso_a_regiao']) if (k in p_dados) pf[k] = p_dados[k];
      if ('financeiro' in p_dados) pf.financeiro = p_dados.financeiro; // @parte
      semGastos(pf); // @parte
      auditar(c, 'perfil_mudar', 'perfil', pf.id, p_dados);
      return null;
    },

// @parte {
    acesso_abrir({ p_acesso }, token) {
      if (!contexto(token, p_acesso).financeiro) erro('funcao_ausente');
      return { bilhete: 'exemplo', modulo: 'exemplo' };
    },

    /* ---------- gastos ---------- */
    gasto_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c);
      // versão 4: { gastos, totais }, com os totais tirados das mesmas linhas
      const gastos = B().gastos.filter((g) => g.campanha_id === c.campanha_id).sort((a, b) => b.criado_em.localeCompare(a.criado_em)).map((g) => JSON.parse(JSON.stringify(gastoJson(g, c.ver))));
      const somar = (ls, k) => cent(ls.reduce((s, g) => s + Math.round(g[k] * 100), 0) / 100);
      const aprovados = gastos.filter((g) => g.aprovado_por), aAprovar = gastos.filter((g) => !g.aprovado_por);
      return { muda_spce: true, gastos, totais: { gastos: gastos.length, combinado: somar(gastos, 'valor_combinado'), pago: somar(gastos, 'pago'), saldo: somar(gastos, 'saldo'),
        aprovados: aprovados.length, combinado_aprovado: somar(aprovados, 'valor_combinado'), a_aprovar: aAprovar.length, combinado_a_aprovar: somar(aAprovar, 'valor_combinado') } };
    },
    gasto_incluir({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c);
      if (!TIPOS_GASTO.some((t) => t[0] === d.tipo_gasto)) erro('tipo_gasto_invalido');
      const v = d.tipo_gasto === 'apoio' && !d.valor_combinado ? 0 : d.valor_combinado;
      if (!(v === 0 || valorOk(v))) erro('valor_invalido', 'Informe o valor combinado em reais, 0 ou mais.');
      if (d.pessoa) S.escopo(c, d.pessoa);
      const g = { id: novoId('g'), campanha_id: c.campanha_id, tipo_gasto: d.tipo_gasto, pessoa_id: d.pessoa || null, valor_combinado: v, contrato_arquivo: null,
        lancado_spce: !!d.lancado_spce, registrado_por: c.conta.email, aprovado_por: null, aprovado_em: null, criado_em: agoraIso(), pagamentos: [] };
      B().gastos.push(g);
      const { contrato_arquivo, ...feito } = d; // o arquivo não é mais aceito
      auditar(c, 'gasto_incluir', 'gasto', g.id, feito);
      return g.id;
    },
    gasto_mudar({ p_acesso, p_gasto, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c);
      const g = gastoDa(c, p_gasto);
      // mesma ordem de recusas do banco (migração 62)
      if (!d || typeof d !== 'object' || Array.isArray(d)) erro('dados_invalidos', 'Confira os dados do gasto.');
      if (g.aprovado_por && Object.keys(d).join() !== 'lancado_spce') erro('gasto_ja_aprovado', 'Este gasto já foi aprovado. Só a marca da prestação de contas muda.');
      if (Object.keys(d).some((k) => !['valor_combinado', 'tipo_gasto', 'lancado_spce'].includes(k))) erro('campo_nao_editavel', 'Só o valor combinado, o tipo e a marca da prestação de contas mudam.');
      let v = g.valor_combinado, t = g.tipo_gasto, spce = g.lancado_spce;
      if ('valor_combinado' in d) {
        v = d.valor_combinado;
        if (!(v === 0 || valorOk(v))) erro('valor_invalido', 'Informe o valor combinado em reais, 0 ou mais.');
        const pago = cent(g.pagamentos.reduce((s, p) => s + p.valor, 0));
        if (v < pago) erro('combinado_abaixo_do_pago', `O valor combinado não fica abaixo do que já foi pago: ${fReais(pago)}.`);
      }
      if ('tipo_gasto' in d) { t = d.tipo_gasto; if (!TIPOS_GASTO.some((x) => x[0] === t)) erro('tipo_gasto_invalido', 'Escolha o tipo de gasto na lista.'); }
      if ('lancado_spce' in d) { spce = d.lancado_spce; if (typeof spce !== 'boolean') erro('dados_invalidos', 'Diga se o gasto foi lançado na prestação de contas: sim ou não.'); }
      const antes = { valor_combinado: g.valor_combinado, tipo_gasto: g.tipo_gasto, lancado_spce: g.lancado_spce };
      g.valor_combinado = v; g.tipo_gasto = t; g.lancado_spce = spce;
      auditar(c, 'gasto_mudar', 'gasto', g.id, { antes, depois: { valor_combinado: v, tipo_gasto: t, lancado_spce: spce } });
      return { gasto: g.id, valor_combinado: v, tipo_gasto: t, lancado_spce: spce };
    },
    pagamento_incluir({ p_acesso, p_gasto, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c);
      const g = gastoDa(c, p_gasto);
      if (!FORMAS_PAGAMENTO.some((x) => x[0] === d.forma)) erro('forma_invalida', 'Escolha a forma de pagamento na lista.');
      if (!valorOk(d.valor) || !/^\d{4}-\d{2}-\d{2}$/.test(d.data || '')) erro('dados_invalidos', 'Informe a data e o valor do pagamento.');
      if (g.pagamentos.reduce((s, p) => s + p.valor, 0) + d.valor > g.valor_combinado + 1e-9) erro('pagamento_acima_do_combinado');
      const p = { id: novoId('pg'), data: d.data, valor: d.valor, forma: d.forma, comprovante_arquivo: null };
      g.pagamentos.push(p);
      const { comprovante_arquivo, ...feito } = d;
      auditar(c, 'pagamento_incluir', 'gasto', g.id, feito);
      return p.id;
    },
    gasto_aprovar({ p_acesso, p_gasto }, token) {
      const c = contexto(token, p_acesso); exigirFinanceiro(c);
      const g = gastoDa(c, p_gasto);
      if (g.registrado_por === c.conta.email) erro('quem_registra_nao_aprova');
      if (g.aprovado_em) erro('gasto_ja_aprovado');
      g.aprovado_por = c.conta.email; g.aprovado_em = agoraIso();
      auditar(c, 'gasto_aprovar', 'gasto', g.id, {});
      return null;
    },
// @parte }

    /* ---------- simular votos (migração 1703): quem tem o destino "simular" vê; para gravar, também a edição ---------- */
    aliado_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigirSimular(c, false);
      return aliadosDa(c).map(aliadoJson);
    },
    aliado_gravar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirSimular(c, true);
      if (!ehObjeto(d)) erro('dados_invalidos', 'Confira os dados do aliado.');
      let a = d.id ? aliadosDa(c).find((x) => x.id === d.id) : null;
      if (d.id && !a) erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
      const nome = String(d.nome ?? '').trim().replace(/\s+/g, ' ');
      const cargo = String(d.cargo ?? '').trim().replace(/\s+/g, ' ') || null;
      const mun = String(d.municipio ?? '').trim() || null;
      const forca = String(d.forca ?? '').trim().toLowerCase().replace('média', 'media');
      if (nome.length < 3 || nome.length > 80 || (cargo || '').length > 40 || !['forte', 'media', 'fraca'].includes(forca)
        || !['mesmo_partido', 'federacao', 'outro_partido', 'sem_partido'].includes(d.relacao)) {
        erro('dados_invalidos', 'Confira o aliado: nome de 3 a 80 caracteres, cargo até 40, força e relação da lista.');
      }
      if (typeof d.base !== 'number' || d.base !== Math.trunc(d.base) || d.base < 0 || d.base > 2147483647) erro('dados_invalidos', 'Os votos do aliado na última eleição são número inteiro, 0 ou mais.');
      if (mun && (!S.MUN.has(mun) || !S.camp(c.campanha_id).ufs.includes(S.MUN.get(mun).uf))) erro('municipio_fora_da_campanha', 'O município não existe ou fica fora da área da candidatura.');
      if (!a) { a = { id: novoId('al'), campanha_id: c.campanha_id, criado_em: agoraIso() }; B().aliados.push(a); }
      Object.assign(a, { nome, cargo, municipio_cod: mun, base: d.base, forca, relacao: d.relacao });
      auditar(c, 'aliado_gravar', 'aliado', a.id, { nome, municipio: mun, base: d.base, forca });
      return { id: a.id };
    },
    aliado_tirar({ p_acesso, p_aliado }, token) {
      const c = contexto(token, p_acesso); exigirSimular(c, true);
      const a = aliadosDa(c).find((x) => x.id === p_aliado);
      if (!a) erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
      a.removido_em = agoraIso();
      auditar(c, 'aliado_tirar', 'aliado', a.id, { nome: a.nome });
      return { id: a.id, removido: true };
    },
    cenario_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigirSimular(c, false);
      return cenariosDa(c).map((x) => structuredClone({ id: x.id, tipo: x.tipo, nome: x.nome, parametros: x.parametros, criado_em: x.criado_em, mudado_em: x.mudado_em ?? null }));
    },
    cenario_gravar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirSimular(c, true);
      if (!ehObjeto(d)) invalido('As entradas do cenário vêm em formato inválido.');
      let x = d.id ? cenariosDa(c).find((y) => y.id === d.id) : null;
      if (d.id && !x) erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
      const nome = String(d.nome ?? '').trim().replace(/\s+/g, ' ');
      if (nome.length < 3 || nome.length > 60) invalido('O nome do cenário tem de 3 a 60 caracteres.');
      const parametros = d.parametros ?? {};
      if (ehObjeto(parametros) && 'fonte' in parametros && (typeof parametros.fonte !== 'string' || !parametros.fonte.trim() || parametros.fonte.trim().length > 160)) invalido('A fonte tem de 1 a 160 caracteres.');
      contaCenario(c, d.tipo, parametros); // cenário que não fecha a conta não é gravado
      if (!x) { x = { id: novoId('cn'), campanha_id: c.campanha_id, criado_em: agoraIso() }; B().cenarios.push(x); } else x.mudado_em = agoraIso();
      Object.assign(x, { tipo: d.tipo, nome, parametros: structuredClone(parametros) });
      auditar(c, 'cenario_gravar', 'cenario', x.id, { tipo: d.tipo, nome });
      return { id: x.id };
    },
    cenario_tirar({ p_acesso, p_cenario }, token) {
      const c = contexto(token, p_acesso); exigirSimular(c, true);
      const x = cenariosDa(c).find((y) => y.id === p_cenario);
      if (!x) erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
      x.removido_em = agoraIso();
      auditar(c, 'cenario_tirar', 'cenario', x.id, { nome: x.nome });
      return { id: x.id, removido: true };
    },
    cenario_calcular({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigirSimular(c, false);
      if (!ehObjeto(d)) invalido('As entradas do cenário vêm em formato inválido.');
      if ('cenario' in d) {
        const x = cenariosDa(c).find((y) => y.id === d.cenario);
        if (!x) erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
        return { ...contaCenario(c, x.tipo, structuredClone(x.parametros)), cenario: x.id, nome: x.nome };
      }
      return contaCenario(c, d.tipo, d.parametros ?? {});
    },

    /* ---------- ajustes e metas ---------- */
    campanha_abrir({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigirArea(c, 'ajustes');
      const ca = S.camp(c.campanha_id);
      const campos = ca.campos_cadastro || [];
      return JSON.parse(JSON.stringify({ campanha_id: ca.id, candidatura: S.apresentacao(c.via_organizacao, ca.id).candidatura, slug: ca.slug, eleicao_ano: ca.eleicao_ano ?? 2026,
        nome_urna: ca.nome_urna, situacao: ca.situacao, situacoes: ['ativa', 'suspensa'], campos_cadastro: campos,
        campos_opcionais: CAMPOS_OPCIONAIS.map(([chave, nome]) => ({ chave, nome, ligado: campos.includes(chave) })),
        convite_texto: ca.convite_texto ?? null, convite_texto_max: 140, meta: { pessoas: ca.meta_pessoas ?? null, ate: ca.meta_ate ?? null },
        organizacoes: ligacoes(c), editaveis: ['nome_urna', 'campos_cadastro', 'convite_texto', 'situacao'] }));
    },
    // migração 1702: grava nome de exibição, campos do convite, texto curto e situação, com o antes e o depois no histórico
    campanha_ajustar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigirArea(c, 'ajustes', true);
      if (!d || typeof d !== 'object' || Array.isArray(d)) erro('dados_invalidos', 'Confira os ajustes da candidatura.');
      for (const k of Object.keys(d)) {
        if (['partido_sigla', 'partido', 'cargo', 'ufs', 'uf', 'numero', 'municipio', 'municipio_cod'].includes(k)) erro('campo_nao_editavel', 'Partido, cargo, UF e número só mudam pela organização ou pela plataforma.');
        if (!['nome_urna', 'campos_cadastro', 'convite_texto', 'situacao'].includes(k)) erro('campo_nao_editavel', `Este dado não muda nos ajustes: ${k}.`);
      }
      const ca = S.camp(c.campanha_id);
      const antes = { nome_urna: ca.nome_urna, campos_cadastro: ca.campos_cadastro || [], convite_texto: ca.convite_texto ?? null, situacao: ca.situacao };
      const novo = { ...antes };
      if ('nome_urna' in d) { novo.nome_urna = String(d.nome_urna ?? '').trim().replace(/\s+/g, ' '); if (novo.nome_urna.length < 2 || novo.nome_urna.length > 30) erro('dados_invalidos', 'O nome de exibição tem de 2 a 30 caracteres.'); }
      if ('campos_cadastro' in d) {
        if (!Array.isArray(d.campos_cadastro) || d.campos_cadastro.some((x) => typeof x !== 'string' || !CAMPOS_OPCIONAIS.some(([k]) => k === x))) erro('campos_invalidos', 'Escolha os campos do convite na lista.');
        novo.campos_cadastro = [...new Set(d.campos_cadastro)].sort();
      }
      if ('convite_texto' in d) {
        const tx = String(d.convite_texto ?? '').trim().replace(/\s+/g, ' ');
        if (/[<>\u0000-\u001f]/.test(tx)) erro('texto_invalido', 'Use só texto simples no convite, sem os sinais < e >.');
        if (tx.length > 140) erro('texto_longo', 'O texto do convite tem até 140 caracteres.');
        novo.convite_texto = tx || null;
      }
      if ('situacao' in d && !['ativa', 'suspensa'].includes(d.situacao)) erro('situacao_invalida', 'Escolha a situação: ativa ou suspensa. Para encerrar, fale com a plataforma.');
      if ('situacao' in d) novo.situacao = d.situacao;
      Object.assign(ca, novo);
      auditar(c, 'campanha_ajustar', 'campanha', ca.id, { antes, depois: novo });
      return f.campanha_abrir({ p_acesso }, token);
    },
    meta_listar({ p_acesso }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); S.exigirDestino(c, ['ajustes']);
      const ca = S.camp(c.campanha_id);
      const filtroDe = (m) => ({ regiao: { regiao: m.alvo_id }, municipio: { municipio: m.alvo_id }, pessoa: { sub_rede_de: m.alvo_id } })[m.alvo_tipo] || {};
      const nomeDe = (m) => ({ regiao: () => B().regioes.find((r) => r.id === m.alvo_id)?.nome, municipio: () => `${S.munNome(m.alvo_id)} (${S.MUN.get(m.alvo_id)?.uf})`, pessoa: () => (c.ver ? S.nomeMostrar(S.B.porId.get(m.alvo_id)) : null) })[m.alvo_tipo]();
      const linhas = ca.meta_pessoas && !c.area ? [{ id: ca.id, alvo_tipo: 'campanha', alvo_id: null, alvo_nome: ca.nome_urna, pessoas: ca.meta_pessoas, ate: ca.meta_ate || null,
        atual: S.valor(ca.id, c.area, c.eu, 'rede_total'), entradas_7d: S.valor(ca.id, c.area, c.eu, 'novos_7d'), dias_restantes: S.diasAte(ca.meta_ate), filtro: {} }] : [];
      const ordem = { regiao: 1, municipio: 2, pessoa: 3 };
      // quem vê parte da rede só recebe meta de pessoa da área dele
      return linhas.concat(B().metas.filter((m) => m.campanha_id === c.campanha_id && (!c.area || (m.alvo_tipo === 'pessoa' && S.naArea(c.area, S.B.porId.get(m.alvo_id))))).sort((a, b) => ordem[a.alvo_tipo] - ordem[b.alvo_tipo])
        .map((m) => ({ id: m.id, alvo_tipo: m.alvo_tipo, alvo_id: m.alvo_id, alvo_nome: nomeDe(m), pessoas: m.pessoas, ate: m.ate, atual: S.valor(ca.id, c.area, c.eu, 'rede_total', filtroDe(m)),
          entradas_7d: S.valor(ca.id, c.area, c.eu, 'novos_7d', filtroDe(m)), dias_restantes: S.diasAte(m.ate), filtro: filtroDe(m) })));
    },
    meta_gravar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigirArea(c, 'ajustes', true);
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
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigirArea(c, 'ajustes', true);
      const i = B().metas.findIndex((x) => x.id === p_meta && x.campanha_id === c.campanha_id);
      if (i < 0) erro('meta_nao_existe', 'Esta meta não existe.');
      B().metas.splice(i, 1);
      auditar(c, 'meta_tirar', 'meta', p_meta, {});
      return { meta: p_meta };
    },

    /* ---------- planilhas e histórico ---------- */
    planilha({ p_acesso, p_qual, p_filtro = {} }, token) {
      const c = contexto(token, p_acesso);
      let linhas, corte = {};
      if (p_qual === 'historico') {
        const limite = limiteHistorico(), h = f.historico_listar({ p_acesso, p_pagina: 1, p_filtro }, token, limite);
        linhas = h.linhas;
        corte = { total: h.total, limite, cortada: h.total > limite };
      } else if (['equipe', 'acessos'].includes(p_qual)) linhas = f.equipe_listar({ p_acesso }, token);
      else if (p_qual === 'perfis') linhas = f.perfil_listar({ p_acesso }, token);
      else if (p_qual === 'links') linhas = S.chamar('link_listar', { p_acesso }, token);
      else if (['pessoas', 'liderancas'].includes(p_qual)) linhas = linhasDePessoas(c, p_qual, p_filtro);
      else if (c.organizacao_id) {
        if (p_qual !== 'numeros') erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe, perfis ou histórico.');
        linhas = S.organizacaoResumo(p_acesso, token).candidaturas.flatMap((x) => x.numeros.map((n) => ({ candidatura: x.apresentacao.nome_urna, cargo: x.apresentacao.cargo, chave: n.chave, rotulo: n.rotulo, medida: n.medida, valor: n.valor })));
      } else {
        const ler = { numeros: () => (S.exigirDestino(c, ['planilhas', 'inicio']), S.numerosDe(c)),
          ...(c.financeiro ? { gastos: () => f.gasto_listar({ p_acesso }, token).gastos } : {}), // @parte
          metas: () => f.meta_listar({ p_acesso }, token),
          cenarios: () => f.cenario_listar({ p_acesso }, token), aliados: () => f.aliado_listar({ p_acesso }, token) }[p_qual];
        if (!ler) erro('planilha_invalida', `Escolha a planilha: pessoas, lideranças, números, links, ${c.financeiro ? 'gastos, ' : ''}equipe, perfis, metas, cenários, aliados ou histórico.`); // @parte
        // @publico if (!ler) erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, equipe, perfis, metas, cenários, aliados ou histórico.');
        linhas = ler();
      }
      auditar(c, 'planilha', 'planilha', p_qual, { filtro: p_filtro, linhas: linhas.length, ...corte });
      return { qual: p_qual, linhas, ...corte };
    },
    planilha_pagina({ p_acesso, p_qual, p_filtro = {}, p_depois = null }, token) {
      const c = contexto(token, p_acesso);
      if (!['pessoas', 'liderancas'].includes(p_qual)) erro('planilha_invalida', 'Em páginas, só pessoas e lideranças.');
      const todas = linhasDePessoas(c, p_qual, p_filtro), n = porPagina();
      const i = p_depois ? todas.findIndex((x) => `${x.entrada_em}|${x.id}` === p_depois) + 1 : 0;
      if (p_depois && !i) erro('pagina_invalida');
      const linhas = todas.slice(i, i + n), fim = linhas.at(-1);
      auditar(c, 'planilha', 'planilha', p_qual, { filtro: p_filtro, linhas: linhas.length, em_paginas: true });
      return { qual: p_qual, linhas, por_pagina: n, ...(p_depois ? {} : { total: todas.length }), proxima: i + n < todas.length ? `${fim.entrada_em}|${fim.id}` : null };
    },
    planilhas_contar({ p_acesso }, token) {
      const c = contexto(token, p_acesso), abre = (...d) => d.some((x) => c.destinos.includes(x)), s = {};
      if (c.organizacao_id) {
        if (abre('candidaturas', 'marca')) s.numeros = S.organizacaoResumo(p_acesso, token).candidaturas.reduce((t, x) => t + x.numeros.length, 0);
        if (abre('convites', 'planilhas')) s.links = B().links.filter((l) => l.organizacao_id === c.organizacao_id && l.tipo === 'candidatura').length;
      } else {
        if (abre('planilhas', 'pessoas', 'minha_rede', 'mapa')) Object.assign(s, { pessoas: S.valor(c.campanha_id, c.area, c.eu, 'rede_total'), liderancas: S.valor(c.campanha_id, c.area, c.eu, 'liderancas') });
        if (abre('planilhas', 'inicio')) s.numeros = S.numerosDe(c).length;
        if (abre('convites', 'planilhas')) s.links = B().links.filter((l) => S.conviteVe(c, l)).length;
        if (abre('gastos') && c.financeiro) s.gastos = B().gastos.filter((g) => g.campanha_id === c.campanha_id).length; // @parte
        if (abre('ajustes')) s.metas = f.meta_listar({ p_acesso }, token).length;
        if (abre('simular')) Object.assign(s, { cenarios: cenariosDa(c).length, aliados: aliadosDa(c).length });
      }
      if (podeArea(c, 'equipe')) Object.assign(s, { equipe: B().membros.filter((m) => alcanca(m, c)).length, perfis: perfisDe(c).length });
      if (podeArea(c, 'historico')) s.historico = f.historico_listar({ p_acesso }, token).total;
      return s;
    },
    gestao_resumo({ p_acesso }, token) {
      const c = contexto(token, p_acesso), abre = (d) => c.destinos.includes(d), s = {};
      if (podeArea(c, 'equipe')) {
        s[c.organizacao_id ? 'acessos' : 'equipe'] = { valor: B().membros.filter((m) => m.ativo !== false && alcanca(m, c)).length, ...(c.organizacao_id ? {} : { pedidos: pedidosAbertos(c).length }) };
        s.perfis = { valor: perfisDe(c).length };
      }
      if (podeArea(c, 'historico')) s.historico = { valor: f.historico_listar({ p_acesso }, token).total };
      if (c.organizacao_id) { if (abre('candidaturas') || abre('marca')) s.marca = { exibicao: S.org(c.organizacao_id).exibicao }; return s; }
      if (abre('ajustes')) s.metas = { valor: f.meta_listar({ p_acesso }, token).length };
      if (podeArea(c, 'ajustes')) Object.assign(s, { ajustes: { situacao: S.camp(c.campanha_id).situacao }, frente: ligacoes(c) });
      if (abre('simular')) Object.assign(s, { simular: { valor: cenariosDa(c).length }, aliados: { valor: aliadosDa(c).length } });
      if (abre('gastos') && c.financeiro) s.gastos = { valor: f.gasto_listar({ p_acesso }, token).totais.saldo }; // @parte
      return s;
    },
    plataforma_planilha({ p_qual, p_alvo = null }, token) {
      const pc = exigirPlataforma(token);
      if (!['acessos', 'administradores'].includes(p_qual)) erro('planilha_invalida');
      if (p_qual === 'acessos' && !p_alvo) erro('dados_invalidos', 'Informe a organização ou a candidatura.');
      const linhas = f.plataforma_acessos({ p_alvo: p_qual === 'acessos' ? p_alvo : null }, token);
      auditar({ conta: pc.conta }, 'planilha', 'planilha', p_qual, { linhas: linhas.length });
      return { qual: p_qual, linhas };
    },
    historico_listar({ p_acesso, p_filtro = {}, p_pagina = 1 }, token, porPagina = 50) {
      const c = contexto(token, p_acesso); exigirArea(c, 'historico');
      const ocultos = ocultosDe(c); // @parte
      const h = B().auditoria
        .filter((a) => c.financeiro || !deGasto(a, ocultos)) // @parte
        .filter((a) => ((c.campanha_id && a.campanha_id === c.campanha_id) || (c.organizacao_id && a.organizacao_id === c.organizacao_id))
        && (!c.preso || a.conta === c.conta.email)
        && (!p_filtro.acao || a.acao === p_filtro.acao) && (!p_filtro.alvo_tipo || a.alvo_tipo === p_filtro.alvo_tipo)
        && (!p_filtro.desde || S.diaBr(new Date(a.quando)) >= p_filtro.desde) && (!p_filtro.ate || S.diaBr(new Date(a.quando)) <= p_filtro.ate))
        .sort((x, y) => new Date(y.quando) - new Date(x.quando));
      const pg = Math.max(1, p_pagina || 1);
      return { total: h.length, pagina: pg, por_pagina: porPagina,
        linhas: h.slice((pg - 1) * porPagina, pg * porPagina).map((a) => (c.ver ? { quando: a.quando, quem: a.conta, nome: S.nomeMostrar(conta(a.conta)) ?? null, acao: a.acao, alvo_tipo: a.alvo_tipo, 
          ...(c.financeiro ? semQuemEstaFora(c, a) : semGasto(semQuemEstaFora(c, a), ocultos)) } // @parte
          // @publico ...semQuemEstaFora(c, a) }
          : { quando: a.quando, acao: a.acao, alvo_tipo: a.alvo_tipo, completo: false })) };
    },

    /* ---------- organização ---------- */
    organizacao_ajustar({ p_acesso, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'organizacao'); exigirArea(c, 'marca', true);
      const o = S.org(c.organizacao_id);
      if (o.tipo === 'partido' && 'exibicao' in d && !['marca', 'nada'].includes(d.exibicao)) erro('partido_exibe_marca');
      if (d.exibicao && !['marca', 'responsavel', 'nada'].includes(d.exibicao)) erro('exibicao_invalida');
      if (d.exibicao === 'responsavel' && !String(d.responsavel_nome ?? o.responsavel_nome ?? '').trim()) erro('dados_invalidos', 'Informe o nome do responsável.');
      for (const k of ['exibicao', 'marca_nome', 'responsavel_nome']) if (k in d) o[k] = typeof d[k] === 'string' ? d[k].trim() || null : d[k];
      S.guardar('organizacoes', o.id, { exibicao: o.exibicao, marca_nome: o.marca_nome, responsavel_nome: o.responsavel_nome });
      auditar(c, 'organizacao_ajustar', 'organizacao', o.id, d);
      return S.apresentacao(o.id, null);
    },
    // migração 83: o final antigo continua a abrir o mesmo convite e não serve a mais ninguém
    link_final_mudar({ p_acesso, p_final }, token) {
      const c = contexto(token, p_acesso); exigirArea(c, c.organizacao_id ? 'convites' : 'ajustes', true);
      const antes = (c.organizacao_id ? S.org(c.organizacao_id) : S.camp(c.campanha_id)).slug;
      const s = normSlug(p_final || '');
      if (s.erro) erro(/reservado/.test(s.erro) ? 'slug_reservado' : 'slug_invalido');
      if (s.valor === antes) return { slug: antes };
      if (S.linkDe(s.valor) && S.antigoDe(s.valor)?.atual !== antes) erro('slug_ja_usado');
      S.trocarFinal(antes, s.valor);
      S.guardarTroca(antes, s.valor);
      auditar(c, 'link_final_mudar', 'link', s.valor, { antes, depois: s.valor });
      return { slug: s.valor, antes };
    },
    organizacao_campanha_incluir({ p_acesso, p_slug_organizacao }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'campanha'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const l = S.linkAtual(String(p_slug_organizacao || '').trim().toLowerCase());
      if (!l || l.tipo !== 'candidatura' || !l.ativo) erro('slug_nao_existe', 'Este convite de organização não existe ou foi desativado.');
      if (l.validade && new Date(l.validade) < S.AGORA) erro('link_vencido');
      const o = S.org(l.organizacao_id);
      if (o.ativo === false) erro('link_inativo');
      const ca = S.camp(c.campanha_id);
      if (o.tipo === 'partido') {
        if (B().vinculos.some((v) => v.campanha_id === ca.id && v.organizacao_id !== o.id && S.org(v.organizacao_id).tipo === 'partido')) erro('campanha_ja_tem_partido');
        if (ca.partido_sigla && ca.partido_sigla !== o.partido_sigla) erro('partido_diferente');
      }
      if (!B().vinculos.some((v) => v.campanha_id === ca.id && v.organizacao_id === o.id)) B().vinculos.push({ organizacao_id: o.id, campanha_id: ca.id, desde: agoraIso() });
      auditar(c, 'organizacao_campanha_incluir', 'organizacao', o.id, {});
      return S.apresentacao(o.id, ca.id); // como o banco: a apresentação da organização e da candidatura
    },
    organizacao_candidatura_criar({ p_acesso, p_dados: d = {}, p_admin_nome, p_admin_email }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'organizacao'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      const o = S.org(c.organizacao_id);
      const s = normSlug(d.slug || '');
      if (s.erro) erro(/reservado/.test(s.erro) ? 'slug_reservado' : 'slug_invalido');
      if (S.linkDe(s.valor) || B().campanhas.some((x) => x.slug === s.valor)) erro('slug_em_uso');
      const cargo = CARGOS.find((x) => x[0] === d.cargo), anoPedido = d.eleicao_ano == null ? null : anoLer(d.eleicao_ano);
      if (!String(d.nome || '').trim() || !String(d.nome_urna || '').trim() || !cargo || !(d.ufs || []).length) erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
      if (cargo[2] === 'municipio' && !d.municipio) erro('campanha_sem_municipio');
      const id = novoId('c');
      const partido = o.partido_sigla || (d.partido_sigla ? String(d.partido_sigla).toUpperCase() : null);
      if (partido && !PARTIDOS.some((p) => p[0] === partido) && !(partido in B().partidos)) erro('partido_invalido');
      const g = garantirConta(p_admin_nome, p_admin_email);
      const antes = ['campanhas', 'links', 'vinculos', 'perfis', 'membros'].map((k) => [k, B()[k].length]);
      B().campanhas.push({ id, nome: d.nome.trim(), nome_urna: d.nome_urna.trim(), cargo: cargo[1], numero: d.numero || null, partido_sigla: partido, ufs: d.ufs, eleicao_ano: anoPedido ?? eleicaoProxima(cargo[2], S.diaBr(S.AGORA)),
        municipio_cod: d.municipio || null, meta_pessoas: d.meta_pessoas || null, slug: s.valor, campos_cadastro: d.campos_cadastro || [], situacao: 'ativa' });
      B().links.push({ slug: s.valor, campanha_id: id, organizacao_id: null, dono_pessoa: null, tipo: 'nomeado', rotulo: LINK_DA_CAMPANHA, perfil: null, validade: null, ativo: true, criado_em: agoraIso() }); // gatilho campanha_criada
      B().vinculos.push({ organizacao_id: o.id, campanha_id: id, desde: agoraIso() });
      const pf = { ...B().perfis.find((p) => p.campanha_id === 'c-renata' && p.tipo === 'acesso_total'), id: novoId('pf'), campanha_id: id };
      B().perfis.push(pf, { ...B().perfis.find((p) => p.campanha_id === 'c-renata' && p.tipo === 'lideranca'), id: novoId('pf'), campanha_id: id });
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: id, organizacao_id: null, perfil_id: pf.id, pessoa_id: null, regiao_id: null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      // abrir a candidatura recarrega a página: ela fica guardada na aba
      S.guardar('criadas', id, { ...Object.fromEntries(antes.map(([k, n]) => [k, B()[k].slice(n)])), contas: g.senha ? [g.conta] : [] });
      auditar(c, 'organizacao_candidatura_criar', 'campanha', id, { nome_urna: d.nome_urna, cargo: cargo[0], conta_nova: !!g.senha });
      return JSON.parse(JSON.stringify({ campanha_id: id, slug: s.valor, acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined, aviso_email: 'pedido' }));
    },

    // versão 5: a organização muda partido, cargo, UF, município e número; a Frente não vê nem muda partido e número
    organizacao_candidatura_ajustar({ p_acesso, p_campanha, p_dados: d = {} }, token) {
      const c = contexto(token, p_acesso); exigir(c, 'organizacao'); exigir(c, 'acesso_total'); exigir(c, 'editar');
      if (!B().vinculos.some((v) => v.organizacao_id === c.organizacao_id && v.campanha_id === p_campanha)) erro('fora_do_escopo', 'Esta candidatura não é da organização.');
      const o = S.org(c.organizacao_id);
      const frente = o.tipo === 'frente';
      const ca = S.camp(p_campanha);
      const r = candidaturaGravar(ca, d, frente);
      if (Object.keys(r.antes).length) auditar({ ...c, campanha_id: ca.id }, 'organizacao_candidatura_ajustar', 'campanha', ca.id, { antes: r.antes, depois: r.depois });
      return JSON.parse(JSON.stringify({ campanha_id: ca.id, candidatura: S.apresentacao(o.id, ca.id).candidatura, dados: dadosDe(ca, frente),
        editaveis: frente ? ['cargo', 'ufs', 'municipio', 'eleicao_ano'] : CAMPOS_CANDIDATURA }));
    },

    /* ---------- plataforma ---------- */
    plataforma_resumo(_, token) {
      exigirPlataforma(token);
      const json = (ca, desde) => ({ campanha_id: ca.id, nome_urna: ca.nome_urna, cargo: ca.cargo, eleicao_ano: ca.eleicao_ano, slug: ca.slug, situacao: ca.situacao,
        numeros: S.numerosOrg(ca.id), ...(desde ? { desde } : {}) });
      return {
        organizacoes: B().organizacoes.map((o) => ({ organizacao_id: o.id, tipo: o.tipo, nome: o.nome, slug: o.slug, ativo: o.ativo !== false,
          candidaturas: B().vinculos.filter((v) => v.organizacao_id === o.id).map((v) => json(S.camp(v.campanha_id), v.desde)) })),
        avulsas: B().campanhas.filter((ca) => !B().vinculos.some((v) => v.campanha_id === ca.id)).map((ca) => json(ca)),
        // cada candidatura 1 vez, e cada município 1 vez
        totais: { organizacoes: B().organizacoes.length, organizacoes_ativas: B().organizacoes.filter((o) => o.ativo !== false).length, candidaturas: B().campanhas.length,
          numeros: S.numerosOrg(B().campanhas[0]?.id).map((n) => ({ ...n, valor: n.chave === 'cidades' ? new Set(B().campanhas.flatMap((ca) => S.pessoasDe(ca.id, null, null, {}, false).map((p) => p.municipio_cod))).size
            : B().campanhas.reduce((t, ca) => t + S.numerosOrg(ca.id).find((x) => x.chave === n.chave).valor, 0) })) },
      };
    },
    plataforma_organizacao_criar({ p_dados: d = {}, p_admin_nome, p_admin_email }, token) {
      const pc = exigirPlataforma(token);
      if (!['partido', 'frente'].includes(d.tipo)) erro('tipo_invalido', 'Escolha o tipo: Partido ou Frente.');
      const nome = String(d.nome || '').trim();
      if (nome.length < 3 || nome.length > 80) erro('dados_invalidos', 'Confira os dados: nome, partido do Partido, exibição e nome do responsável.');
      if (d.tipo === 'partido' && !PARTIDOS.some((p) => p[0] === d.partido_sigla)) erro('partido_invalido');
      if (d.exibicao && !(d.tipo === 'partido' ? ['marca', 'nada'] : ['marca', 'responsavel', 'nada']).includes(d.exibicao)) erro('dados_invalidos', 'Confira os dados: nome, partido do Partido, exibição e nome do responsável.');
      const s = normSlug(d.slug || '');
      if (s.erro) erro(/reservado/.test(s.erro) ? 'slug_reservado' : 'slug_invalido');
      if (S.linkDe(s.valor)) erro('slug_em_uso');
      const g = garantirConta(p_admin_nome, p_admin_email);
      const id = novoId('o');
      B().organizacoes.push({ id, tipo: d.tipo, nome, partido_sigla: d.tipo === 'partido' ? d.partido_sigla : null, exibicao: d.exibicao || (d.tipo === 'partido' ? 'marca' : 'nada'),
        marca_nome: d.marca_nome || nome, responsavel_nome: d.responsavel_nome || null, slug: s.valor, ativo: true });
      B().links.push({ slug: s.valor, campanha_id: null, organizacao_id: id, dono_pessoa: null, tipo: 'candidatura', rotulo: 'Convite de candidatura', perfil: null, validade: null, ativo: true, criado_em: agoraIso() });
      const pf = { id: novoId('pf'), organizacao_id: id, nome: 'Acesso total', tipo: 'acesso_total', fixo: true, ver_dados_pessoais: true, editar: true, so_propria_rede: false, preso_a_regiao: false,
        destinos: ['candidaturas', 'convites', 'acessos', 'marca', 'historico'] };
      B().perfis.push(pf, { ...pf, id: novoId('pf'), nome: 'Organização (só números)', tipo: 'organizacao', ver_dados_pessoais: false, editar: false, destinos: ['candidaturas'] });
      Object.assign(pf, { financeiro: true }); // @parte
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: null, organizacao_id: id, perfil_id: pf.id, pessoa_id: null, regiao_id: null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      auditar({ conta: pc.conta }, 'plataforma_organizacao_criar', 'conta', g.conta.email, { tipo: d.tipo, nome, conta_nova: !!g.senha }, { organizacao_id: id });
      return JSON.parse(JSON.stringify({ organizacao_id: id, slug: s.valor, acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined, aviso_email: 'pedido' }));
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
      let r = { antes: {} };
      const dadosCandidatura = Object.fromEntries(Object.entries(d).filter(([k]) => CAMPOS_CANDIDATURA.includes(k)));
      if (Object.keys(dadosCandidatura).length) r = candidaturaGravar(ca, dadosCandidatura, false);
      if ('situacao' in d && !['ativa', 'suspensa', 'encerrada'].includes(d.situacao)) erro('dados_invalidos', 'Confira o nome, o nome de urna e a situação: ativa, suspensa ou encerrada.');
      for (const k of ['nome', 'nome_urna', 'situacao']) if (k in d) ca[k] = d[k];
      auditar({ conta: pc.conta }, 'plataforma_candidatura_mudar', 'campanha', ca.id, { ...d, ...(Object.keys(r.antes).length ? { antes: r.antes, depois: r.depois } : {}) }, { campanha_id: ca.id });
      return { campanha_id: ca.id, nome_urna: ca.nome_urna, situacao: ca.situacao, ...dadosDe(ca, false) };
    },
    plataforma_acessos({ p_alvo = null }, token) {
      exigirPlataforma(token);
      if (!p_alvo) return B().admins.map((a) => ({ conta: a.conta, nome: S.nomeMostrar(conta(a.conta)), nome_completo: conta(a.conta).nome, email: a.conta, ativo: a.ativo, desde: a.desde })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      if (!S.org(p_alvo) && !S.camp(p_alvo)) erro('alvo_nao_existe');
      return B().membros.filter((m) => m.organizacao_id === p_alvo || m.campanha_id === p_alvo).map((m) => {
        const pf = perfil(m.perfil_id), co = conta(m.conta);
        return { acesso: m.id, conta: co.email, nome: S.nomeMostrar(co), nome_completo: co.nome, email: co.email, ...perfilVisto(null, pf), perfil_tipo: pf.tipo, ativo: m.ativo !== false, conta_ativa: true, criado_em: m.criado_em || null };
      });
    },
    // todos os perfis do lugar, também os que ninguém usa ainda (migração 79)
    plataforma_perfis({ p_alvo = null }, token) {
      exigirPlataforma(token);
      if (!p_alvo || (!S.org(p_alvo) && !S.camp(p_alvo))) erro('alvo_nao_existe');
      return B().perfis.filter((pf) => (pf.organizacao_id === p_alvo || pf.campanha_id === p_alvo) && !S.perfilOculto(null, pf))
        .map((pf) => ({ id: pf.id, nome: pf.nome, tipo: pf.tipo, fixo: !!pf.fixo })).sort((a, b) => b.fixo - a.fixo || a.nome.localeCompare(b.nome, 'pt-BR'));
    },
    plataforma_acesso_incluir({ p_alvo, p_nome, p_email, p_perfil }, token) {
      const pc = exigirPlataforma(token);
      const pf = perfil(p_perfil);
      if (!pf || (pf.organizacao_id !== p_alvo && pf.campanha_id !== p_alvo) || S.perfilOculto(null, pf)) erro('perfil_de_outro_lugar');
      const g = garantirConta(p_nome, p_email);
      if (B().membros.some((m) => m.conta === g.conta.email && (m.organizacao_id === p_alvo || m.campanha_id === p_alvo))) erro('ja_na_equipe', 'Esta conta já tem acesso aqui.');
      const m = { id: novoId('m'), conta: g.conta.email, campanha_id: pf.campanha_id || null, organizacao_id: pf.organizacao_id || null, perfil_id: pf.id, pessoa_id: null, regiao_id: null, ativo: true, criado_em: agoraIso() };
      B().membros.push(m);
      auditar({ conta: pc.conta }, 'plataforma_acesso_incluir', 'conta', g.conta.email, { acesso: m.id, perfil: pf.id, conta_nova: !!g.senha }, { campanha_id: m.campanha_id, organizacao_id: m.organizacao_id });
      return JSON.parse(JSON.stringify({ acesso: m.id, conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined, aviso_email: 'pedido' }));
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
      return { conta: co.email, senha_inicial: co.senha_inicial, aviso_email: 'pedido' };
    },
    plataforma_admin_incluir({ p_nome, p_email }, token) {
      const pc = exigirPlataforma(token);
      const g = garantirConta(p_nome, p_email);
      if (admin(g.conta.email)) erro('ja_administrador');
      const a = B().admins.find((x) => x.conta === g.conta.email);
      if (a) a.ativo = true; else B().admins.push({ conta: g.conta.email, desde: agoraIso(), ativo: true });
      auditar({ conta: pc.conta }, 'plataforma_admin_incluir', 'conta', g.conta.email, { conta_nova: !!g.senha });
      return JSON.parse(JSON.stringify({ conta: g.conta.email, conta_nova: !!g.senha, senha_inicial: g.senha || undefined, aviso_email: 'pedido' }));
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
    // 64 e-mails fictícios, os mesmos em toda visita: 1 a cada 5 horas, para as contas do exemplo
    plataforma_emails({ p_filtro = {}, p_pagina = 1 }, token) {
      exigirPlataforma(token);
      if (!ehObjeto(p_filtro) || Object.keys(p_filtro).some((k) => !['tipo', 'situacao', 'email'].includes(k))) erro('filtro_invalido', 'Este filtro não existe nos e-mails enviados.');
      const tipos = ['senha_codigo', 'acesso_novo', 'conta_nova', 'senha_codigo', 'senha_nova'], situacoes = { 9: 'falhou', 17: 'recusado_limite' }, contas = B().contas.map((x) => x.email);
      const todos = Array.from({ length: 64 }, (_, i) => ({ id: `em-${i}`, quando: new Date(Date.now() - (i * 5 + 0.2) * 36e5).toISOString(), tipo: tipos[i % 5], situacao: i ? situacoes[i % 23] || 'enviado' : 'pedido', email: contas[(i * 7) % contas.length] }));
      const achados = todos.filter((x) => ['tipo', 'situacao', 'email'].every((k) => !p_filtro[k] || x[k] === p_filtro[k])), pagina = Math.max(1, p_pagina || 1);
      return { ligado: true, pedidos_24h: todos.filter((x) => Date.now() - new Date(x.quando) < 864e5 && !/^(recusado_limite|nao_configurado)$/.test(x.situacao)).length, limite_24h: 80,
        total: achados.length, total_sem_filtro: todos.length, pagina, por_pagina: 50, paginas: Math.max(1, Math.ceil(achados.length / 50)),
        linhas: achados.slice((pagina - 1) * 50, pagina * 50).map(({ email, ...x }) => ({ ...x, motivo: x.situacao === 'falhou' ? 'sem_resposta' : null, para: `${email[0]}***@${email.split('@')[1]}` })) };
    },
    plataforma_historico({ p_filtro = {}, p_pagina = 1 }, token) {
      const pc = exigirPlataforma(token);
      for (const k of ['desde', 'ate']) if (p_filtro[k] && !/^\d{4}-\d{2}-\d{2}$/.test(p_filtro[k])) erro('filtro_invalido', 'Filtro inválido.');
      // detalhe só onde a conta também é membro (decisão D16 e TAREFA-A4, prova 4)
      const membroDe = (a) => B().membros.some((m) => m.conta === pc.conta.email && m.ativo !== false && ((a.campanha_id && m.campanha_id === a.campanha_id) || (a.organizacao_id && m.organizacao_id === a.organizacao_id)));
// @parte {
      // a permissão financeira de quem administra, no lugar da linha: própria ou pela organização
      const comGasto = new Set(B().membros.filter((m) => m.conta === pc.conta.email && m.ativo !== false && perfil(m.perfil_id).financeiro)
        .flatMap((m) => [m.campanha_id || m.organizacao_id, ...B().vinculos.filter((v) => v.organizacao_id === m.organizacao_id).map((v) => v.campanha_id)]));
      const ocultos = ocultosDe(null), pode = (a) => comGasto.has(a.campanha_id || a.organizacao_id);
// @parte }
      const h = B().auditoria
        .filter((a) => pode(a) || !deGasto(a, ocultos)) // @parte
        .filter((a) => (!p_filtro.acao || a.acao === p_filtro.acao) && (!p_filtro.alvo_tipo || a.alvo_tipo === p_filtro.alvo_tipo)
        && (!p_filtro.campanha || a.campanha_id === p_filtro.campanha) && (!p_filtro.organizacao || a.organizacao_id === p_filtro.organizacao)
        && (!p_filtro.desde || S.diaBr(new Date(a.quando)) >= p_filtro.desde) && (!p_filtro.ate || S.diaBr(new Date(a.quando)) <= p_filtro.ate))
        .sort((x, y) => new Date(y.quando) - new Date(x.quando)); // como o banco: do mais novo ao mais antigo
      const pg = Math.max(1, p_pagina || 1);
      return { total: h.length, pagina: pg, por_pagina: 50, linhas: h.slice((pg - 1) * 50, pg * 50).map((a) => JSON.parse(JSON.stringify({ quando: a.quando, quem: a.conta,
        campanha_id: a.campanha_id, organizacao_id: a.organizacao_id, acao: a.acao, alvo_tipo: a.alvo_tipo, completo: membroDe(a), alvo_id: membroDe(a) ? a.alvo_id : undefined,
        detalhe: !membroDe(a) ? undefined : pode(a) ? a.detalhe : semGasto(a, ocultos).detalhe // @parte
        // @publico detalhe: membroDe(a) ? a.detalhe : undefined
      }))) };
    },
  };
  return f;
}
