/* web/js/telas/metas.js
   Metas da candidatura, de região, de cidade e da rede de uma pessoa (meta_listar, meta_gravar, meta_tirar), com a barra.
   O número de cada meta abre a lista com o mesmo total. Só o Acesso total inclui, muda e tira; outro perfil só lê. */
import dados from '../dados.js';
import { esc, html, fNum, fDataCompleta, plural } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { ligarCombo } from '../campos/combo.js';
import { lerInteiro, mascaraInteiro, parteDaMeta, fParte } from '../regras.js';
import { encherFaixa } from '../efeitos.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { baixadorLocal } from './baixar-lista.js';
import { AJUDAS } from './ajudas.js';

const ALVOS = [['campanha', 'A candidatura inteira'], ['regiao', 'Uma região'], ['municipio', 'Uma cidade'], ['pessoa', 'A rede de uma pessoa']];
const DE = [['campanha', 'Candidatura'], ['regiao', 'Região'], ['municipio', 'Cidade'], ['pessoa', 'Rede de uma pessoa']];
const nomeDe = (m) => (m.alvo_tipo === 'campanha' ? 'Candidatura inteira' : m.alvo_nome || 'Pessoa da rede');
const parte = (m) => (m.pessoas ? parteDaMeta(m.atual, m.pessoas) : 0);
const COLUNAS = [{ campo: 'nome', nome: 'Meta de' }, { nome: 'Tipo', valor: (m) => DE.find(([k]) => k === m.alvo_tipo)[1] }, { campo: 'atual', nome: 'Pessoas hoje', tipo: 'numero' },
  { campo: 'pessoas', nome: 'Meta em pessoas', tipo: 'numero' }, { nome: 'Parte da meta', valor: (m) => fParte(parte(m)) }, { campo: 'ate', nome: 'Até', tipo: 'data' }];

export async function telaMetas(alvo, ctx, params) {
  const metas = await dados.meta_listar(ctx.acesso);
  const muda = ctx.perfilTipo === 'acesso_total';
  const recarregar = () => telaMetas(alvo, ctx, new URLSearchParams(location.hash.split('?')[1])).catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
  const abrir = async (b, meta = null) => {
    try { janelaMeta({ ctx, campanha: await dados.campanha_abrir(ctx.acesso), meta, origem: b, depois: recarregar }); } catch (e) { avisar(`Não foi possível abrir a meta. ${e.message}`); }
  };
  const tipos = DE.filter(([k]) => metas.some((m) => m.alvo_tipo === k));
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Metas', ajuda: AJUDAS.metas, medida: ['meta', 'metas'], busca: 'Buscar pelo nome', classe: 'metas',
    linhas: metas.map((m) => ({ ...m, nome: nomeDe(m), situacao: m.atual >= m.pessoas ? 'batida' : 'aberta' })),
    toques: [{ campo: 'situacao', valor: 'aberta', nome: 'Em andamento' }, { campo: 'situacao', valor: 'batida', nome: 'Batidas' }],
    escolhas: tipos.length > 1 ? [{ campo: 'alvo_tipo', nome: 'Tipo', opcoes: tipos }] : [],
    botoes: muda ? [botaoAcao('Incluir meta', 'incluir-meta', (b) => abrir(b))] : [],
    baixar: baixadorLocal({ ctx, nome: 'metas', titulo: 'Metas', colunas: COLUNAS }),
    cartao: (m) => {
      const li = html(`<article class="cartao meta-item" data-meta="${esc(m.id)}"><div class="cab"><b>${esc(m.nome)}</b><span class="apoio">${esc([DE.find(([k]) => k === m.alvo_tipo)[1], m.ate ? `Até ${fDataCompleta(m.ate)}` : 'Sem prazo'].join('. '))}.</span></div>
        <span class="meta-linha"><button type="button" class="bt link num-bt" data-atual="${m.atual}" aria-label="Ver as ${fNum.format(m.atual)} pessoas de ${esc(m.nome)}">${esc(plural(m.atual, 'pessoa', 'pessoas'))}</button><span>Meta: ${esc(plural(m.pessoas, 'pessoa', 'pessoas'))}. ${fParte(parte(m))} da meta.</span></span>
        <span class="meta-barra" aria-hidden="true"><span></span></span></article>`);
      encherFaixa(li.querySelector('.meta-barra span'), parte(m));
      li.querySelector('.num-bt').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: m.filtro || {}, titulo: `Meta: ${m.nome}`, origem: e.currentTarget }));
      if (!muda) return li;
      const acoes = html('<div class="acoes"></div>');
      acoes.append(botaoAcao('Mudar', '', (b) => abrir(b, m), 'bt sec'));
      // a meta da candidatura muda, mas não sai: o banco não tem essa ação
      if (m.alvo_tipo !== 'campanha') {
        acoes.append(botaoAcao('Tirar', '', () => {
          li.classList.add('saindo');
          avisar(`Meta de ${m.nome} tirada.`, { aoConfirmar: () => dados.meta_tirar(ctx.acesso, m.id).then(recarregar).catch((ex) => { li.classList.remove('saindo'); avisar(`Não foi possível gravar. ${ex.message}`); }),
            aoDesfazer: () => li.classList.remove('saindo') });
        }, 'bt sec'));
      }
      li.append(acoes);
      return li;
    },
    vazio: { titulo: 'Nenhuma meta ainda', texto: 'Inclua a meta da candidatura ou de uma região.' } }));
}

