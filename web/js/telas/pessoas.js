/* web/js/telas/pessoas.js
   Pessoas (Acesso total) e Minha rede (Liderança). O seletor de visão fica no alto e troca sem mudar de página:
   Lista (pessoas_listar), Quem trouxe quem (rede_abrir), Lideranças e Pedidos (titular_listar, só Acesso total).
   A visão e os filtros vão para o endereço (#/pessoas?visao=lista&cidade=...), para voltar e mandar o link. */
import dados from '../dados.js';
import { esc, html, fNum, fDataHora, plural } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { icone } from '../componentes/icones.js';
import { ListaPessoas } from './lista-pessoas.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { abrirFicha } from './ficha.js';
import { AJUDAS } from './ajudas.js';
import { doEndereco, paraEndereco } from './filtros.js';
import { nomeCompletoDiferente } from '../apresentacao.js';

const nomeCidade = new Intl.Collator('pt-BR');

function secao(titulo, ajuda, ...filhos) {
  const s = html(`<section class="secao"><div class="secao-topo"><h2>${esc(titulo)}</h2></div></section>`);
  if (ajuda) s.querySelector('.secao-topo').append(Ajuda(titulo, ajuda));
  s.append(...filhos);
  return s;
}

// opções dos filtros visíveis; cada uma falha sozinha sem derrubar a lista
async function opcoesFiltro(ctx) {
  const [metricas, listas, regioes, mapa] = await Promise.allSettled([
    dados.metricas(), dados.listas_cadastro(),
    ctx.tipo === 'total' ? dados.regiao_listar(ctx.acesso) : Promise.resolve([]),
    dados.mapa_dados(ctx.acesso, 'rede_total'),
  ]);
  const ok = (r, f) => (r.status === 'fulfilled' ? f(r.value) : []);
  return {
    chaves: ok(metricas, (m) => m.filter((x) => x.lista === 'pessoas' && x.chave !== 'rede_total').map((x) => [x.chave, x.rotulo])),
    redes: ok(listas, (l) => (l.redes || []).map((r) => [r.chave, r.nome])),
    regioes: ok(regioes, (r) => r.map((x) => [x.id, x.nome])),
    cidades: ok(mapa, (m) => [...m.municipios].sort((a, b) => nomeCidade.compare(a.nome, b.nome)).map((x) => [x.cod, `${x.nome} - ${x.uf}`])),
  };
}

