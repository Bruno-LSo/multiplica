/* web/js/telas/metas.js
   Metas da candidatura, de região, de cidade e da rede de uma pessoa (meta_listar, meta_gravar, meta_tirar), com a barra.
   O número de cada meta abre a lista com o mesmo total. Quem não edita os ajustes só lê. */
import dados from '../dados.js';
import { fNum, fPercentual, fData, mascaraInteiro, lerInteiro, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { ligarCombo, buscarPessoa, buscarCidade } from '../campos/combo.js';
import { parteDaMeta } from '../regras.js';
import { encherFaixa } from '../efeitos.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { baixadorLocal } from './baixar-lista.js';
import { planilhaDe } from './planilhas.js';
import { AJUDAS } from './ajudas.js';
import { recarregador } from './recarregar.js';
import { fraseDoRitmo } from './ritmo.js';

const ALVOS = [['campanha', 'A candidatura inteira'], ['regiao', 'Uma região'], ['municipio', 'Uma cidade'], ['pessoa', 'A rede de uma pessoa']];
const DE = [['campanha', 'Candidatura'], ['regiao', 'Região'], ['municipio', 'Cidade'], ['pessoa', 'Rede de uma pessoa']];
const nomeDaMeta = (m) => (m.alvo_tipo === 'campanha' ? 'Candidatura inteira' : m.alvo_nome || 'Pessoa da rede');
const parte = (m) => (m.pessoas ? parteDaMeta(m.atual, m.pessoas) : 0);

export async function telaMetas(alvo, ctx, params) {
  const metas = await dados.meta_listar(ctx.acesso);
  const muda = ctx.pode.ajustes;
  const recarregar = recarregador(telaMetas, alvo, ctx);
  let campanha = null; // lida 1 vez por tela aberta
  const abrir = async (b, meta = null) => {
    try { campanha ||= await dados.campanha_abrir(ctx.acesso); janelaMeta({ ctx, campanha, meta, origem: b, depois: recarregar }); } catch (e) { avisar(`Não foi possível abrir a meta. ${e.message}`); }
  };
  const tipos = DE.filter(([k]) => metas.some((m) => m.alvo_tipo === k));
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Metas', ajuda: AJUDAS.metas, medida: ['meta', 'metas'], busca: 'Buscar pelo nome', classe: 'metas',
    linhas: metas.map((m) => ({ ...m, nome: nomeDaMeta(m), situacao: m.atual >= m.pessoas ? 'batida' : 'aberta' })),
    toques: [{ campo: 'situacao', valor: 'aberta', nome: 'Em andamento' }, { campo: 'situacao', valor: 'batida', nome: 'Batidas' }],
    escolhas: tipos.length > 1 ? [{ campo: 'alvo_tipo', nome: 'Tipo', opcoes: tipos }] : [],
    botoes: muda ? [botaoAcao('Incluir meta', 'incluir-meta', (b) => abrir(b))] : [],
    baixar: baixadorLocal({ nome: 'metas', titulo: 'Metas', colunas: planilhaDe('metas').colunas, ler: () => dados.planilha(ctx.acesso, 'metas') }),
    cartao: (m) => {
      const ritmo = fraseDoRitmo({ total: m.atual, meta: m.pessoas, entradas7: m.entradas_7d, dias: m.dias_restantes });
      const li = html(`<article class="cartao meta-item" data-meta="${esc(m.id)}"><div class="cab"><b>${esc(m.nome)}</b><span class="apoio">${esc([nomeDe(DE, m.alvo_tipo), m.ate ? `Até ${fData(m.ate)}` : 'Sem prazo'].join('. '))}.</span></div>
        <span class="meta-linha"><button type="button" class="bt link num-bt" data-atual="${m.atual}" aria-label="Ver ${esc(plural(m.atual, 'pessoa', 'pessoas'))} de ${esc(m.nome)}">${esc(plural(m.atual, 'pessoa', 'pessoas'))}</button><span>Meta: ${esc(plural(m.pessoas, 'pessoa', 'pessoas'))}. ${fPercentual(parte(m))} da meta.</span></span>
        <span class="meta-barra" aria-hidden="true"><span></span></span>${ritmo ? `<p class="apoio" data-ritmo>${esc(ritmo)}</p>` : ''}</article>`);
      encherFaixa(li.querySelector('.meta-barra span'), parte(m));
      li.querySelector('.num-bt').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: m.filtro || {}, titulo: `Meta: ${m.nome}`, origem: e.currentTarget }));
      if (!muda) return li;
      const acoes = html('<div class="acoes"></div>');
      acoes.append(botaoAcao('Mudar', '', (b) => abrir(b, m), 'bt sec'));
      // a meta da candidatura muda, mas não sai: o banco não tem essa ação
      if (m.alvo_tipo !== 'campanha') {
        acoes.append(botaoAcao('Tirar', '', () => {
          li.classList.add('saindo');
          gravarComAviso(`Meta de ${m.nome} tirada.`, () => dados.meta_tirar(ctx.acesso, m.id), { depois: recarregar, voltar: () => li.classList.remove('saindo') });
        }, 'bt sec'));
      }
      li.append(acoes);
      return li;
    },
    vazio: { titulo: 'Nenhuma meta ainda', texto: muda ? 'Inclua a meta da candidatura ou de uma região.' : 'Quem tem a permissão Mudar dados inclui a primeira.' } }));
}

