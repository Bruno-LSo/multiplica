/* web/js/telas/gestao.js
   Gestão: 1 cartão por assunto que o perfil abre, com 1 número ou 1 situação e a medida. O cartão leva ao assunto; nele,
   "Voltar para Gestão". "E-mails enviados", da plataforma, abre em janela. Os cartões aparecem na hora, e os números chegam juntos, em 1 chamada (gestao_resumo). O cartão que
   o banco não trouxe sai: o perfil não abre o assunto.
   Assunto marcado no perfil que só o Acesso total abre não vira cartão: a nota embaixo diz o motivo e o que fazer. */
import dados from '../dados.js';
import { fNum, fLista, plural } from '../formato.js';
import { esc, html } from '../util.js';
import { icone } from '../componentes/icones.js';
import { Estado } from '../componentes/estado.js';
import { TELAS } from '../rotas-app.js';
import { EXTRAS } from '../extras.js';
import { planilhasDoPerfil } from './planilhas.js';

const conta = (n, um, varios) => [fNum(n), n === 1 ? um : varios];
const contar = (um, varios) => (x) => conta(x.valor, um, varios);
const acessos = (x) => { const [n, m] = conta(x.valor, 'acesso ativo', 'acessos ativos'); return [n, m, x.pedidos ? plural(x.pedidos, 'pedido de acesso', 'pedidos de acesso') : '']; };
// chave do cartão -> o que mostrar: [número ou situação, medida, outra linha]
const RESUMO = {
  equipe: acessos, acessos,
  perfis: contar('perfil', 'perfis'), metas: contar('meta', 'metas'), simular: contar('cenário', 'cenários'), aliados: contar('aliado', 'aliados'),
  planilhas: contar('planilha para baixar', 'planilhas para baixar'),
  historico: contar('registro', 'registros'), plataforma_historico: contar('registro', 'registros'),
  ajustes: (x) => (x.situacao === 'ativa' ? ['Ativa', 'recebe cadastros'] : ['Suspensa', 'não recebe cadastros']),
  frente: (x) => { const nomes = x.lista.map((o) => o.nome).filter(Boolean); return x.ligada ? ['Ligada', nomes.length ? `a ${fLista(nomes)}` : 'a uma organização'] : ['Não ligada', 'a uma organização']; },
  marca: (x) => [{ marca: 'A marca', responsavel: 'O responsável', nada: 'Nada' }[x.exibicao], 'aparece no convite'],
  plataforma_admins: contar('administrador', 'administradores'),
  plataforma_acessos: contar('organização ou candidatura', 'organizações e candidaturas'),
  emails: (x) => [fNum(x.valor), `de ${fNum(x.limite)} e-mails do limite de 24 horas`],
};
// assunto que abre em janela, sem tela própria. O banco com menos de 88 migrações não tem a função: o cartão sai
const JANELAS = { plataforma: [{ chave: 'emails', acao: 'emails-enviados', nome: 'E-mails enviados', icone: 'email', texto: 'Tipo, situação, data e hora de cada envio.', abrir: (b) => import('./emails-enviados.js').then((m) => m.janelaEmails(b)) }] };
const emails = () => dados.plataforma_emails({}, 1).then((r) => ({ valor: r.pedidos_24h, limite: r.limite_24h }), (e) => { if (e.codigo === 'funcao_ausente') return null; throw e; });
// a plataforma não tem gestao_resumo: 1 chamada por cartão
async function daPlataforma() {
  const [admins, r, h, e] = await Promise.all([dados.plataforma_acessos(null), dados.plataforma_resumo(), dados.plataforma_historico({}, 1), emails()]);
  return { plataforma_admins: { valor: admins.filter((a) => a.ativo).length }, plataforma_acessos: { valor: r.totais.organizacoes + r.totais.candidaturas }, plataforma_historico: { valor: h.total }, emails: e };
}
async function daCandidatura(ctx) {
  const r = await dados.gestao_resumo(ctx.acesso);
  return { ...r, planilhas: { valor: planilhasDoPerfil(ctx, (p) => !p.cartao || p.cartao in r).length } };
}

export async function telaGestao(alvo, ctx) {
  const { gestao, negadas } = ctx.casca;
  const lista = html('<nav class="gestao" aria-label="Assuntos de Gestão"></nav>');
  for (const k of gestao) {
    const t = TELAS[k];
    lista.append(html(`<a class="cartao" href="#/${k}" data-cartao="${k}"><span class="ic">${icone(t.icone || k)}</span><b>${esc(t.nome)}</b><span class="resumo" aria-busy="true"><span class="linha-e"></span></span><span class="apoio">${esc(t.texto)}</span></a>`));
  }
  for (const t of JANELAS[ctx.tipo] || []) {
    const b = html(`<button type="button" class="cartao" data-cartao="${t.chave}" data-acao="${t.acao}" aria-haspopup="dialog"><span class="ic">${icone(t.icone)}</span><b>${esc(t.nome)}</b><span class="resumo" aria-busy="true"><span class="linha-e"></span></span><span class="apoio">${esc(t.texto)}</span></button>`);
    b.addEventListener('click', () => t.abrir(b));
    lista.append(b);
  }
  alvo.replaceChildren(html('<h1>Gestão</h1>'), lista);
  if (negadas.length) {
    alvo.append(html(`<section class="cartao nota-perfil" data-negadas><h2>Assuntos que o seu perfil ainda não abre</h2><p>O seu perfil tem ${esc(fLista(negadas.map((k) => TELAS[k].nome)))}. Só o perfil Acesso total abre ${negadas.length === 1 ? 'este assunto' : 'estes assuntos'}.</p><p class="apoio">O que fazer: peça a quem coordena a campanha para trocar o seu perfil por Acesso total.</p></section>`));
  }
  const resumos = [...lista.querySelectorAll('.resumo')];
  // sem os números, os cartões continuam abrindo: 1 quadro diz o que houve
  let quadro = null;
  const carregar = () => (ctx.tipo === 'plataforma' ? daPlataforma() : daCandidatura(ctx)).then((r) => {
    quadro?.remove();
    for (const el of resumos) {
      const cartao = el.closest('.cartao'), k = cartao.dataset.cartao;
      if (!r[k]) { cartao.remove(); continue; }
      const [valor, medida, outra] = (EXTRAS.resumo[k] || RESUMO[k])(r[k]);
      el.innerHTML = `<span class="valor">${esc(valor)}</span> <span class="medida">${esc(medida)}</span>${outra ? ` <span class="medida outra">${esc(outra)}</span>` : ''}`;
      el.removeAttribute('aria-busy');
    }
  }).catch((e) => {
    if (e.codigo === 'sessao_invalida') return;
    for (const el of resumos) { el.replaceChildren(); el.removeAttribute('aria-busy'); }
    const novo = Estado.falha(e, () => { for (const el of resumos) { el.innerHTML = '<span class="linha-e"></span>'; el.setAttribute('aria-busy', 'true'); } carregar(); }, 'os números de Gestão');
    if (quadro?.isConnected) quadro.replaceWith(novo); else lista.before(novo);
    quadro = novo;
  });
  carregar();
}