export async function telaPessoas(alvo, ctx, params) {
  const titulo = ctx.destino === 'minha_rede' ? 'Minha rede' : 'Pessoas';
  const visoes = [['lista', 'Lista'], ['rede', 'Quem trouxe quem'], ['liderancas', 'Lideranças']];
  if (ctx.tipo === 'total') visoes.push(['pedidos', 'Pedidos']);
  let visao = visoes.some(([v]) => v === params.get('visao')) ? params.get('visao') : 'lista';

  const seletor = html(`<div class="visoes" role="group" aria-label="Visão">${visoes.map(([v, t]) => `<button type="button" class="visao" data-visao="${v}" aria-pressed="${v === visao}">${esc(t)}</button>`).join('')}</div>`);
  const area = html('<div class="visao-area"></div>');
  alvo.replaceChildren(html(`<h1>${esc(titulo)}</h1>`), seletor, area);

  const guardar = (p) => { p.set('visao', visao); ctx.mudarEndereco(p); };
  const trocar = (v, p = new URLSearchParams()) => {
    visao = v;
    seletor.querySelectorAll('[data-visao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.visao === v)));
    guardar(p);
    desenhar(p);
  };
  seletor.addEventListener('click', (e) => { const b = e.target.closest('[data-visao]'); if (b && b.dataset.visao !== visao) trocar(b.dataset.visao); });

  // a árvore abre na pessoa pedida; a lista abre com os filtros do endereço
  const nav = { abrirRede: (id) => trocar('rede', new URLSearchParams(id ? { pessoa: id } : {})) };
  async function desenhar(p) {
    area.replaceChildren(Estado.carregando('lista'));
    try {
      if (visao === 'lista') await visaoLista(area, ctx, p, guardar);
      else if (visao === 'rede') await visaoRede(area, ctx, p, guardar);
      else if (visao === 'liderancas') await visaoLiderancas(area, ctx, nav);
      else await visaoPedidos(area, ctx);
    } catch (e) {
      if (e.codigo === 'sessao_invalida') return;
      area.replaceChildren(Estado.erro({ texto: e.message, tentar: () => desenhar(p) }));
    }
  }
  await desenhar(params);
}

/* ---------- Lista ---------- */
async function visaoLista(area, ctx, params, guardar) {
  const opcoes = await opcoesFiltro(ctx);
  const inicial = doEndereco(params);
  // nomes das pessoas que chegam pelo endereço (fonte inicial, indicada por)
  const nomes = {};
  for (const campo of ['fonte', 'indicado_por']) {
    if (!inicial[campo]) continue;
    try { const p = await dados.pessoa_abrir(ctx.acesso, inicial[campo]); nomes[campo] = { [inicial[campo]]: p.nome || 'pessoa escolhida' }; } catch { /* fica o código */ }
  }
  if (inicial.link) nomes.link = { [inicial.link]: inicial.link };
  let lista;
  lista = ListaPessoas({ ctx, inicial, opcoes, nomes, completa: true,
    aoMudar: (f) => guardar(new URLSearchParams(paraEndereco(f))),
    aoAbrir: (l, b) => abrirFicha({ ctx, id: l.id, origem: b, aoMudar: () => lista.recarregar() }) });
  area.replaceChildren(secao(ctx.destino === 'minha_rede' ? 'Pessoas da sua rede' : 'Lista de pessoas', AJUDAS.lista, lista));
}

/* ---------- Quem trouxe quem ---------- */
async function visaoRede(area, ctx, params, guardar) {
  const id = params.get('pessoa') || null;
  const r = await dados.rede_abrir(ctx.acesso, id);
  const caixa = html('<div class="arvore-caixa"></div>');

  // caminho clicável: da fonte inicial até a pessoa aberta
  const caminho = html('<nav class="caminho" aria-label="Caminho na rede"><ol></ol></nav>');
  const passo = (texto, alvoId, atual = false) => {
    const li = html(atual ? `<li aria-current="page"><b>${esc(texto)}</b></li>` : `<li><button type="button" class="bt link">${esc(texto)}</button></li>`);
    if (!atual) li.querySelector('button').addEventListener('click', () => ir(alvoId));
    caminho.firstChild.append(li);
  };
  const ir = (novo) => { const p = new URLSearchParams(novo ? { pessoa: novo } : {}); guardar(p); visaoRede(area, ctx, p, guardar).catch((e) => area.replaceChildren(Estado.erro({ texto: e.message, tentar: () => ir(novo) }))); };
  if (ctx.tipo === 'total') passo('Fontes iniciais', null, !r.pessoa);
  for (const a of r.trilha || []) passo(a.nome || `Nível ${a.nivel}`, a.id);
  if (r.pessoa) passo(r.pessoa.nome || 'Pessoa', r.pessoa.id, true);
  // só o nome da pessoa aberta repetiria o título do cartão logo abaixo
  if (!(r.pessoa && caminho.firstChild.children.length === 1)) caixa.append(caminho);

  if (r.pessoa) {
    const n = r.numeros || {};
    const cab = html(`<div class="cartao no-aberto"><div class="cab"><b>${esc(r.pessoa.nome || 'Pessoa')}</b><span class="apoio">${esc(r.pessoa.municipio || '')}${r.pessoa.uf ? ' - ' + esc(r.pessoa.uf) : ''}</span></div>
      <dl class="mini-numeros"><div><dt>Diretas</dt><dd>${fNum.format(n.diretas ?? 0)}</dd></div><div><dt>Na rede</dt><dd>${fNum.format(n.rede ?? 0)}</dd></div><div><dt>Entraram em 7 dias</dt><dd>${fNum.format(n.novos_7d ?? 0)}</dd></div><div><dt>Municípios</dt><dd>${fNum.format(n.cidades ?? 0)}</dd></div></dl></div>`);
    const ficha = html('<button type="button" class="bt sec">Abrir a ficha</button>');
    ficha.addEventListener('click', () => abrirFicha({ ctx, id: r.pessoa.id, origem: ficha }));
    cab.append(ficha);
    caixa.append(cab);
  }
  const ramos = r.diretas || [];
  caixa.append(ramos.length ? arvore(ramos, ctx, ir) : Estado.vazio({ titulo: 'Ninguém entrou por esta pessoa ainda', texto: 'Quando alguém entrar pelo link dela, aparece aqui.' }));
  area.replaceChildren(secao('Quem trouxe quem', AJUDAS.quemTrouxe, caixa));
}

// cada nó mostra diretas e rede; "Abrir" faz o ramo crescer ali; o nome desce até a pessoa
function arvore(pessoas, ctx, ir) {
  const ul = html('<ul class="arvore" role="list"></ul>');
  for (const p of pessoas) {
    const li = html(`<li><div class="no">
        ${p.diretas ? `<button type="button" class="abrir-ramo" aria-expanded="false" aria-label="Abrir quem ${esc(p.nome || 'esta pessoa')} trouxe">${icone('ramo')}</button>` : '<span class="sem-ramo" aria-hidden="true"></span>'}
        <button type="button" class="bt link descer">${esc(p.nome || 'Pessoa')}</button>
        <span class="no-numeros">${esc(plural(p.diretas ?? 0, 'direta', 'diretas'))} · ${esc(fNum.format(p.rede ?? 0))} na rede</span></div></li>`);
    li.querySelector('.descer').addEventListener('click', () => ir(p.id));
    const abrir = li.querySelector('.abrir-ramo');
    abrir?.addEventListener('click', async () => {
      const aberto = abrir.getAttribute('aria-expanded') === 'true';
      const filho = li.querySelector(':scope > ul, :scope > .esqueleto, :scope > .estado');
      if (aberto) { filho?.remove(); abrir.setAttribute('aria-expanded', 'false'); return; }
      abrir.setAttribute('aria-expanded', 'true');
      const espera = Estado.carregando('lista');
      li.append(espera);
      try {
        const r = await dados.rede_abrir(ctx.acesso, p.id);
        espera.replaceWith(arvore(r.diretas || [], ctx, ir));
      } catch (e) {
        espera.replaceWith(Estado.erro({ texto: e.message }));
      }
    });
    ul.append(li);
  }
  return ul;
}

/* ---------- Lideranças ---------- */
async function todasAsPaginas(ctx, filtro, limite = 10) {
  const primeira = await dados.pessoas_listar(ctx.acesso, filtro, 1);
  const paginas = Math.min(limite, Math.ceil(primeira.total / (primeira.por_pagina || 50)));
  const resto = await Promise.all(Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => dados.pessoas_listar(ctx.acesso, filtro, i + 2)));
  return { total: primeira.total, linhas: [primeira, ...resto].flatMap((r) => r.linhas) };
}

