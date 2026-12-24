/* web/js/telas/gestao.js
   Gestão: 1 cartão por assunto que o perfil abre, com 1 número ou 1 situação e a medida. O cartão leva ao assunto; nele,
   "Voltar para Gestão". Os cartões aparecem na hora, e cada número chega depois, até 4 chamadas ao mesmo tempo.
   Assunto marcado no perfil que o banco só abre para Acesso total não vira cartão: a nota embaixo diz o motivo e o que fazer. */
import dados from '../dados.js';
import { fNum, fReais, fLista } from '../formato.js';
import { esc, html } from '../util.js';
import { icone } from '../componentes/icones.js';
import { TELAS } from '../rotas-app.js';
import { organizacaoVisivel } from '../apresentacao.js';
import { emLotes } from './rede-dados.js';
import { planilhasDoPerfil } from './planilhas.js';

const conta = (n, um, varios) => [fNum(n), n === 1 ? um : varios];
const ativos = (l) => l.filter((x) => x.ativo !== false).length;
const acessos = async (ctx) => conta(ativos(await dados.equipe_listar(ctx.acesso)), 'acesso ativo', 'acessos ativos');
// chave da tela -> [número ou situação, medida]
const RESUMO = {
  equipe: acessos,
  acessos,
  perfis: async (ctx) => conta((await dados.perfil_listar(ctx.acesso)).length, 'perfil', 'perfis'),
  metas: async (ctx) => conta((await dados.meta_listar(ctx.acesso)).length, 'meta', 'metas'),
  simular: async (ctx) => conta((await dados.cenario_listar(ctx.acesso)).length, 'cenário', 'cenários'),
  aliados: async (ctx) => conta((await dados.aliado_listar(ctx.acesso)).length, 'aliado', 'aliados'),
  gastos: async (ctx) => [fReais((await dados.gasto_listar(ctx.acesso)).totais.saldo), 'a pagar'],
  planilhas: async (ctx) => conta(planilhasDoPerfil(ctx).length, 'planilha para baixar', 'planilhas para baixar'),
  historico: async (ctx) => conta((await dados.historico_listar(ctx.acesso, {}, 1)).total, 'registro', 'registros'),
  ajustes: async (ctx) => ((await dados.campanha_abrir(ctx.acesso)).situacao === 'ativa' ? ['Ativa', 'recebe cadastros'] : ['Suspensa', 'não recebe cadastros']),
  frente: async (ctx) => { const o = organizacaoVisivel({ acesso: ctx }); return o ? ['Ligada', `a ${o}`] : ['Sem nome', 'de organização à vista']; },
  marca: async (ctx) => ({ marca: ['A marca', 'aparece no convite'], responsavel: ['O responsável', 'aparece no convite'], nada: ['Nada', 'aparece no convite'] })[(await dados.organizacao_resumo(ctx.acesso)).exibicao] || ['A marca', 'aparece no convite'],
  plataforma_admins: async () => conta(ativos(await dados.plataforma_acessos(null)), 'administrador', 'administradores'),
  plataforma_acessos: async () => { const [r, { semRepetir }] = await Promise.all([dados.plataforma_resumo(), import('./plataforma.js')]); return conta(r.organizacoes.length + semRepetir(r).length, 'organização ou candidatura', 'organizações e candidaturas'); },
  plataforma_historico: async () => conta((await dados.plataforma_historico({}, 1)).total, 'registro', 'registros'),
};

export async function telaGestao(alvo, ctx) {
  const { gestao, negadas } = ctx.casca;
  const lista = html('<nav class="gestao" aria-label="Assuntos de Gestão"></nav>');
  for (const k of gestao) {
    const t = TELAS[k];
    lista.append(html(`<a class="cartao" href="#/${k}" data-cartao="${k}"><span class="ic">${icone(t.icone || k)}</span><b>${esc(t.nome)}</b><span class="resumo" aria-busy="true"><span class="linha-e"></span></span><span class="apoio">${esc(t.texto)}</span></a>`));
  }
  alvo.replaceChildren(html('<h1>Gestão</h1>'), lista);
  if (negadas.length) {
    alvo.append(html(`<section class="cartao nota-perfil" data-negadas><h2>Assuntos que o seu perfil ainda não abre</h2><p>O seu perfil tem ${esc(fLista(negadas.map((k) => TELAS[k].nome)))}. O banco só abre estes assuntos para o perfil Acesso total.</p><p class="apoio">O que fazer: peça a quem coordena a campanha para trocar o seu perfil por Acesso total.</p></section>`));
  }
  emLotes(gestao, async (k) => {
    const r = lista.querySelector(`[data-cartao="${k}"] .resumo`);
    try {
      const [valor, medida] = await RESUMO[k](ctx);
      r.innerHTML = `<span class="valor">${esc(valor)}</span> <span class="medida">${esc(medida)}</span>`;
    } catch (e) {
      if (e.codigo === 'sessao_invalida') return;
      r.innerHTML = '<span class="medida">O número não carregou. Toque para abrir.</span>';
    }
    r.removeAttribute('aria-busy');
  });
}
