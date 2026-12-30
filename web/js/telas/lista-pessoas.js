/* web/js/telas/lista-pessoas.js
   Lista de pessoas ligada a pessoas_listar: a mesma na tela Rede e na janela que abre de um número.
   fixo: filtro que a lista sempre leva (a chave do número). inicial: filtros já ligados.
   Ações em volume numa barra única (pessoa_acao). A gravação espera o aviso sumir: "Desfazer" cancela antes.
   O total da lista é o total do banco para o mesmo filtro: o número do cartão e a lista somam igual. */
import dados from '../dados.js';
import { fDataHora, plural } from '../formato.js';
import { esc, html, iniciais, nomeDe } from '../util.js';
import { Lista } from '../componentes/lista.js';
import { avisar } from '../componentes/aviso.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { abrirJanela } from '../componentes/janela.js';
import { PeJanela } from '../componentes/pe-janela.js';
import { PAPEIS, SITUACOES, TIPOS_CONTATO, RESULTADOS_CONTATO, PAPEIS_MUDAR, rotulo } from './filtros.js';
import { podeMensagem, quemTrouxe } from '../regras.js';

const POR_PAGINA = 50;

// janela curta com selects e um botão; devolve os valores escolhidos
export function escolher({ titulo, campos, rotulo: rotuloBt, origem, nota = '' }) {
  return new Promise((resolver) => {
    const form = html('<form class="secao" novalidate></form>');
    if (nota) form.append(html(`<p class="apoio">${esc(nota)}</p>`));
    campos.forEach((c, i) => form.append(html(`<div class="campo"><label for="esc-${i}">${esc(c.nome)}</label><select id="esc-${i}" name="${esc(c.campo)}" required><option value="">Escolha</option>${c.opcoes.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></div>`)));
    const erro = html('<p class="retorno erro" role="alert"></p>');
    form.append(PeJanela(erro, html(`<button type="submit" class="bt cheio">${esc(rotuloBt)}</button>`)));
    let feito = false;
    const j = abrirJanela({ titulo, estreita: true, conteudo: form, origem, aoFechar: () => { if (!feito) resolver(null); } });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Object.fromEntries(campos.map((c) => [c.campo, form.elements[c.campo].value]));
      const falta = campos.find((c) => !v[c.campo]);
      if (falta) { erro.textContent = `Escolha: ${falta.nome}.`; form.elements[falta.campo].focus(); return; }
      feito = true;
      j.fechar();
      resolver(v);
    });
    form.querySelector('select').focus();
  });
}

// Registrar contato: com alguém que não autorizou mensagens na escolha, "Mensagem" sai da lista e a nota diz por quê.
// O banco com 60 migrações ou mais recusa o que a tela esconde.
export function escolherContato(pessoas, origem) {
  const sem = pessoas.filter((p) => podeMensagem(p) === false).length;
  const nota = !sem ? '' : pessoas.length === 1 ? 'Esta pessoa não autorizou mensagens.'
    : `${plural(sem, 'pessoa escolhida não autorizou', 'pessoas escolhidas não autorizaram')} mensagens. Para registrar mensagem, tire ${sem === 1 ? 'essa pessoa' : 'essas pessoas'} da escolha.`;
  return escolher({ titulo: 'Registrar contato feito', rotulo: 'Registrar contato', origem, nota,
    campos: [{ campo: 'tipo', nome: 'Como foi o contato', opcoes: sem ? TIPOS_CONTATO.filter(([t]) => t !== 'mensagem') : TIPOS_CONTATO }, { campo: 'resultado', nome: 'Resultado', opcoes: RESULTADOS_CONTATO }] });
}

// A janela da ação fica aberta enquanto a lista pode mudar por trás dela (a busca digitada, o Voltar do navegador).
// A ação só vale se a seleção ainda é a mesma; se não é, a pessoa escolhe de novo.
function aindaMarcadas(antes, marcadas) {
  const ids = antes.map((l) => l.id), agora = new Set(marcadas().map((l) => l.id));
  if (ids.length === agora.size && ids.every((id) => agora.has(id))) return ids;
  avisar('A lista mudou e nada foi gravado. Marque as pessoas de novo.');
  return null;
}

// ações em volume: só as que o perfil pode fazer (permissoes.js)
function acoesDo(ctx, recarregar) {
  const nome = (n) => plural(n, 'pessoa', 'pessoas');
  const contato = { rotulo: 'Registrar contato feito', executar: async (marcadas, limpar) => {
    const antes = marcadas(), v = await escolherContato(antes);
    if (!v) return;
    const ids = aindaMarcadas(antes, marcadas);
    if (!ids) return;
    limpar();
    gravarComAviso(`Contato registrado para ${nome(ids.length)}.`, () => dados.pessoa_acao(ctx.acesso, ids, 'registrar_contato', v), { depois: recarregar });
  } };
  const confirmar = { rotulo: 'Marcar celular confirmado', executar: (marcadas, limpar) => {
    const ids = marcadas().map((l) => l.id);
    limpar();
    gravarComAviso(`Celular confirmado para ${nome(ids.length)}.`, () => dados.pessoa_acao(ctx.acesso, ids, 'marcar_confirmado'), { depois: recarregar });
  } };
  const papel = { rotulo: 'Mudar papel', executar: async (marcadas, limpar) => {
    const antes = marcadas();
    const v = await escolher({ titulo: 'Mudar papel', campos: [{ campo: 'papel', nome: 'Papel novo', opcoes: PAPEIS_MUDAR }], rotulo: 'Mudar papel' });
    if (!v) return;
    const ids = aindaMarcadas(antes, marcadas);
    if (!ids) return;
    limpar();
    gravarComAviso(`Papel ${nomeDe(PAPEIS, v.papel)} para ${nome(ids.length)}.`, () => dados.pessoa_acao(ctx.acesso, ids, 'mudar_papel', v), { depois: recarregar });
  } };
  const planilha = { rotulo: 'Baixar planilha', executar: async (marcadas, limpar) => {
    try {
      const r = await dados.pessoa_acao(ctx.acesso, marcadas().map((l) => l.id), 'baixar_planilha');
      const { baixarSelecionadas } = await import('./planilha-pessoas.js');
      baixarSelecionadas(r.linhas || []);
      limpar();
      avisar(`Planilha com ${nome(r.afetadas)} baixada.`);
    } catch (e) { avisar(`Não foi possível baixar. ${e.message}`); }
  } };
  const { pode } = ctx;
  return [...(pode.contato ? [contato] : []), ...(pode.editar && ctx.tipo === 'total' ? [confirmar] : []), ...(pode.tudo ? [papel] : []), planilha];
}

