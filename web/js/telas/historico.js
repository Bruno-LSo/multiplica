/* web/js/telas/historico.js
   Histórico (historico_listar): quem fez o quê e quando, em frase. Filtros: ação, tipo e período.
   Baixar planilha leva o filtro ligado; quando o banco corta, a tela e o nome do arquivo dizem.
   A mesma lista serve à candidatura, à organização e à plataforma (plataforma_historico).
   Sem detalhe (a plataforma vê o detalhe só onde também é membro), a frase diz só a ação. */
import dados from '../dados.js';
import { esc, html, fDataHora, fReais, fNum } from '../util.js';
import { Painel } from '../componentes/cabecalho.js';
import { LIMITE_HISTORICO, gravarArquivo } from './baixar-lista.js';
import { AJUDAS } from './ajudas.js';

// o que cada ação do banco quer dizer, em frase
export const ACOES = {
  entrar: 'entrou na Multiplica',
  entrar_falha: 'tentou entrar e não conseguiu',
  sair: 'saiu da Multiplica',
  senha_troca: 'trocou a própria senha',
  senha_nova: 'gerou uma senha nova para um acesso',
  equipe_incluir: 'incluiu um acesso na equipe',
  equipe_mudar: 'mudou um acesso da equipe',
  perfil_criar: 'criou um perfil',
  perfil_mudar: 'mudou um perfil',
  gasto_incluir: 'incluiu um gasto',
  gasto_mudar: 'corrigiu um gasto',
  gasto_aprovar: 'aprovou um gasto',
  pagamento_incluir: 'registrou um pagamento',
  link_criar: 'criou um convite',
  link_desativar: 'pausou um convite',
  link_reativar: 'reativou um convite',
  planilha: 'baixou uma planilha',
  pessoa_registrar_contato: 'registrou um contato',
  pessoa_marcar_confirmado: 'marcou celular confirmado',
  pessoa_marcar_pendente: 'marcou celular a confirmar',
  pessoa_mudar_papel: 'mudou o papel de pessoas',
  pessoa_remover: 'tirou pessoas da rede',
  pessoa_baixar_planilha: 'baixou uma planilha de pessoas',
  pessoa_trocar_indicador: 'trocou quem trouxe uma pessoa',
  pessoa_nome_exibicao: 'mudou o nome que aparece de uma pessoa',
  regiao_criar: 'criou uma região',
  regiao_mudar: 'mudou uma região',
  regiao_municipio_incluir: 'incluiu cidades numa região',
  regiao_municipio_tirar: 'tirou cidades de uma região',
  titular_atender: 'atendeu um pedido de exclusão',
  titular_listar: 'abriu os pedidos de exclusão',
  titular_pedir: 'recebeu um pedido do titular',
  titular_pedir_sem_par: 'recebeu um pedido do titular que não confere',
  organizacao_ajustar: 'mudou o que aparece no convite',
  organizacao_campanha_incluir: 'ligou uma candidatura à organização',
  organizacao_candidatura_criar: 'criou uma candidatura',
  organizacao_candidatura_ajustar: 'mudou os dados de uma candidatura',
  conta_nome_mudar: 'mudou o nome que aparece',
  campanha_ajustar: 'mudou os ajustes da candidatura',
  meta_gravar: 'gravou uma meta',
  meta_tirar: 'tirou uma meta',
  aliado_gravar: 'gravou um aliado',
  aliado_tirar: 'tirou um aliado',
  cenario_gravar: 'gravou um cenário',
  cenario_tirar: 'tirou um cenário',
  plataforma_iniciar: 'iniciou a plataforma',
  plataforma_organizacao_criar: 'criou uma organização',
  plataforma_organizacao_mudar: 'mudou uma organização',
  plataforma_candidatura_mudar: 'mudou uma candidatura',
  plataforma_acesso_incluir: 'incluiu um acesso',
  plataforma_acesso_tirar: 'tirou um acesso',
  plataforma_admin_incluir: 'incluiu um administrador da plataforma',
  plataforma_admin_tirar: 'tirou um administrador da plataforma',
};
export const TIPOS = [['membro', 'Acesso da equipe'], ['perfil', 'Perfil'], ['gasto', 'Gasto'], ['link', 'Link'], ['planilha', 'Planilha'], ['pessoa', 'Pessoa'],
  ['regiao', 'Região'], ['pedido_titular', 'Pedido do titular'], ['meta', 'Meta'], ['aliado', 'Aliado'], ['cenario', 'Cenário'],
  ['organizacao', 'Organização'], ['campanha', 'Candidatura'], ['conta', 'Conta']];
