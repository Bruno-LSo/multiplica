/* web/js/telas/regioes.js
   Regiões, numa janela no centro aberta pelo Mapa ou pela busca: criar, renomear, incluir e tirar municípios, e ver as
   pessoas de cada região. Os formulários abrem na mesma janela, com Voltar.
   aoMudar(): uma região mudou; o filtro Região e as contas da Rede valem de novo a partir do banco. */
import dados from '../dados.js';
import { compararNomes, plural } from '../formato.js';
import { NOME_REGIAO } from '../regras.js';
import { esc, html, anunciar } from '../util.js';
import { Ajuda } from '../componentes/ajuda.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { avisar } from '../componentes/aviso.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { AJUDAS } from './ajudas.js';
import { carregarUf, ufDoCodigo } from './geo.js';

async function nomesDosMunicipios(cods) {
  const ufs = [...new Set(cods.map(ufDoCodigo).filter(Boolean))];
  const malhas = await Promise.all(ufs.map((uf) => carregarUf(uf).catch(() => ({ features: [] }))));
  return new Map(malhas.flatMap((g) => g.features.map((f) => [f.id, `${f.properties.nome} - ${ufDoCodigo(f.id)}`])));
}

export function janelaRegioes({ ctx, origem = null, criar: abrirCriar = false, aoMudar }) {
  const area = html('<div class="secao" data-regioes></div>');
  abrirJanela({ titulo: 'Regiões', conteudo: area, origem });
  let criar;
  async function carregar() {
    area.replaceChildren(Estado.carregando('cartoes'));
    try { desenhar(await dados.regiao_listar(ctx.acesso)); } catch (e) { area.replaceChildren(Estado.falha(e, carregar, 'as regiões')); }
  }
  const mudou = () => { aoMudar(); return carregar(); };
  function desenhar(regioes) {
    criar = html('<button type="button" class="bt bt-topo" data-acao="criar-regiao">Criar região</button>');
    criar.addEventListener('click', () => janelaNome({ ctx, regioes, origem: criar, depois: mudou }));
    // só o Acesso total muda região: ela muda o que os outros veem
    const muda = ctx.pode.tudo;
    const topo = html('<div class="secao-topo"></div>');
    topo.append(...(muda ? [criar] : []), Ajuda('Regiões', AJUDAS.regioes));
    const lista = html('<div class="regioes"></div>');
    for (const r of regioes) {
      const pai = regioes.find((x) => x.id === r.pai);
      const temDentro = regioes.some((x) => x.pai === r.id);
      // os municípios são só os ligados direto; as pessoas somam também as regiões de dentro
      const card = html(`<article class="cartao regiao"><div class="cab"><b>${esc(r.nome)}</b><span class="apoio">${esc(plural(r.municipios.length, 'município', 'municípios'))}${temDentro ? ' direto nela, sem contar as regiões de dentro' : ''}${pai ? `. Dentro de ${esc(pai.nome)}` : ''}</span></div>
        <div class="acoes">${r.pessoas ? `<button type="button" class="bt sec" data-pessoas>${r.pessoas === 1 ? 'Ver a pessoa' : `Ver as ${esc(plural(r.pessoas, 'pessoa', 'pessoas'))}`}</button>` : ''}${muda ? '<button type="button" class="bt sec" data-mun>Mudar municípios</button><button type="button" class="bt sec" data-nome>Renomear</button>' : ''}</div></article>`);
      card.querySelector('[data-pessoas]')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { regiao: r.id }, titulo: `Região ${r.nome}`, origem: e.currentTarget }));
      card.querySelector('[data-nome]')?.addEventListener('click', (e) => janelaNome({ ctx, regiao: r, origem: e.currentTarget, depois: mudou }));
      card.querySelector('[data-mun]')?.addEventListener('click', (e) => janelaMunicipios({ ctx, regiao: r, origem: e.currentTarget, depois: mudou }));
      lista.append(card);
    }
    area.replaceChildren(topo, regioes.length ? lista : Estado.vazio({ titulo: 'Nenhuma região ainda', texto: muda ? 'Crie a primeira região e inclua os municípios dela.' : 'Peça a quem tem Acesso total para criar a primeira.' }));
  }
  return carregar().then(() => { if (abrirCriar && ctx.pode.tudo && area.isConnected) criar?.click(); });
}

