/* web/js/telas/aliados.js
   Aliados da candidatura (aliado_listar, aliado_gravar, aliado_tirar, migração 1703): quem traz votos, com a base da última
   eleição, a força do apoio e a relação. O cenário de alianças usa esta lista. */
import dados from '../dados.js';
import { esc, html, fNum } from '../util.js';
import { Painel, botaoAcao } from '../componentes/cabecalho.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { ligarCombo } from '../campos/combo.js';
import { baixadorLocal } from './baixar-lista.js';
import { FORCAS, RELACOES, nomeDe, campoNumero } from './simular.js';
import { AJUDAS } from './ajudas.js';

const onde = (a) => (a.municipio ? `${a.municipio} - ${a.uf}` : '');
const COLUNAS = [{ campo: 'nome', nome: 'Aliado' }, { campo: 'cargo', nome: 'Cargo' }, { campo: 'municipio', nome: 'Cidade' }, { campo: 'uf', nome: 'UF' }, { campo: 'base', nome: 'Votos na última eleição', tipo: 'numero' },
  { nome: 'Força do apoio', valor: (a) => nomeDe(FORCAS, a.forca) }, { nome: 'Relação', valor: (a) => nomeDe(RELACOES, a.relacao) }];

export async function telaAliados(alvo, ctx, params) {
  const aliados = await dados.aliado_listar(ctx.acesso);
  const recarregar = () => telaAliados(alvo, ctx, new URLSearchParams(location.hash.split('?')[1])).catch((e) => avisar(`Não foi possível carregar. ${e.message}`));
  alvo.replaceChildren(Painel({ ctx, params, nome: 'Aliados', ajuda: AJUDAS.aliados, medida: ['aliado', 'aliados'], busca: 'Buscar pelo nome', linhas: aliados,
    toques: FORCAS.map(([k, t]) => ({ campo: 'forca', valor: k, nome: `Apoio ${t.toLowerCase().replace(/a$/, 'o')}` })),
    escolhas: [{ campo: 'relacao', nome: 'Relação', opcoes: RELACOES }],
    botoes: [botaoAcao('Incluir aliado', 'incluir-aliado', (b) => janelaAliado({ ctx, origem: b, depois: recarregar }))],
    baixar: baixadorLocal({ ctx, nome: 'aliados', titulo: 'Aliados', colunas: COLUNAS }),
    colunas: [{ campo: 'nome', nome: 'Aliado', principal: true }, { campo: 'cargo', nome: 'Cargo', formato: (a) => esc(a.cargo || '-') }, { campo: 'municipio', nome: 'Cidade', formato: (a) => esc(onde(a) || '-') },
      { campo: 'base', nome: 'Votos na última eleição', num: true, formato: (a) => fNum.format(a.base) }, { campo: 'forca', nome: 'Força', formato: (a) => esc(nomeDe(FORCAS, a.forca)) },
      { campo: 'relacao', nome: 'Relação', formato: (a) => esc(nomeDe(RELACOES, a.relacao)) }],
    aoAbrir: (a, b) => janelaAliado({ ctx, aliado: a, origem: b, depois: recarregar }),
    vazio: { titulo: 'Nenhum aliado ainda', texto: 'Inclua quem traz votos para a candidatura.' } }));
}

function janelaAliado({ ctx, aliado: a = null, origem, depois }) {
  const form = html(`<form class="secao" novalidate>
    <div class="campo"><label for="al-nome">Nome do aliado</label><input id="al-nome" maxlength="80" autocomplete="off" value="${esc(a?.nome || '')}"></div>
    <div class="campo"><label for="al-cargo">Cargo <span class="opc">(opcional)</span></label><input id="al-cargo" maxlength="40" autocomplete="off" value="${esc(a?.cargo || '')}" placeholder="Vereador"></div>
    <div class="campo"><label for="al-cidade">Cidade <span class="opc">(opcional)</span></label><input id="al-cidade" autocomplete="off" value="${esc(a?.municipio || '')}"><p class="retorno" aria-live="polite"></p></div></form>`);
  const base = campoNumero('al-base', 'Votos na última eleição', a?.base, { dica: 'Votos que o aliado teve ou consegue mobilizar.' });
  const forca = html(`<div class="campo"><label for="al-forca">Força do apoio</label><select id="al-forca">${FORCAS.map(([k, t]) => `<option value="${k}" ${k === (a?.forca || 'media') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`);
  const relacao = html(`<div class="campo"><label for="al-relacao">Relação com a candidatura</label><select id="al-relacao">${RELACOES.map(([k, t]) => `<option value="${k}" ${k === (a?.relacao || 'mesmo_partido') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`);
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt cheio">${a ? 'Gravar o aliado' : 'Incluir aliado'}</button>`);
  form.append(base.el, forca, relacao, erro, ok);
  if (a) {
    const tirar = botaoAcao('Tirar aliado', '', () => {
      j.fechar();
      avisar(`Aliado ${a.nome} tirado.`, { aoConfirmar: () => dados.aliado_tirar(ctx.acesso, a.id).then(depois).catch((ex) => avisar(`Não foi possível gravar. ${ex.message}`)), aoDesfazer: () => {} });
    }, 'bt sec');
    form.append(tirar);
  }
  let cidade = a?.municipio_cod || null;
  const cid = form.querySelector('#al-cidade');
  ligarCombo({
    input: cid,
    buscar: async (q) => (await dados.municipios_buscar(q)).municipios.map((m) => ({ valor: m.cod, texto: m.nome, extra: m.uf })),
    aoEscolher: (it) => { cidade = it?.valor || null; form.querySelector('.retorno:not(.erro)').textContent = it ? `Escolhida: ${it.texto} (${it.extra}).` : ''; },
  });
  const j = abrirJanela({ titulo: a ? `Mudar o aliado ${a.nome}` : 'Incluir aliado', conteudo: form, estreita: true, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const nome = form.querySelector('#al-nome').value.trim();
    if (nome.length < 3) { erro.textContent = 'Digite o nome do aliado, com 3 caracteres ou mais.'; return form.querySelector('#al-nome').focus(); }
    if (cid.value.trim() && !cidade) { erro.textContent = 'Escolha a cidade na lista.'; return cid.focus(); }
    if (!cid.value.trim()) cidade = null;
    const b = base.ler();
    if (b === null) { erro.textContent = 'Digite os votos do aliado na última eleição.'; return base.input.focus(); }
    ok.disabled = true;
    try {
      await dados.aliado_gravar(ctx.acesso, { id: a?.id, nome, cargo: form.querySelector('#al-cargo').value.trim() || null, municipio: cidade, base: b,
        forca: forca.querySelector('select').value, relacao: relacao.querySelector('select').value });
      j.fechar(); avisar(`Aliado ${nome} gravado.`); depois();
    } catch (ex) { ok.disabled = false; erro.textContent = ex.message; }
  });
  form.querySelector('#al-nome').focus();
}