const PLANILHAS = { pessoas: 'de pessoas', numeros: 'de números', liderancas: 'de lideranças', links: 'de links', gastos: 'de gastos', equipe: 'da equipe', historico: 'do histórico' };
const EXIBICAO = { marca: 'a marca', responsavel: 'o nome do responsável', nada: 'nada' };
// versão 5: o banco grava antes e depois só do que mudou; na Frente, sem partido nem número
const DADOS_CANDIDATURA = { partido_sigla: 'partido', cargo: 'cargo', ufs: 'estado', municipio: 'cidade', numero: 'número' };
const mudados = (d) => Object.keys(d.depois || {}).map((k) => DADOS_CANDIDATURA[k]).filter(Boolean).join(', ');

// a ação com o detalhe que ajuda a entender; sem detalhe, só a ação
function acaoComDetalhe(l) {
  const d = l.detalhe;
  const base = ACOES[l.acao] || `fez a ação ${String(l.acao || '').replace(/_/g, ' ')}`;
  if (!d || typeof d !== 'object') return base;
  switch (l.acao) {
    case 'gasto_incluir': return d.valor_combinado ? `${base} de ${fReais(d.valor_combinado)}` : base;
    case 'gasto_mudar': { // versão 4: o banco grava antes e depois
      const v = d.depois ? d.depois.valor_combinado : d.valor_combinado;
      return typeof v === 'number' ? `${base}: valor combinado agora é ${fReais(v)}` : base;
    }
    case 'pagamento_incluir': return d.valor ? `${base} de ${fReais(d.valor)}` : base;
    case 'planilha': return `baixou a planilha ${PLANILHAS[l.alvo_id] || ''}${Number.isInteger(d.linhas) ? `, com ${fNum.format(d.linhas)} ${d.linhas === 1 ? 'linha' : 'linhas'}` : ''}`.replace(' ,', ',');
    case 'link_criar': case 'link_desativar': case 'link_reativar': return l.alvo_id ? `${base}: ${l.alvo_id}` : base;
    case 'equipe_mudar':
      if (d.ativo === false) return 'desativou um acesso da equipe';
      if (d.ativo === true) return 'reativou um acesso da equipe';
      return d.perfil ? 'trocou o perfil de um acesso da equipe' : base;
    case 'perfil_criar': return d.nome ? `criou o perfil ${d.nome}` : base;
    case 'organizacao_ajustar': return d.exibicao ? `${base}: agora mostra ${EXIBICAO[d.exibicao] || d.exibicao}` : base;
    case 'organizacao_candidatura_criar': return d.nome_urna ? `criou a candidatura de ${d.nome_urna}` : base;
    case 'plataforma_organizacao_criar': return d.nome ? `criou a organização ${d.nome}` : base;
    case 'plataforma_organizacao_mudar': return d.ativo === false ? 'desativou uma organização' : d.ativo === true ? 'ativou uma organização' : base;
    case 'plataforma_candidatura_mudar':
      if (mudados(d)) return `mudou os dados de uma candidatura: ${mudados(d)}`;
      return d.situacao ? `mudou a situação de uma candidatura para ${d.situacao}` : base;
    case 'organizacao_candidatura_ajustar': return mudados(d) ? `${base}: ${mudados(d)}` : base;
    case 'pessoa_mudar_papel': return base;
    default: return base;
  }
}

// frase de uma linha: quem, o quê. O quando fica na coluna ao lado.
export function fraseHistorico(l) {
  // o nome que aparece, como o banco devolve; sem ele, o e-mail
  const quem = l.nome || l.quem || 'Uma conta sem login';
  return `${quem} ${acaoComDetalhe(l)}.`;
}