// até 4 chamadas ao mesmo tempo
async function emLotes(itens, fazer, n = 4) {
  const saida = new Array(itens.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => { while (i < itens.length) { const k = i++; saida[k] = await fazer(itens[k]); } }));
  return saida;
}

async function visaoLiderancas(area, ctx, nav) {
  const { total, linhas } = await todasAsPaginas(ctx, { chave: 'liderancas' });
  if (!linhas.length) {
    area.replaceChildren(secao('Lideranças', AJUDAS.liderancas, Estado.vazio({ titulo: 'Nenhuma liderança ainda', texto: 'Liderança é quem tem 3 indicações diretas ou mais, ou quem a coordenação marcou.' })));
    return;
  }
  const redes = await emLotes(linhas, (l) => dados.rede_abrir(ctx.acesso, l.id).then((r) => r.numeros || {}).catch(() => ({})));
  // mais ativas primeiro: entradas na rede em 14 dias, depois o tamanho da rede
  const itens = linhas.map((l, i) => ({ ...l, rede: redes[i].rede ?? 0, novos_14d: redes[i].novos_14d ?? 0 }))
    .sort((a, b) => b.novos_14d - a.novos_14d || b.rede - a.rede || nomeCidade.compare(a.nome || '', b.nome || ''));
  const tabela = html(`<div class="lista"><div class="lista-resumo"><span class="total" data-total="${total}">${fNum.format(total)}</span><span>${total === 1 ? 'liderança' : 'lideranças'}</span></div>
    <table class="tabela"><thead><tr><th scope="col">Nome</th><th scope="col">Cidade</th><th scope="col" class="num">Entraram em 14 dias</th><th scope="col" class="num">Na rede</th><th scope="col"><span class="so-leitor">Árvore</span></th></tr></thead><tbody></tbody></table></div>`);
  for (const l of itens) {
    const nome = l.nome || 'esta pessoa';
    const tr = html(`<table><tr><td class="principal" data-rotulo="Nome"><button type="button" class="linha-abrir">${esc(l.nome || 'Pessoa')}</button></td><td data-rotulo="Cidade">${esc(l.municipio)} - ${esc(l.uf)}</td>
      <td class="num" data-rotulo="Entraram em 14 dias"><button type="button" class="bt link" data-novos aria-label="Ver ${esc(plural(l.novos_14d, 'pessoa que entrou', 'pessoas que entraram'))} na rede de ${esc(nome)} em 14 dias">${fNum.format(l.novos_14d)}</button></td>
      <td class="num" data-rotulo="Na rede"><button type="button" class="bt link" data-lista aria-label="Ver as ${fNum.format(l.rede)} pessoas da rede de ${esc(nome)}">${fNum.format(l.rede)}</button></td>
      <td data-rotulo="Árvore"><button type="button" class="bt link" data-rede>Ver a rede</button></td></tr></table>`).querySelector('tr');
    tr.querySelector('.linha-abrir').addEventListener('click', (e) => abrirFicha({ ctx, id: l.id, origem: e.currentTarget }));
    tr.querySelector('[data-lista]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { sub_rede_de: l.id }, titulo: `Rede de ${nome}`, origem: e.currentTarget }));
    tr.querySelector('[data-novos]').addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { sub_rede_de: l.id, chave: 'novos_14d' }, titulo: `Rede de ${nome}: entradas em 14 dias`, origem: e.currentTarget }));
    tr.querySelector('[data-rede]').addEventListener('click', () => nav.abrirRede(l.id));
    tabela.querySelector('tbody').append(tr);
  }
  area.replaceChildren(secao('Lideranças', AJUDAS.liderancas, tabela));
}

