/* web/js/telas/historico.js
   Histórico (historico_listar): quem fez o quê e quando, em frase. Filtros: ação, tipo e período.
   Baixar planilha leva o filtro ligado; quando a lista passa do limite do arquivo, a tela diz e oferece o período.
   A mesma lista serve à candidatura, à organização e à plataforma (plataforma_historico).
   fora_da_area (banco na 65): quantas pessoas da linha estão fora da área de quem pede.
   Sem detalhe (completo falso: a plataforma onde não é membro, ou o perfil que não vê nomes), a frase diz só a ação. */
import dados from '../dados.js';
import { NOME_PRODUTO } from '../config.js';
import { fNum, diaDe, fDataHoraFrase, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { LIMITE_HISTORICO, gravarArquivo, janelaPeriodo } from './baixar-lista.js';
import { AJUDAS } from './ajudas.js';
import { EXTRAS, comExtras } from '../extras.js';

// o que cada ação do banco quer dizer, em frase
export const ACOES = {
  entrar: `entrou na ${NOME_PRODUTO}`,
  entrar_falha: 'tentou entrar e não conseguiu',
  sair: `saiu da ${NOME_PRODUTO}`,
  senha_troca: 'trocou a própria senha',
  senha_codigo_pedir: 'pediu um código para criar a senha',
  senha_codigo_falha: 'digitou um código de senha que não valeu',
  senha_codigo_usar: 'criou a própria senha com o código do e-mail',
  senha_nova: 'gerou uma senha nova para um acesso',
  equipe_incluir: 'incluiu um acesso na equipe',
  equipe_mudar: 'mudou um acesso da equipe',
  equipe_pedir: 'pediu acesso pelo link de equipe',
  equipe_pedido_aprovar: 'aprovou um pedido de acesso',
  equipe_pedido_recusar: 'recusou um pedido de acesso',
  cadastro_dado_repetido: 'se cadastrou com um dado que outra pessoa da rede já tem',
  perfil_criar: 'criou um perfil',
  perfil_mudar: 'mudou um perfil',
  link_criar: 'criou um convite',
  link_desativar: 'pausou um convite',
  link_reativar: 'reativou um convite',
  link_mudar: 'mudou um convite',
  link_final_mudar: 'mudou o final do link do convite',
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
  titular_autorizar_mensagens: 'autorizou mensagens de novo, pelo convite',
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
const TIPOS_COMUNS = [['membro', 'Acesso da equipe'], ['pedido_acesso', 'Pedido de acesso'], ['perfil', 'Perfil'], ['link', 'Link'], ['planilha', 'Planilha'], ['pessoa', 'Pessoa'],
  ['regiao', 'Região'], ['pedido_titular', 'Pedido do titular'], ['meta', 'Meta'], ['aliado', 'Aliado'], ['cenario', 'Cenário'],
  ['organizacao', 'Organização'], ['campanha', 'Candidatura'], ['conta', 'Conta']];
const PLANILHAS = { pessoas: 'de pessoas', numeros: 'de números', liderancas: 'de lideranças', links: 'de links', equipe: 'da equipe', acessos: 'de acessos', perfis: 'de perfis', metas: 'de metas', cenarios: 'de cenários', aliados: 'de aliados', administradores: 'de administradores', historico: 'do histórico' };
const tipos = () => comExtras(TIPOS_COMUNS, EXTRAS.historico.tipos);
const APAGADO = '[apagado]'; // o que a exclusão do titular tirou da trilha
const EXIBICAO = { marca: 'a marca', responsavel: 'o nome do responsável', nada: 'nada' };
// versão 5: o banco grava antes e depois só do que mudou; na Frente, sem partido nem número
const DADOS_CANDIDATURA = { partido_sigla: 'partido', cargo: 'cargo', ufs: 'estado', municipio: 'cidade', numero: 'número', eleicao_ano: 'ano da eleição' };
const mudados = (d) => Object.keys(d.depois || {}).map((k) => DADOS_CANDIDATURA[k]).filter(Boolean).join(', ');

// a ação com o detalhe que ajuda a entender; sem detalhe, só a ação
function acaoComDetalhe(l) {
  const d = l.detalhe && typeof l.detalhe === 'object' ? Object.fromEntries(Object.entries(l.detalhe).filter(([, v]) => v !== APAGADO)) : null;
  const base = EXTRAS.historico.acoes[l.acao] || ACOES[l.acao] || `fez a ação ${String(l.acao || '').replace(/_/g, ' ')}`;
  if (!d) return base;
  if (EXTRAS.historico.frases[l.acao]) return EXTRAS.historico.frases[l.acao](d, base);
  switch (l.acao) {
    case 'planilha': return `baixou a planilha ${EXTRAS.historico.planilhas[l.alvo_id] || PLANILHAS[l.alvo_id] || ''}${Number.isInteger(d.linhas) ? `, com ${plural(d.linhas, ...(l.alvo_id === 'cenarios' ? ['cenário', 'cenários'] : ['linha', 'linhas']))}` : ''}${d.em_paginas ? ', em páginas' : ''}`.replace(' ,', ',');
    case 'link_criar': case 'link_desativar': case 'link_reativar': case 'link_mudar': return l.alvo_id && l.alvo_id !== APAGADO ? `${base}: ${l.alvo_id}` : base;
    case 'link_final_mudar': return d.antes && d.depois ? `${base}: de ${d.antes} para ${d.depois}` : base;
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

// completo falso: o banco não diz quem fez
const quemFez = (l) => l.nome || l.quem || (l.completo === false ? 'Alguém' : 'Uma conta sem login');

// frase de uma linha: quem, o quê. O quando fica na coluna ao lado.
export function fraseHistorico(l) {
  // o nome que aparece, como o banco devolve; sem ele, o e-mail
  const quem = quemFez(l);
  const frase = `${quem} ${acaoComDetalhe(l)}`.replace(/pessoa (de )?fora da sua área/i, 'pessoa de fora da sua área'), n = l.fora_da_area;
  // o perfil restrito: a ação continua, sem dizer quem saiu da área dele. "Pessoa de fora da sua área" é o termo de todas as telas
  return `${frase}${n && !frase.includes('de fora da sua área') ? `: ${n === 1 ? 'pessoa' : `${fNum(n)} pessoas`} de fora da sua área` : ''}.`;
}

// período relativo a hoje, calculado na hora (nunca data fixa)
const PERIODOS = [['1', 'Hoje'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias']];
const desdeDe = (dias) => diaDe(Date.now() - (Number(dias) - 1) * 86400000);

// a planilha traz a frase da tela e as partes dela, para filtrar no Excel
export const COLUNAS = [{ nome: 'Quando', valor: (l) => fDataHoraFrase(l.quando) }, { nome: 'Quem', valor: quemFez }, { nome: 'O que aconteceu', valor: fraseHistorico }, { nome: 'Tipo', valor: (l) => nomeDe(tipos(), l.alvo_tipo || '') }];

// o Histórico da candidatura, da organização e da plataforma. buscar(filtro, pagina) chama historico_listar ou
// plataforma_historico. ler(filtro) traz { linhas, total } da planilha, até o limite. extras: filtros a mais.
export function PainelHistorico({ ctx, params, ajuda, buscar, ler, limite, extras = [] }) {
  let semFiltro = null;
  const nota = html('<div class="antes" aria-live="polite"></div>');
  const paraBanco = (f) => {
    const filtro = {};
    for (const c of ['acao', 'alvo_tipo', ...extras.map((e) => e.campo)]) if (f[c]) filtro[c] = f[c];
    if (f.periodo) filtro.desde = desdeDe(f.periodo);
    return filtro;
  };
  const baixar = async (filtro) => { const { linhas, total } = await ler(filtro); gravarArquivo({ nome: 'historico', titulo: 'Histórico', colunas: COLUNAS, linhas, total }); };
  const fonte = async (f, pagina) => {
    const filtro = paraBanco(f), ativo = Object.keys(filtro).length > 0;
    const [r, todos] = await Promise.all([buscar(filtro, pagina), ativo && semFiltro === null ? buscar({}, 1) : null]);
    if (!ativo) semFiltro = r.total; else if (todos) semFiltro = todos.total;
    if (r.total > limite) {
      const p = html(`<p class="nota-corte" data-corte>A planilha leva até ${fNum(limite)} linhas por arquivo, as mais novas. Esta lista tem ${fNum(r.total)}. </p>`);
      p.append(botaoAcao('Baixar por período', 'baixar-periodo', (b) => janelaPeriodo({ origem: b, baixar: (dias) => baixar({ ...filtro, ...dias }) }), 'bt link'));
      nota.replaceChildren(p);
    } else nota.replaceChildren();
    return { total: r.total, total_sem_filtro: semFiltro ?? r.total, pagina: r.pagina, paginas: Math.max(1, Math.ceil(r.total / (r.por_pagina || 50))),
      linhas: r.linhas.map((l, i) => ({ ...l, id: `${l.quando}-${i}` })) };
  };
  return Painel({ ctx, params, nome: 'Histórico', ajuda, medida: ['registro', 'registros'], fonte, antes: nota, oQue: 'o Histórico',
    escolhas: [{ campo: 'acao', nome: 'Ação', opcoes: Object.entries({ ...ACOES, ...EXTRAS.historico.acoes }).map(([k, v]) => [k, v[0].toUpperCase() + v.slice(1)]) },
      { campo: 'alvo_tipo', nome: 'Tipo', opcoes: tipos() }, { campo: 'periodo', nome: 'Período', opcoes: PERIODOS }, ...extras],
    baixar: (f) => baixar(paraBanco(f)),
    colunas: [{ campo: 'quando', nome: 'Quando', data: true, formato: (l) => esc(fDataHoraFrase(l.quando)) },
      // endereço (palavras com hífen) desce inteiro para a linha de baixo, em vez de quebrar no hífen
      { campo: 'frase', nome: 'O que aconteceu', principal: true, formato: (l) => esc(fraseHistorico(l)).replace(/[a-z0-9]+(?:-[a-z0-9]+){2,}\.?/g, '<span class="inteiro">$&</span>') }] });
}

export async function telaHistorico(alvo, ctx, params) {
  alvo.replaceChildren(PainelHistorico({ ctx, params, ajuda: AJUDAS.historico, limite: LIMITE_HISTORICO,
    buscar: (f, p) => dados.historico_listar(ctx.acesso, f, p), ler: (f) => dados.planilha(ctx.acesso, 'historico', f) }));
}
