/* web/js/telas/liderancas.js
   Colunas do filtro Lideranças, na Lista: Entraram em 14 dias, Na rede e Ver a rede.
   Os 2 números vêm de rede_abrir. A tela pede só as lideranças da página à vista, até 4 chamadas ao mesmo tempo. Quando 2
   ou mais têm quem trouxe em comum, 1 chamada por quem trouxe serve a todas: rede_abrir devolve os números de cada direta.
   Enquanto chega, a célula diz "carregando". Se falhar, diz "não carregou" e tenta de novo: nunca mostra 0. */
import dados from '../dados.js';
import { esc, fNum, plural } from '../util.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { COLUNAS } from './lista-pessoas.js';
import { emLotes } from './rede-dados.js';

const nomes = new Intl.Collator('pt-BR');

// aoOrdenar(): os números chegaram e a página ficou em ordem de atividade
export function Liderancas({ ctx, verRede, lista, aoOrdenar }) {
  let redes = new Map(); // id -> { rede, novos_14d } | 'espera' | 'falha'
  let ordenar = false; // a lista inteira coube na página: dá para pôr as mais ativas primeiro

  const celula = (id, campo, quem) => {
    const r = redes.get(id);
    if (r === 'falha') return `<span class="nao-carregou">não carregou <button type="button" class="bt link" data-de-novo aria-label="Tentar de novo os números de ${esc(quem)}">Tentar de novo</button></span>`;
    if (!r || r === 'espera') return '<span class="t-legenda">carregando</span>';
    const n = r[campo];
    const rotulo = campo === 'rede' ? `Ver ${plural(n, 'pessoa', 'pessoas')} da rede de ${quem}` : `Ver ${plural(n, 'pessoa que entrou', 'pessoas que entraram')} na rede de ${quem} em 14 dias`;
    return `<button type="button" class="bt link" data-lider="${campo}" aria-label="${esc(rotulo)}">${fNum.format(n)}</button>`;
  };
  const numero = (campo, nome) => ({ campo, nome, num: true, formato: (l) => `<span data-celula="${campo}">${celula(l.id, campo, l.nome || 'esta pessoa')}</span>` });
  const colunas = [COLUNAS.nome, COLUNAS.cidade, COLUNAS.celular, COLUNAS.papel, numero('novos_14d', 'Entraram em 14 dias'), numero('rede', 'Na rede'),
    { campo: 'id', nome: 'Árvore', formato: (l) => `<button type="button" class="bt link" data-ver-rede aria-label="Ver a rede de ${esc(l.nome || 'esta pessoa')}">Ver a rede</button>` }];

  const linhaDe = (id) => lista().querySelector(`tr[data-k="${CSS.escape(id)}"]`);
  function pintar(l) {
    const tr = linhaDe(l.id);
    for (const c of ['novos_14d', 'rede']) { const alvo = tr?.querySelector(`[data-celula="${c}"]`); if (alvo) alvo.innerHTML = celula(l.id, c, l.nome || 'esta pessoa'); }
  }

  async function pedir(linhas) {
    const minhas = redes;
    linhas.forEach((l) => { minhas.set(l.id, 'espera'); pintar(l); });
    const porPai = new Map();
    for (const l of linhas) { const k = l.indicado_por || l.id; if (!porPai.has(k)) porPai.set(k, []); porPai.get(k).push(l); }
    // { de: quem abrir, linhas }: o pai só compensa com 2 ou mais
    const chamadas = [...porPai].flatMap(([pai, ls]) => (ls.length > 1 ? [{ de: pai, linhas: ls }] : [{ de: ls[0].id, linhas: ls }]));
    const guardar = (l, n) => { minhas.set(l.id, n && n.rede != null && n.novos_14d != null ? { rede: n.rede, novos_14d: n.novos_14d } : 'falha'); if (minhas === redes) pintar(l); };
    const uma = async (l) => { try { guardar(l, (await dados.rede_abrir(ctx.acesso, l.id)).numeros); } catch { guardar(l, null); } };
    await emLotes(chamadas, async ({ de, linhas: ls }) => {
      if (ls.length === 1) { await uma(ls[0]); return; }
      let diretas;
      try { diretas = new Map((await dados.rede_abrir(ctx.acesso, de)).diretas.map((d) => [d.id, d])); }
      // quem trouxe pode estar fora da área do perfil: pede uma por uma
      catch (e) { if (e.codigo === 'fora_do_escopo') { for (const l of ls) await uma(l); } else ls.forEach((l) => guardar(l, null)); return; }
      for (const l of ls) if (diretas.has(l.id)) guardar(l, diretas.get(l.id)); else await uma(l);
    }, { parar: () => minhas !== redes });
    // mais ativas primeiro: entradas na rede em 14 dias, depois o tamanho da rede
    if (minhas === redes && ordenar && [...redes.values()].every((r) => r.rede != null)) {
      ordenar = false;
      lista().ordenar((a, b) => redes.get(b.id).novos_14d - redes.get(a.id).novos_14d || redes.get(b.id).rede - redes.get(a.id).rede || nomes.compare(a.nome || '', b.nome || ''));
      aoOrdenar('Da mais ativa para a menos ativa: mais entradas na rede em 14 dias primeiro.');
    }
  }

  function carregar(linhas) {
    ligarCliques();
    const faltam = linhas.filter((l) => !redes.has(l.id));
    if (faltam.length) pedir(faltam);
  }
  let ligada = false;
  function ligarCliques() {
    if (ligada) return;
    ligada = true;
    lista().addEventListener('click', (e) => {
      const b = e.target.closest('[data-lider], [data-ver-rede], [data-de-novo]');
      if (!b) return;
      const tr = b.closest('tr'), id = tr.dataset.k, nome = tr.querySelector('.linha-abrir').textContent.trim();
      if ('verRede' in b.dataset) { verRede(id); return; }
      if ('deNovo' in b.dataset) { pedir([{ id, nome }]); return; }
      const novos = b.dataset.lider === 'novos_14d';
      abrirListaPessoas({ ctx, filtro: { sub_rede_de: id, ...(novos ? { chave: 'novos_14d' } : {}) }, titulo: novos ? `Rede de ${nome}: entradas em 14 dias` : `Rede de ${nome}`, origem: b });
    });
  }
  return { colunas, carregar,
    esquecer: () => { redes = new Map(); },
    // chamada a cada resposta da lista: diz a ordem que a pessoa vê até os números chegarem
    ordem: (r) => { ordenar = r.paginas <= 1; return `Da entrada mais nova para a mais antiga.${ordenar ? '' : ' Com mais de 1 página, a lista segue a ordem do banco.'}`; } };
}