/* ---------- Pedidos de exclusão ---------- */
const prazoTexto = (iso) => fDataHora.format(new Date(iso)).replace(', ', ' às ');

async function visaoPedidos(area, ctx) {
  const r = await dados.titular_listar(ctx.acesso);
  const linhas = r.linhas || [];
  if (!linhas.length) {
    area.replaceChildren(secao('Pedidos de exclusão', AJUDAS.pedidos, Estado.vazio({ titulo: 'Nenhum pedido aberto', texto: 'Quando um titular pedir a exclusão pelo link pessoal, o pedido aparece aqui com o prazo.' })));
    return;
  }
  const ul = html('<ul class="fazer"></ul>');
  for (const p of linhas) {
    const completo = nomeCompletoDiferente(p);
    const li = html(`<li><span class="txt"><b>${esc(p.nome || 'Titular')}</b>${completo ? `<span class="apoio">Nome completo: ${esc(completo)}.</span>` : ''}<span class="apoio">Pediu a exclusão em ${esc(prazoTexto(p.pedido_em))}.</span>
      <span class="${p.vencido ? 'retorno erro' : 'apoio'}">${p.vencido ? 'Prazo vencido em' : 'Prazo até'} ${esc(prazoTexto(p.prazo_em))}.</span></span><button type="button" class="bt">Atender</button></li>`);
    li.querySelector('button').addEventListener('click', (e) => confirmarAtender(ctx, p, e.currentTarget, () => visaoPedidos(area, ctx)));
    ul.append(li);
  }
  area.replaceChildren(secao('Pedidos de exclusão', AJUDAS.pedidos, html(`<p class="apoio">${esc(plural(r.total ?? linhas.length, 'pedido aberto', 'pedidos abertos'))}, do prazo mais curto ao mais longo.</p>`), ul));
}

function confirmarAtender(ctx, p, origem, depois) {
  const nome = p.nome || 'o titular';
  const completo = nomeCompletoDiferente(p);
  const corpo = html(`<div class="secao"><p>Ao atender, o cadastro de <b>${esc(nome)}</b>${completo ? ` (${esc(completo)})` : ''} é apagado.</p>
    <ul class="lista-pontos"><li>Saem o nome, o celular, o <span class="nw">e-mail</span>, o CPF, o nascimento, o endereço, o título de eleitor e as redes sociais.</li>
    <li>O link pessoal é desligado e as autorizações são retiradas.</li><li>Quem esta pessoa trouxe continua na rede.</li></ul>
    <p class="apoio">Não dá para desfazer depois de confirmar.</p><p class="retorno erro" role="alert"></p></div>`);
  const ok = html('<button type="button" class="bt perigo">Apagar o cadastro</button>');
  const nao = html('<button type="button" class="bt sec">Voltar</button>');
  const acoes = html('<div class="acoes"></div>');
  acoes.append(ok, nao);
  corpo.append(acoes);
  const j = abrirJanela({ titulo: 'Atender o pedido de exclusão', estreita: true, conteudo: corpo, origem });
  nao.addEventListener('click', () => j.fechar());
  ok.addEventListener('click', async () => {
    ok.disabled = true;
    try {
      await dados.titular_atender(ctx.acesso, p.pedido);
      j.fechar();
      avisar(`Pedido atendido. O cadastro de ${nome} foi apagado.`);
      depois();
    } catch (e) { ok.disabled = false; corpo.querySelector('.retorno').textContent = e.message; }
  });
  nao.focus();
}