/* ---------- incluir ou mudar meta ---------- */
// alvo: o que já vem escolhido. A tela Hoje abre com a candidatura inteira.
export function janelaMeta({ ctx, campanha: c, meta = null, alvo = 'regiao', origem, depois }) {
  const form = html(`<form class="secao form-meta" novalidate>
    <div class="campo"><label for="mt-alvo">Meta de quê</label><select id="mt-alvo" ${meta ? 'disabled' : ''}>${ALVOS.map(([k, n]) => `<option value="${k}" ${k === (meta?.alvo_tipo || alvo) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
    <div class="campo" data-escolha></div>
    <div class="campo"><label for="mt-pessoas">Meta em pessoas</label><input id="mt-pessoas" inputmode="numeric" autocomplete="off" value="${meta ? esc(fNum.format(meta.pessoas)) : ''}" placeholder="0"></div>
    <div class="campo"><label for="mt-ate">Até <span class="opc">(opcional)</span></label><input id="mt-ate" type="date" value="${esc(meta?.ate || '')}"></div>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Gravar a meta</button></form>`);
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
      const regioes = await dados.regiao_listar(ctx.acesso).catch(() => []);
      escolha.innerHTML = `<label for="mt-regiao">Região</label><select id="mt-regiao"><option value="">Escolha a região</option>${regioes.map((r) => `<option value="${esc(r.id)}">${esc(r.nome)}</option>`).join('')}</select>`;
      escolha.querySelector('select').addEventListener('change', (e) => { alvoId = e.target.value || null; });
      return;
    }
    escolha.innerHTML = `<label for="mt-busca">${tipo === 'municipio' ? 'Cidade' : 'Pessoa da rede'}</label><input id="mt-busca"><p class="retorno" aria-live="polite"></p>`;
    ligarCombo({
      input: escolha.querySelector('input'),
      buscar: tipo === 'municipio'
        ? async (q) => (await dados.municipios_buscar(q, (c.candidatura?.ufs || []).length === 1 ? c.candidatura.ufs[0] : null)).municipios.map((m) => ({ valor: m.cod, texto: m.nome, extra: m.uf }))
        : async (q) => (await dados.pessoas_listar(ctx.acesso, { texto: q }, 1)).linhas.slice(0, 8).map((p) => ({ valor: p.id, texto: p.nome, extra: p.municipio })),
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
