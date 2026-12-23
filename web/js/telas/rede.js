/* web/js/telas/rede.js
   Rede: todas as pessoas num lugar só. 3 visões no alto (Lista, Quem trouxe quem, Mapa) e 3 toques ao lado
   (Lideranças, Regiões, Pedidos de exclusão). A Liderança vê só a rede dela. As visões vivem em pessoas.js e mapa.js.
   A visão e os filtros ficam no endereço (#/rede?visao=lista&cidade=...), para voltar e mandar o link.
   Os filtros da Lista ficam guardados enquanto a pessoa passa pelas outras visões. */
import { esc, html } from '../util.js';
import { Estado } from '../componentes/estado.js';

const deQuem = { lista: 'pessoas', rede: 'pessoas', liderancas: 'pessoas', pedidos: 'pessoas', mapa: 'mapa', regioes: 'mapa' };
const MODULOS = { pessoas: () => import('./pessoas.js'), mapa: () => import('./mapa.js') };

export async function telaRede(alvo, ctx, params) {
  const visoes = ctx.casca.visoes;
  const pedida = params.get('visao');
  // visão que o perfil não abre: a casca mostra "sem permissão"
  if (pedida && deQuem[pedida] && !visoes.some((v) => v.chave === pedida)) throw Object.assign(new Error('O seu perfil não abre esta visão.'), { codigo: 'sem_permissao' });
  let visao = visoes.some((v) => v.chave === pedida) ? pedida : visoes[0].chave;

  const botao = (v) => `<button type="button" class="visao" data-visao="${v.chave}" aria-pressed="${v.chave === visao}">${esc(v.nome)}</button>`;
  const grupo = (classe, nome, itens) => (itens.length ? `<div class="${classe}" role="group" aria-label="${nome}">${itens.map(botao).join('')}</div>` : '');
  const seletor = html(`<div class="visoes-linha">${grupo('visoes', 'Visão', visoes.filter((v) => v.principal))}${grupo('toques', 'Outras visões', visoes.filter((v) => !v.principal))}</div>`);
  const area = html('<div class="visao-area"></div>');
  const topo = html('<div class="secao-topo"><h1>Rede</h1></div>');
  // sem Gestão na barra, as planilhas da pessoa ficam aqui
  if (ctx.casca.soltas.includes('planilhas')) topo.append(html('<a class="bt sec" href="#/planilhas">Planilhas</a>'));
  alvo.replaceChildren(topo, seletor, area);

  let daLista = new URLSearchParams();
  const guardar = (p) => { p.set('visao', visao); if (visao === 'lista') daLista = new URLSearchParams(p); ctx.mudarEndereco(p); };
  const trocar = (v, p = new URLSearchParams(v === 'lista' ? daLista : '')) => {
    visao = v;
    seletor.querySelectorAll('[data-visao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.visao === v)));
    guardar(p);
    return desenhar(p);
  };
  seletor.addEventListener('click', (e) => { const b = e.target.closest('[data-visao]'); if (b && b.dataset.visao !== visao) trocar(b.dataset.visao); });

  // a árvore abre na pessoa pedida; a lista abre com os filtros do endereço
  const nav = { abrirRede: (id) => trocar('rede', new URLSearchParams(id ? { pessoa: id } : {})) };
  let pedido = 0;
  async function desenhar(p) {
    const minha = visao, meu = ++pedido;
    // cada pedido desenha numa caixa própria: a resposta atrasada de outra visão não aparece
    const caixa = html('<div class="visao-area"></div>');
    caixa.append(Estado.carregando(deQuem[minha] === 'mapa' ? 'cartoes' : 'lista'));
    area.replaceChildren(caixa);
    try {
      const m = await MODULOS[deQuem[minha]]();
      if (meu !== pedido) return;
      await m.VISOES[minha](caixa, ctx, p, { guardar, nav });
    } catch (e) {
      if (e.codigo === 'sessao_invalida') return;
      caixa.replaceChildren(Estado.erro({ texto: e.message, tentar: () => desenhar(p) }));
    }
  }
  if (visao === 'lista') daLista = new URLSearchParams(params);
  await desenhar(params);
}