// criar (sem regiao) ou renomear (com regiao)
function janelaNome({ ctx, regiao = null, regioes = [], origem, depois }) {
  const form = html(`<form class="secao" novalidate><div class="campo"><label for="rg-nome">Nome da região</label><p class="dica" id="rg-nome-d">${NOME_REGIAO.dica}</p><input id="rg-nome" maxlength="${NOME_REGIAO.max}" autocomplete="off" aria-describedby="rg-nome-d rg-nome-e" value="${esc(regiao?.nome || '')}"><p class="retorno erro" id="rg-nome-e"></p></div></form>`);
  if (!regiao && regioes.length) form.append(html(`<div class="campo"><label for="rg-pai">Dentro de <span class="opc">(opcional)</span></label><select id="rg-pai" aria-describedby="rg-pai-e"><option value="">Nenhuma</option>${regioes.map((r) => `<option value="${esc(r.id)}">${esc(r.nome)}</option>`).join('')}</select><p class="retorno erro" id="rg-pai-e"></p></div>`));
  // o erro aparece no campo dele; o que não é de campo fica acima do botão
  const noCampo = (id, texto) => { const c = form.querySelector(id); form.querySelector(`${id}-e`).textContent = texto; if (texto) { c.setAttribute('aria-invalid', 'true'); c.focus(); } else c.removeAttribute('aria-invalid'); };
  for (const id of ['#rg-nome', '#rg-pai']) form.querySelector(id)?.addEventListener('input', () => noCampo(id, ''));
  const erro = html('<p class="retorno erro" role="alert"></p>');
  const ok = html(`<button type="submit" class="bt cheio">${regiao ? 'Salvar o nome' : 'Criar região'}</button>`);
  form.append(erro, ok);
  const j = abrirJanela({ titulo: regiao ? 'Renomear região' : 'Criar região', estreita: true, conteudo: form, origem });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const { erro: nomeErrado, valor: nome } = NOME_REGIAO.norm(form.querySelector('#rg-nome').value);
    if (nomeErrado) { noCampo('#rg-nome', nomeErrado); return; }
    ok.disabled = true;
    try {
      if (regiao) await dados.regiao_mudar(ctx.acesso, regiao.id, { nome });
      else {
        const paiId = form.querySelector('#rg-pai')?.value || null;
        const pai = regioes.find((r) => r.id === paiId);
        await dados.regiao_criar(ctx.acesso, nome, pai ? pai.nivel + 1 : 0, paiId);
      }
      j.fechar();
      avisar(regiao ? `Região renomeada para ${nome}.` : `Região ${nome} criada. Agora inclua os municípios.`);
      depois();
    } catch (ex) {
      ok.disabled = false;
      const campo = { regiao_nome_invalido: '#rg-nome', regiao_nivel_invalido: '#rg-pai', regiao_pai_invalida: '#rg-pai' }[ex.codigo];
      if (campo && form.querySelector(campo)) noCampo(campo, ex.message); else erro.textContent = ex.message;
    }
  });
  form.querySelector('#rg-nome').focus();
}

// municípios da região: tirar (com Desfazer) e incluir pela busca
function janelaMunicipios({ ctx, regiao, origem, depois }) {
  let atuais = regiao.municipios.map((m) => m.cod);
  let mudou = false;
  const caixa = html(`<div class="secao"><div class="campo"><label for="rg-busca">Incluir município</label><input id="rg-busca" type="search" autocomplete="off" placeholder="Digite 3 letras do nome"></div>
    <ul class="linhas-simples rg-achados" aria-live="polite"></ul><h3 class="t-subtitulo rg-titulo"></h3><ul class="linhas-simples rg-atuais"></ul></div>`);
  const j = abrirJanela({ titulo: `Municípios: ${regiao.nome}`, conteudo: caixa, origem, aoFechar: () => { if (mudou) depois(); } });
  const achados = caixa.querySelector('.rg-achados');
  let nomes = new Map();

  async function desenharAtuais() {
    nomes = new Map([...nomes, ...(await nomesDosMunicipios(atuais))]);
    caixa.querySelector('.rg-titulo').textContent = `Na região: ${plural(atuais.length, 'município', 'municípios')}`;
    const ul = caixa.querySelector('.rg-atuais');
    ul.innerHTML = atuais.length ? '' : '<li class="apoio">Nenhum município ainda. Use a busca acima.</li>';
    for (const cod of [...atuais].sort((a, b) => compararNomes(nomes.get(a) || a, nomes.get(b) || b))) {
      const li = html(`<li><span>${esc(nomes.get(cod) || cod)}</span><button type="button" class="bt sec">Tirar</button></li>`);
      li.querySelector('button').addEventListener('click', () => {
        atuais = atuais.filter((c) => c !== cod);
        desenharAtuais();
        gravarComAviso(`${nomes.get(cod) || 'Município'} sai da região.`, () => dados.regiao_municipio_tirar(ctx.acesso, regiao.id, [cod]), {
          depois: () => { mudou = true; if (atuais.includes(cod)) { atuais = atuais.filter((c) => c !== cod); desenharAtuais(); } },
          voltar: () => { atuais.push(cod); desenharAtuais(); } });
      });
      ul.append(li);
    }
  }

  let espera;
  caixa.querySelector('#rg-busca').addEventListener('input', (e) => {
    clearTimeout(espera);
    const texto = e.target.value.trim();
    if (texto.length < 3) { achados.innerHTML = ''; return; }
    espera = setTimeout(async () => {
      try {
        const r = await dados.municipios_buscar(texto);
        const lista = (r.municipios || []).slice(0, 8);
        achados.innerHTML = lista.length ? '' : '<li class="apoio">Nenhum município com este nome.</li>';
        for (const m of lista) {
          const dentro = atuais.includes(m.cod);
          const li = html(`<li><span>${esc(m.nome)} - ${esc(m.uf)}</span>${dentro ? '<span class="t-legenda">Já está na região</span>' : '<button type="button" class="bt sec">Incluir</button>'}</li>`);
          li.querySelector('button')?.addEventListener('click', async (ev) => {
            ev.currentTarget.disabled = true;
            try {
              await dados.regiao_municipio_incluir(ctx.acesso, regiao.id, [m.cod]);
              mudou = true;
              atuais.push(m.cod);
              nomes.set(m.cod, `${m.nome} - ${m.uf}`);
              li.replaceChildren(html(`<span>${esc(m.nome)} - ${esc(m.uf)}</span>`), html('<span class="t-legenda">Incluído</span>'));
              anunciar(`${m.nome} incluído na região.`);
              desenharAtuais();
            } catch (ex) { ev.currentTarget.disabled = false; avisar(`Não foi possível incluir. ${ex.message}`); }
          });
          achados.append(li);
        }
      } catch (ex) { achados.innerHTML = `<li class="retorno erro">${esc(ex.message)}</li>`; }
    }, 250);
  });
  desenharAtuais();
  caixa.querySelector('#rg-busca').focus();
  return j;
}
