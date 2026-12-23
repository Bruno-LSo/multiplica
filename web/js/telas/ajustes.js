/* web/js/telas/ajustes.js
   Ajustes da candidatura (campanha_abrir, campanha_ajustar, migração 1702): nome de exibição, campos opcionais
   do convite, texto curto (convite_texto, até 140 caracteres) e situação, com a prévia do convite ao lado na tela larga.
   Os dados fixos vêm em candidatura, a mesma apresentação do convite.
   Metas (meta_listar, meta_gravar, meta_tirar) da campanha, de região, de município e de pessoa, com a barra:
   cada meta abre a lista que soma o número atual. Organização: entrar numa organização pelo convite dela.
   Partido, cargo, UF, município e número ficam só para ler: quem muda é a organização, quando ela aparece para a
   candidatura, ou a administração (apresentacao.js). Na Frente, partido e número nem aparecem. */
import dados from '../dados.js';
import { esc, html, fNum, fDataCompleta, plural } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { PreviaConvite, NOMES_CAMPOS } from '../componentes/previa.js';
import { ligarCombo } from '../campos/combo.js';
import { lerInteiro, mascaraInteiro, parteDaMeta, fParte } from '../regras.js';
import { encherFaixa } from '../efeitos.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { AJUDAS } from './ajudas.js';
import { organizacaoVisivel } from '../apresentacao.js';
import { quemMudaDados } from '../exibicao.js';

const ALVOS = [['campanha', 'A candidatura inteira'], ['regiao', 'Uma região'], ['municipio', 'Uma cidade'], ['pessoa', 'A rede de uma pessoa']];
const LIMITE_NOME = 30;

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

