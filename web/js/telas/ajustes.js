/* web/js/telas/ajustes.js
   Ajustes da candidatura (campanha_abrir, campanha_ajustar, migração 1702), em 3 passos: a candidatura (nome de exibição
   e situação), o texto curto do convite (até 140 caracteres) e os campos a mais, com a prévia do convite.
   O final do link de convite muda numa janela (mudar-link.js), sem mexer no que ainda não foi gravado aqui.
   Partido, cargo, UF, município e número ficam só para ler: quem muda é a organização, quando ela aparece para a
   candidatura, ou a administração (apresentacao.js). Na Frente, partido e número nem aparecem.
   Frente, em tela própria: a ligação de hoje (campanha_abrir, organizacoes) e a entrada pelo convite da organização. Metas ficam em metas.js. */
import dados from '../dados.js';
import { esc, html, linkHtml } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Passos } from '../componentes/passos.js';
import { avisar } from '../componentes/aviso.js';
import { soLer } from '../componentes/so-ler.js';
import { fData } from '../formato.js';
import { PreviaConvite, NOMES_CAMPOS } from '../componentes/previa.js';
import { AJUDAS } from './ajudas.js';
import { organizacaoVisivel } from '../apresentacao.js';
import { quemMudaDados } from '../exibicao.js';
import { enderecoDoConvite } from '../config.js';
import { botaoMudarLink } from './mudar-link.js';

const LIMITE_NOME = 30;
const cabecalho = (nome, ajuda) => { const t = html(`<div class="secao-topo"><h1>${esc(nome)}</h1></div>`); t.append(Ajuda(nome, ajuda)); return t; };

export async function telaAjustes(alvo, ctx) {
  const c = await dados.campanha_abrir(ctx.acesso);
  const cand = c.candidatura || {};
  const LIMITE_TEXTO = c.convite_texto_max || 140;
  // só os campos que o convite pede hoje; um campo já ligado que o convite não pede fica como está
  const opcionais = (c.campos_opcionais || []).filter((o) => NOMES_CAMPOS[o.chave]);
  const guardados = (c.campos_cadastro || []).filter((k) => !NOMES_CAMPOS[k] && k !== 'titulo');
  const fixos = [['Cargo', cand.cargo], ['Ano da eleição', c.eleicao_ano], ['Onde', cand.municipio || (cand.ufs || []).join(', ')], ['Número de urna', cand.numero], ['Partido', cand.partido?.sigla]].filter(([, v]) => v);
  const form = html('<form class="form-ajustes" novalidate></form>');
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const dadosFixos = html(`<div class="campo"><dl class="ficha-dados">${fixos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}${c.slug ? `<div><dt>Link de convite</dt><dd class="link-endereco">${linkHtml(enderecoDoConvite(c.slug))}</dd></div>` : ''}</dl><p class="dica">${esc(quemMudaDados(organizacaoVisivel({ acesso: ctx })))}</p></div>`);
  if (c.slug && ctx.pode.ajustes) {
    const dd = dadosFixos.querySelector('dd.link-endereco');
    const mudar = document.createElement('dd'); // dentro de dl só entram dt e dd
    mudar.append(botaoMudarLink({ acesso: ctx.acesso, slug: c.slug, classe: 'bt link na-frase', titulo: 'Link para as pessoas entrarem na rede desta candidatura', depois: (s) => { dd.innerHTML = linkHtml(enderecoDoConvite(s)); } }));
    dd.after(mudar);
  }
  const campoNome = html(`<div class="campo"><label for="aj-nome">Nome de exibição</label><p class="dica" id="aj-nome-d">De 2 a ${LIMITE_NOME} caracteres.</p><input id="aj-nome" maxlength="${LIMITE_NOME}" autocomplete="off" aria-describedby="aj-nome-d" value="${esc(c.nome_urna || '')}"></div>`);
  const situacao = html(`<div class="campo"><label for="aj-situacao">Situação</label><p class="dica" id="aj-situacao-d">Ativa recebe cadastros pelo convite. Suspensa não recebe.</p><select id="aj-situacao" aria-describedby="aj-situacao-d"><option value="ativa" ${c.situacao === 'ativa' ? 'selected' : ''}>Ativa</option><option value="suspensa" ${c.situacao === 'suspensa' ? 'selected' : ''}>Suspensa</option></select></div>`);
  const campoTexto = html(`<div class="campo"><label for="aj-texto">Texto curto do convite <span class="opc">(opcional)</span></label><p class="dica" id="aj-texto-d">Até ${LIMITE_TEXTO} caracteres, só texto.</p>
      <textarea id="aj-texto" rows="3" maxlength="${LIMITE_TEXTO}" aria-describedby="aj-texto-d aj-texto-c">${esc(c.convite_texto || '')}</textarea><p class="retorno" id="aj-texto-c" aria-live="polite"></p></div>`);
  const campos = html(`<fieldset class="campo"><legend>Campos a mais no convite</legend><p class="dica">Nome, celular e cidade são sempre pedidos. Os marcados aparecem em "Mais sobre você". A declaração de 16 anos aparece junto das autorizações.</p>
      <div class="caixas">${opcionais.map((o) => `<label class="caixa"><input type="checkbox" name="campo" value="${esc(o.chave)}" ${o.ligado ? 'checked' : ''}><span>${esc(o.nome)}</span></label>`).join('')}</div></fieldset>`);
  Passos(form, { erro, livre: true, enviar: html('<button type="submit" class="bt">Gravar os ajustes</button>'),
    passos: [{ nome: 'Candidatura', els: [dadosFixos, campoNome, situacao], conferir: () => { const n = campoNome.querySelector('input'); return n.value.trim().length < 2 ? ['Digite o nome de exibição.', n] : null; } },
      { nome: 'Texto', els: [campoTexto] }, { nome: 'Campos', els: [campos] }] });
  const previa = PreviaConvite();
  const texto = form.querySelector('#aj-texto'), contador = form.querySelector('#aj-texto-c');
  const camposMarcados = () => [...form.querySelectorAll('[name="campo"]:checked')].map((x) => x.value).concat(guardados);
  const atualizar = () => {
    contador.textContent = `${texto.value.length} de ${LIMITE_TEXTO} caracteres.`;
    previa.mostrar({ a: { contexto: 'campanha', candidatura: { eleicao_ano: c.eleicao_ano, ...cand, nome_urna: form.querySelector('#aj-nome').value } },
      texto: texto.value.trim(), campos: camposMarcados() });
  };
  form.addEventListener('input', atualizar);
  atualizar();
  if (!ctx.pode.ajustes) soLer(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = form.querySelector('#aj-nome').value.trim();
    try {
      await dados.campanha_ajustar(ctx.acesso, { nome_urna: nome, convite_texto: texto.value.trim(), campos_cadastro: camposMarcados(), situacao: form.querySelector('#aj-situacao').value });
      avisar('Ajustes gravados.');
    } catch (ex) { erro.textContent = ex.message; }
  });
  const duas = html('<div class="com-previa"></div>');
  duas.append(form, previa);
  alvo.replaceChildren(cabecalho('Ajustes', AJUDAS.ajustes), duas);
}

