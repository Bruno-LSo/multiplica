/* web/js/telas/pessoas.js
   Visão Lista da tela Rede (rede.js): a lista de pessoas (pessoas_listar), com as colunas próprias quando o filtro
   Lideranças está ligado (liderancas.js), e a fila de pedidos de exclusão (titular_listar).
   Cada visão recebe a área, o estado e o que a tela oferece: ctx, chegou, mudou, limpar, verRede. */
import dados from '../dados.js';
import { fDataHoraFrase } from '../formato.js';
import { esc, html } from '../util.js';
import { Estado } from '../componentes/estado.js';
import { abrirJanela } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { avisar } from '../componentes/aviso.js';
import { ListaPessoas, colunasDePessoas } from './lista-pessoas.js';
import { colunasDeLiderancas, ligarLiderancas, ORDEM } from './liderancas.js';
import { ligado as temGrupo } from './rede-estado.js';
import { metricas } from './rede-dados.js';
import { abrirFicha } from './ficha.js';
import { nomeCompletoDiferente } from '../exibicao.js';

function secaoSemTitulo(titulo, ...filhos) {
  const s = html(`<section class="secao" aria-label="${esc(titulo)}"></section>`);
  s.append(...filhos);
  return s;
}

/* ---------- Lista ---------- */
export async function visaoLista(area, st, tela) {
  const { ctx } = tela;
  const numeros = await metricas();
  let lista, ligado;
  const nota = html(`<p class="apoio" data-ordem-lideres hidden>${ORDEM}</p>`);
  const colunas = (filtro) => { ligado = temGrupo(filtro, 'chaves', 'liderancas'); return ligado ? colunasDeLiderancas(numeros) : colunasDePessoas(ctx); };
  lista = ListaPessoas({ ctx, inicial: st.filtro, rede: {
    colunas: colunas(st.filtro),
    aoCarregar: (r, filtro) => { nota.hidden = !ligado || !r.linhas.length; tela.chegou(r.total, filtro); },
    aoFalhar: tela.semTotal, aoLimpar: tela.limpar, aoMudar: tela.mudou,
  }, aoAbrir: (l, b) => abrirFicha({ ctx, id: l.id, origem: b, aoMudar: () => lista.mudou() }) });
  ligarLiderancas({ ctx, lista, verRede: tela.verRede, numeros });
  const s = secaoSemTitulo('Lista de pessoas', nota, lista);
  // sem Gestão na barra, as outras planilhas da pessoa ficam aqui
  if (ctx.casca.soltas.includes('planilhas')) s.append(html('<p class="apoio">Números e links de convite em planilha: <a class="bt link" href="#/planilhas">Planilhas</a></p>'));
  area.replaceChildren(s);
  return (novo) => { nota.hidden = true; lista.filtrar(novo.filtro, colunas(novo.filtro)); };
}

/* ---------- Pedidos de exclusão ---------- */
export async function visaoPedidos(area, st, tela) {
  const { ctx } = tela;
  const r = await dados.titular_listar(ctx.acesso);
  const linhas = r.linhas || [];
  tela.chegou(r.total ?? linhas.length, null);
  if (!linhas.length) {
    area.replaceChildren(secaoSemTitulo('Pedidos de exclusão', Estado.vazio({ titulo: 'Nenhum pedido aberto', texto: 'Quando um titular pedir a exclusão pelo link pessoal, o pedido aparece aqui com o prazo.' })));
    return;
  }
  const ul = html('<ul class="fazer"></ul>');
  for (const p of linhas) {
    const completo = nomeCompletoDiferente(p);
    const li = html(`<li><span class="txt"><b>${esc(p.nome || 'Titular')}</b>${completo ? `<span class="apoio">Nome completo: ${esc(completo)}.</span>` : ''}<span class="apoio">Pediu a exclusão em ${esc(fDataHoraFrase(p.pedido_em))}.</span>
      <span class="${p.vencido ? 'retorno erro' : 'apoio'}">${p.vencido ? 'Prazo vencido em' : 'Prazo até'} ${esc(fDataHoraFrase(p.prazo_em))}.</span></span>${ctx.pode.atender ? '<button type="button" class="bt">Atender</button>' : ''}</li>`);
    li.querySelector('button')?.addEventListener('click', (e) => confirmarAtender(ctx, p, e.currentTarget, () => tela.mudou()));
    ul.append(li);
  }
  area.replaceChildren(secaoSemTitulo('Pedidos de exclusão', html('<p class="apoio">Do prazo mais curto ao mais longo.</p>'), ul));
}

function confirmarAtender(ctx, p, origem, depois) {
  const nome = p.nome || 'o titular';
  const completo = nomeCompletoDiferente(p);
  const corpo = html(`<div class="secao"><p>Ao atender, o cadastro de <b>${esc(nome)}</b>${completo ? ` (${esc(completo)})` : ''} é apagado.</p>
    <ul class="lista-pontos"><li>Saem o nome, o celular, o <span class="nw">e-mail</span>, o CPF, o nascimento, o endereço, o título de eleitor e as redes sociais.</li>
    <li>O link pessoal é desligado e as autorizações são retiradas.</li><li>Quem esta pessoa trouxe continua na rede.</li></ul>
    <p class="apoio">Não dá para desfazer depois de confirmar.</p></div>`);
  const ok = html('<button type="button" class="bt perigo">Apagar o cadastro</button>');
  const nao = html('<button type="button" class="bt sec">Voltar</button>');
  const acoes = html('<div class="acoes"></div>');
  acoes.append(ok, nao);
  corpo.append(PeJanela(html('<p class="retorno erro" role="alert"></p>'), acoes));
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
