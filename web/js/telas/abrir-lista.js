/* web/js/telas/abrir-lista.js
   Abre a lista que soma um número, numa janela no centro. A lista nasce do cartão clicado.
   Pessoas: pessoas_listar com a chave do número. Municípios: mapa_dados (a organização vê números, nunca nomes).
   Pedidos: a tela Rede com o filtro Pedidos de exclusão. A lista e o número dão o mesmo total. */
import dados from '../dados.js';
import { abrirJanela } from '../componentes/janela.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { Estado } from '../componentes/estado.js';
import { ListaPessoas } from './lista-pessoas.js';
import { abrirFicha } from './ficha.js';

export function abrirListaPessoas({ ctx, filtro, titulo, origem }) {
  let lista;
  lista = ListaPessoas({ ctx, fixo: filtro, aoAbrir: (l, b) => abrirFicha({ ctx, id: l.id, origem: b, aoMudar: () => lista.mudou() }) });
  return abrirJanela({ titulo, conteudo: lista, origem });
}

// medida: [singular, plural] do que o número soma em cada município
export function abrirListaCidades({ ctx, indicador, campanha = null, titulo, medida = ['pessoa', 'pessoas'], origem }) {
  const caixa = document.createElement('div');
  caixa.append(Estado.carregando('lista'));
  const j = abrirJanela({ titulo, conteudo: caixa, origem });
  const contaMunicipios = indicador === 'cidades';
  const carregar = () => dados.mapa_dados(ctx.acesso, indicador, campanha).then((m) => {
    caixa.replaceChildren(Lista({
      fonte: fonteLocal(m.municipios),
      colunas: [{ campo: 'nome', nome: 'Município', principal: true }, { campo: 'uf', nome: 'UF' },
        ...(contaMunicipios ? [] : [{ campo: 'valor', nome: medida[1].replace(/^./, (c) => c.toUpperCase()), num: true }])],
      medida: ['município', 'municípios'], medidaSoma: contaMunicipios ? null : medida, chaveLinha: 'cod', rotuloBusca: 'Buscar pelo município',
    }));
  }).catch((e) => caixa.replaceChildren(Estado.erro({ texto: e.message, tentar: carregar })));
  carregar();
  return j;
}

// abre o que soma o número, pela lista que o banco diz (registro de métricas)
export function abrirNumero({ ctx, numero: n, origem, campanha = null, filtroExtra = {} }) {
  if (n.lista === 'pedidos') { location.hash = '#/rede?visao=lista&pedidos=1'; return null; }
  if (n.lista === 'municipios' || ctx.tipo === 'organizacao') {
    return abrirListaCidades({ ctx, indicador: n.chave, campanha, titulo: `${n.rotulo}: por município`, origem });
  }
  return abrirListaPessoas({ ctx, filtro: { ...filtroExtra, chave: n.chave }, titulo: n.rotulo, origem });
}