const dataBr = (iso) => fDataHora.format(new Date(iso)).replace(', ', ' às ');
// período relativo a hoje, calculado na hora (nunca data fixa)
const PERIODOS = [['1', 'Hoje'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias']];
const desdeDe = (dias) => { const d = new Date(Date.now() - (Number(dias) - 1) * 86400000); return d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); };

// a planilha traz a frase da tela e as partes dela, para filtrar no Excel
const COLUNAS = [{ nome: 'Quando', valor: (l) => dataBr(l.quando) }, { nome: 'Quem', valor: (l) => l.nome || l.quem || 'Uma conta sem login' }, { nome: 'O que aconteceu', valor: fraseHistorico }, { nome: 'Tipo', valor: (l) => (TIPOS.find(([k]) => k === l.alvo_tipo) || [, l.alvo_tipo || ''])[1] }];

// o Histórico da candidatura, da organização e da plataforma. buscar(filtro, pagina) chama historico_listar ou
// plataforma_historico. ler(filtro, total) traz as linhas da planilha, até o limite. extras: filtros a mais.
export function PainelHistorico({ ctx, params, ajuda, buscar, ler, limite, extras = [] }) {
  let semFiltro = null, total = 0;
  const nota = html('<div class="antes" aria-live="polite"></div>');
  const paraBanco = (f) => {
    const filtro = {};
    for (const c of ['acao', 'alvo_tipo', ...extras.map((e) => e.campo)]) if (f[c]) filtro[c] = f[c];
    if (f.periodo) filtro.desde = desdeDe(f.periodo);
    return filtro;
  };
  const fonte = async (f, pagina) => {
    const filtro = paraBanco(f), ativo = Object.keys(filtro).length > 0;
    const [r, todos] = await Promise.all([buscar(filtro, pagina), ativo && semFiltro === null ? buscar({}, 1) : null]);
    if (!ativo) semFiltro = r.total; else if (todos) semFiltro = todos.total;
    total = r.total;
    nota.innerHTML = total > limite ? `<p class="nota-corte" data-corte>A planilha leva até ${fNum.format(limite)} linhas por arquivo, as mais novas. Esta lista tem ${fNum.format(total)}. Filtre por ação, tipo ou período e baixe em partes.</p>` : '';
    return { total, total_sem_filtro: semFiltro ?? total, pagina: r.pagina, paginas: Math.max(1, Math.ceil(total / (r.por_pagina || 50))),
      linhas: r.linhas.map((l, i) => ({ ...l, id: `${l.quando}-${i}` })) };
  };
  return Painel({ ctx, params, nome: 'Histórico', ajuda, medida: ['registro', 'registros'], fonte, antes: nota,
    escolhas: [{ campo: 'acao', nome: 'Ação', opcoes: Object.entries(ACOES).map(([k, v]) => [k, v[0].toUpperCase() + v.slice(1)]) },
      { campo: 'alvo_tipo', nome: 'Tipo', opcoes: TIPOS }, { campo: 'periodo', nome: 'Período', opcoes: PERIODOS }, ...extras],
    baixar: async (f) => { const linhas = await ler(paraBanco(f), total); gravarArquivo({ nome: 'historico', titulo: 'Histórico', colunas: COLUNAS, linhas, total: Math.max(total, linhas.length) }); },
    colunas: [{ campo: 'quando', nome: 'Quando', formato: (l) => esc(dataBr(l.quando)) },
      // endereço (palavras com hífen) desce inteiro para a linha de baixo, em vez de quebrar no hífen
      { campo: 'frase', nome: 'O que aconteceu', principal: true, formato: (l) => esc(fraseHistorico(l)).replace(/[a-z0-9]+(?:-[a-z0-9]+){2,}\.?/g, '<span class="inteiro">$&</span>') }] });
}

export async function telaHistorico(alvo, ctx, params) {
  alvo.replaceChildren(PainelHistorico({ ctx, params, ajuda: AJUDAS.historico, limite: LIMITE_HISTORICO,
    buscar: (f, p) => dados.historico_listar(ctx.acesso, f, p), ler: async (f) => (await dados.planilha(ctx.acesso, 'historico', f)).linhas || [] }));
}