// Avatar com as iniciais: o texto vem do CSS (data-iniciais), para não entrar no nome lido nem copiado.
export const avatar = (id, nome) => `<span class="avatar c${([...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 5) + 1}" data-iniciais="${esc(iniciais(nome))}" aria-hidden="true"></span>`;
export const COLUNAS = {
  nome: { campo: 'nome', nome: 'Nome', principal: true, formato: (l) => `<span class="com-avatar">${avatar(l.id, l.nome)}<span>${esc(l.nome || 'Pessoa')}</span></span>` },
  cidade: { campo: 'municipio', nome: 'Cidade', formato: (l) => `${esc(l.municipio)} - ${esc(l.uf)}` },
  celular: { campo: 'situacao', nome: 'Celular', formato: (l) => `<span class="situacao ${esc(l.situacao)}">${esc(nomeDe(SITUACOES, l.situacao))}</span>${podeMensagem(l) === false ? '<span class="sem-mensagem">Não autorizou mensagens</span>' : ''}` },
  papel: { campo: 'papel', nome: 'Papel', formato: (l) => esc(nomeDe(PAPEIS, l.papel)) },
  entrada: { campo: 'entrada_em', nome: 'Entrada', data: true, formato: (l) => esc(fDataHora(l.entrada_em)) },
  indicada: { campo: 'indicado_por_nome', nome: 'Quem trouxe', formato: (l) => esc(quemTrouxe(l)) },
};
// sem a permissão de ver nomes, o banco não manda quem trouxe: a coluna sai
export const colunasDePessoas = (ctx) => Object.values(COLUNAS).filter((c) => ctx.pode.verDados || c !== COLUNAS.indicada);

/* rede: na tela Rede, os filtros e a contagem são do cabeçalho: { colunas, aoCarregar, aoFalhar, aoLimpar, aoMudar }.
   aoMudar(naTela): uma ação gravou; naTela diz se esta lista ainda está à vista e se recarrega. Na janela de um número, a lista tem a própria busca, Celular e Papel. */
export function ListaPessoas({ ctx, fixo = {}, inicial = {}, aoAbrir = null, rede = null }) {
  let totalBase = null;
  const fonte = async (extra, pagina) => {
    // Lideranças, na Rede: a lista própria do banco traz os números e a ordem
    const listar = rede && extra.chaves?.includes('liderancas') ? dados.liderancas_listar : dados.pessoas_listar;
    const r = await listar(ctx.acesso, { ...fixo, ...extra }, pagina);
    // "4 de 11": o total sem os filtros que a pessoa ligou. A Rede conta a base dela.
    const temExtra = Object.keys(extra).some((k) => !(k in fixo));
    if (!rede && temExtra && totalBase == null) totalBase = (await dados.pessoas_listar(ctx.acesso, fixo, 1)).total;
    if (!temExtra) totalBase = r.total;
    return { total: r.total, total_sem_filtro: totalBase, pagina: r.pagina, paginas: Math.max(1, Math.ceil(r.total / (r.por_pagina || POR_PAGINA))), linhas: r.linhas };
  };
  let lista;
  // depois de gravar, a base também pode ter mudado
  const recarregar = () => { totalBase = null; if (rede) rede.aoMudar(lista.isConnected); if (!rede || lista.isConnected) lista.recarregar(); };
  lista = Lista({
    fonte, inicial, aoAbrir, busca: ctx.pode.verDados, rotuloBusca: 'Buscar por nome ou celular',
    filtros: rede ? [] : [{ campo: 'situacao', nome: 'Celular', todos: 'Todos', opcoes: SITUACOES }, { campo: 'papel', nome: 'Papel', todos: 'Todos', opcoes: PAPEIS }],
    rotuloFiltro: (campo, valor) => (campo === 'texto' ? `Nome ou celular: ${valor}` : rotulo(campo, valor)),
    colunas: rede?.colunas || colunasDePessoas(ctx), acoes: acoesDo(ctx, recarregar),
    ...(rede ? { topo: false, aoCarregar: rede.aoCarregar, aoFalhar: rede.aoFalhar, aoLimpar: rede.aoLimpar } : {}),
  });
  lista.mudou = recarregar;
  return lista;
}