/* ---------- incluir ou mudar meta ---------- */
// alvo: o que já vem escolhido. A tela Hoje abre com a candidatura inteira.
export function janelaMeta({ ctx, campanha: c, meta = null, alvo = 'regiao', origem, depois }) {
  // sem ver nomes, o perfil não busca pessoa: a meta da rede de uma pessoa não é opção
  const alvos = ALVOS.filter(([k]) => k !== 'pessoa' || ctx.pode.verDados || meta);
  const form = html(`<form class="secao form-meta" novalidate>
    <div class="campo"><label for="mt-alvo">Meta de quê</label><select id="mt-alvo" ${meta ? 'disabled' : ''}>${alvos.map(([k, n]) => `<option value="${k}" ${k === (meta?.alvo_tipo || alvo) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
    <div class="campo" data-escolha></div>
    <div class="campo"><label for="mt-pessoas">Meta em pessoas</label><input id="mt-pessoas" inputmode="numeric" autocomplete="off" value="${meta ? esc(fNum(meta.pessoas)) : ''}" placeholder="0"></div>
    <div class="campo"><label for="mt-ate">Até <span class="opc">(opcional)</span></label><input id="mt-ate" type="date" value="${esc(meta?.ate || '')}"></div>
    <div class="pe-janela"><p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Gravar a meta</button></div></form>`);
  const pessoas = form.querySelector('#mt-pessoas');
  pessoas.addEventListener('input', () => { pessoas.value = mascaraInteiro(pessoas.value); });
  const escolha = form.querySelector('[data-escolha]');
  let alvoId = meta?.alvo_id || null;
  // o campo do alvo muda com o tipo: região na lista, cidade e pessoa na lista com busca
  async function montarEscolha() {
    const tipo = form.querySelector('#mt-alvo').value;
    escolha.innerHTML = '';
    if (meta) { if (meta.alvo_tipo !== 'campanha') escolha.innerHTML = `<p>${esc(meta.alvo_nome || '')}</p>`; return; }
    alvoId = null;
    if (tipo === 'campanha') return;
    if (tipo === 'regiao') {
      let regioes;
      try { regioes = await dados.regiao_listar(ctx.acesso); } catch (e) { escolha.innerHTML = `<p class="retorno erro">As regiões não carregaram. ${esc(e.message)}</p>`; return; }
      escolha.innerHTML = `<label for="mt-regiao">Região</label><select id="mt-regiao"><option value="">Escolha a região</option>${regioes.map((r) => `<option value="${esc(r.id)}">${esc(r.nome)}</option>`).join('')}</select>`;
      escolha.querySelector('select').addEventListener('change', (e) => { alvoId = e.target.value || null; });
      return;
    }
    escolha.innerHTML = `<label for="mt-busca">${tipo === 'municipio' ? 'Cidade' : 'Pessoa da rede'}</label><input id="mt-busca"><p class="retorno" aria-live="polite"></p>`;
    ligarCombo({
      input: escolha.querySelector('input'),
      buscar: tipo === 'municipio'
        ? buscarCidade(() => ((c.candidatura?.ufs || []).length === 1 ? c.candidatura.ufs[0] : null))
        : buscarPessoa(ctx),
      aoEscolher: (it) => { alvoId = it?.valor || null; escolha.querySelector('.retorno').textContent = it ? `Escolhido: ${it.texto}.` : ''; },
    });
  }
  form.querySelector('#mt-alvo').addEventListener('change', montarEscolha);
  montarEscolha();
  const j = abrirJanela({ titulo: meta ? 'Mudar a meta' : 'Incluir meta', conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = form.querySelector('[role="alert"]');
    erro.textContent = '';
    const tipo = meta?.alvo_tipo || form.querySelector('#mt-alvo').value;
    if (tipo !== 'campanha' && !alvoId) { erro.textContent = 'Escolha o alvo da meta na lista.'; return; }
    const n = lerInteiro(pessoas.value);
    if (!n) { erro.textContent = 'Digite a meta em pessoas.'; return pessoas.focus(); }
    try {
      await dados.meta_gravar(ctx.acesso, { alvo_tipo: tipo, alvo_id: tipo === 'campanha' ? null : alvoId, pessoas: n, ate: form.querySelector('#mt-ate').value || null });
      j.fechar();
      avisar('Meta gravada.');
      depois();
    } catch (ex) { erro.textContent = ex.message; }
  });
}