export async function telaAjustes(alvo, ctx) {
  const [c, metas] = await Promise.all([dados.campanha_abrir(ctx.acesso), dados.meta_listar(ctx.acesso)]);
  const recarregar = () => telaAjustes(alvo, ctx).catch((e) => alvo.replaceChildren(html('<h1>Ajustes</h1>'), Estado.erro({ texto: e.message, tentar: recarregar })));
  const partes = [html('<h1>Ajustes</h1>'), html('<p class="t-abertura">Dados da candidatura, o convite e as metas.</p>')];

  /* ---------- dados e convite, com a prévia ---------- */
  const cand = c.candidatura || {};
  const LIMITE_TEXTO = c.convite_texto_max || 140;
  // só os campos que o convite pede hoje; um campo já ligado que o convite não pede fica como está
  const opcionais = (c.campos_opcionais || []).filter((o) => NOMES_CAMPOS[o.chave]);
  const guardados = (c.campos_cadastro || []).filter((k) => !NOMES_CAMPOS[k]);
  const fixos = [['Cargo', cand.cargo], ['Onde', cand.municipio || (cand.ufs || []).join(', ')], ['Número de urna', cand.numero], ['Partido', cand.partido?.sigla], ['Endereço do convite', c.slug]].filter(([, v]) => v);
  const form = html(`<form class="form-ajustes" novalidate>
    <dl class="ficha-dados">${fixos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <p class="dica">${esc(quemMudaDados(organizacaoVisivel({ acesso: ctx })))}</p>
    <div class="campo"><label for="aj-nome">Nome de exibição</label><p class="dica" id="aj-nome-d">De 2 a ${LIMITE_NOME} caracteres.</p><input id="aj-nome" maxlength="${LIMITE_NOME}" autocomplete="off" aria-describedby="aj-nome-d" value="${esc(c.nome_urna || '')}"></div>
    <div class="campo"><label for="aj-texto">Texto curto do convite <span class="opc">(opcional)</span></label><p class="dica" id="aj-texto-d">Até ${LIMITE_TEXTO} caracteres, só texto.</p>
      <textarea id="aj-texto" rows="3" maxlength="${LIMITE_TEXTO}" aria-describedby="aj-texto-d aj-texto-c">${esc(c.convite_texto || '')}</textarea><p class="retorno" id="aj-texto-c" aria-live="polite"></p></div>
    <fieldset class="campo"><legend>Campos a mais no convite</legend><p class="dica">Nome, celular e CEP são sempre pedidos. Os marcados aparecem em "Completar meu cadastro".</p>
      <div class="caixas">${opcionais.map((o) => `<label class="caixa"><input type="checkbox" name="campo" value="${esc(o.chave)}" ${o.ligado ? 'checked' : ''}><span>${esc(o.nome)}</span></label>`).join('')}</div></fieldset>
    <div class="campo"><label for="aj-situacao">Situação</label><p class="dica" id="aj-situacao-d">Ativa recebe cadastros pelo convite. Suspensa não recebe.</p><select id="aj-situacao" aria-describedby="aj-situacao-d"><option value="ativa" ${c.situacao === 'ativa' ? 'selected' : ''}>Ativa</option><option value="suspensa" ${c.situacao === 'suspensa' ? 'selected' : ''}>Suspensa</option></select></div>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt cheio">Gravar os ajustes</button></form>`);
  const previa = PreviaConvite();
  const texto = form.querySelector('#aj-texto'), contador = form.querySelector('#aj-texto-c');
  const camposMarcados = () => [...form.querySelectorAll('[name="campo"]:checked')].map((x) => x.value).concat(guardados);
  const atualizar = () => {
    contador.textContent = `${texto.value.length} de ${LIMITE_TEXTO} caracteres.`;
    previa.mostrar({ a: { contexto: 'campanha', candidatura: { ...cand, nome_urna: form.querySelector('#aj-nome').value } },
      texto: texto.value.trim(), campos: camposMarcados() });
  };
  form.addEventListener('input', atualizar);
  atualizar();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = form.querySelector('[role="alert"]');
    erro.textContent = '';
    const nome = form.querySelector('#aj-nome').value.trim();
    if (nome.length < 2) { erro.textContent = 'Digite o nome de exibição.'; return form.querySelector('#aj-nome').focus(); }
    try {
      await dados.campanha_ajustar(ctx.acesso, { nome_urna: nome, convite_texto: texto.value.trim(), campos_cadastro: camposMarcados(), situacao: form.querySelector('#aj-situacao').value });
      avisar('Ajustes gravados.');
    } catch (ex) { erro.textContent = ex.message; }
  });
  const duas = html('<div class="com-previa"></div>');
  duas.append(form, previa);
  partes.push(secao('Candidatura e convite', AJUDAS.ajustes, duas));

  /* ---------- metas ---------- */
  const incluir = html('<button type="button" class="bt sec bt-topo" data-acao="incluir-meta">Incluir meta</button>');
  incluir.addEventListener('click', () => janelaMeta({ ctx, campanha: c, origem: incluir, depois: recarregar }));
  const ul = html('<ul class="metas"></ul>');
  for (const m of metas) {
    const parte = m.pessoas ? parteDaMeta(m.atual, m.pessoas) : 0;
    const nome = m.alvo_tipo === 'campanha' ? 'Candidatura inteira' : m.alvo_nome || 'Pessoa da rede';
    const li = html(`<li class="cartao meta-item" data-meta="${esc(m.id)}"><div class="cab"><b>${esc(nome)}</b><span class="apoio">${esc([m.alvo_tipo === 'campanha' ? '' : ALVOS.find(([k]) => k === m.alvo_tipo)?.[1], m.ate ? `Até ${fDataCompleta(m.ate)}` : ''].filter(Boolean).join('. '))}</span></div>
      <span class="meta-linha"><button type="button" class="bt link num-bt" data-atual="${m.atual}" aria-label="Ver as ${fNum.format(m.atual)} pessoas de ${esc(nome)}">${esc(plural(m.atual, 'pessoa', 'pessoas'))}</button><span>Meta: ${esc(plural(m.pessoas, 'pessoa', 'pessoas'))}. ${fParte(parte)} da meta.</span></span>
      <span class="meta-barra" aria-hidden="true"><span></span></span><div class="acoes"></div></li>`);
    encherFaixa(li.querySelector('.meta-barra span'), parte);
    li.querySelector('.num-bt').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: m.filtro || {}, titulo: `Meta: ${nome}`, origem: e.currentTarget }));
    const mudar = html('<button type="button" class="bt sec">Mudar</button>');
    mudar.addEventListener('click', (e) => janelaMeta({ ctx, campanha: c, meta: m, origem: e.currentTarget, depois: recarregar }));
    li.querySelector('.acoes').append(mudar);
    if (m.alvo_tipo !== 'campanha') {
      const tirar = html('<button type="button" class="bt sec">Tirar</button>');
      tirar.addEventListener('click', () => {
        li.classList.add('saindo');
        avisar(`Meta de ${nome} tirada.`, { aoConfirmar: () => dados.meta_tirar(ctx.acesso, m.id).then(recarregar).catch((ex) => { li.classList.remove('saindo'); avisar(`Não foi possível gravar. ${ex.message}`); }),
          aoDesfazer: () => li.classList.remove('saindo') });
      });
      li.querySelector('.acoes').append(tirar);
    }
    ul.append(li);
  }
  partes.push(secao('Metas', AJUDAS.metas, incluir, metas.length ? ul : html('<p class="apoio">Nenhuma meta ainda. Inclua a meta da candidatura ou de uma região.</p>')));

  /* ---------- organização ---------- */
  const vinculo = html(`<form class="form-vinculo" novalidate>
    <div class="campo"><label for="aj-org">Endereço do convite da organização</label><p class="dica" id="aj-org-d">A organização manda o link do convite dela. Cole o link ou só o final dele.</p><input id="aj-org" autocomplete="off" spellcheck="false" aria-describedby="aj-org-d" placeholder="frente-exemplo"></div>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt sec">Entrar na organização</button></form>`);
  vinculo.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = vinculo.querySelector('[role="alert"]');
    erro.textContent = '';
    const slug = vinculo.querySelector('#aj-org').value.trim().replace(/\/+$/, '').split('/').pop();
    if (!slug) { erro.textContent = 'Cole o endereço do convite da organização.'; return; }
    try { const r = await dados.organizacao_campanha_incluir(ctx.acesso, slug); avisar(`A candidatura entrou na organização ${r?.organizacao?.nome || ''}.`.replace(' .', '.')); recarregar(); } catch (ex) { erro.textContent = ex.message; }
  });
  partes.push(secao('Organização', AJUDAS.vinculo, vinculo));
  alvo.replaceChildren(...partes);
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