/* ---------- Frente: ligar a candidatura a uma organização ---------- */
export async function telaFrente(alvo, ctx, params = new URLSearchParams()) {
  const { ligada, lista } = (await dados.campanha_abrir(ctx.acesso)).organizacoes;
  // com "Nada" na Marca, o banco diz que há ligação e não diz o nome
  const ligacoes = lista.map((o) => `${o.nome || 'Uma organização que não mostra o nome'}, desde ${fData(o.desde)}`);
  const situacao = html(`<div class="cartao" data-ligada="${ligada}"><p><b>${ligada ? 'Esta candidatura está ligada a:' : 'Esta candidatura não está ligada a nenhuma Frente nem Partido.'}</b></p>${ligacoes.length ? `<ul class="linhas-simples">${ligacoes.map((t) => `<li>${esc(t)}.</li>`).join('')}</ul>` : ''}</div>`);
  const vinculo = html(`<form class="form-vinculo" novalidate>
    <div class="campo"><label for="aj-org">Link de convite da organização</label><p class="dica" id="aj-org-d">A organização manda o link do convite dela. Cole o link ou só o final dele.</p><input id="aj-org" autocomplete="off" spellcheck="false" aria-describedby="aj-org-d" placeholder="frente-exemplo" value="${esc(params.get('convite') || '')}"></div>
    <p class="retorno erro" role="alert"></p><button type="submit" class="bt sec">Entrar na organização</button></form>`);
  vinculo.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = vinculo.querySelector('[role="alert"]');
    erro.textContent = '';
    const slug = vinculo.querySelector('#aj-org').value.trim().replace(/\/+$/, '').split('/').pop();
    if (!slug) { erro.textContent = 'Cole o link de convite da organização.'; return; }
    try {
      const r = await dados.organizacao_campanha_incluir(ctx.acesso, slug);
      avisar(`A candidatura entrou na organização ${r?.organizacao?.nome || ''}.`.replace(' .', '.'));
      ctx.mudarEndereco?.(new URLSearchParams());
      await telaFrente(alvo, ctx);
    } catch (ex) { erro.textContent = ex.message; }
  });
  if (!ctx.pode.tudo) soLer(vinculo);
  alvo.replaceChildren(cabecalho('Frente', AJUDAS.vinculo), situacao, vinculo);
}
