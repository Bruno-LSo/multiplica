/* web/js/componentes/busca.js
   Busca que leva a tudo, em janela no centro: telas e visões, ações e pessoas (padrão combobox da ARIA).
   itens: [{ grupo, nome, detalhe?, icone?, palavras?, executar(fechar) }], já só com o que o perfil abre.
   cidades(): promessa com [[código, 'Cidade - UF']] dos municípios da rede, pedida 1 vez, na primeira letra; ou null.
   buscarPessoas(texto): { total, linhas: [{ id, nome, detalhe }] }, ou null para quem não tem a permissão.
   Pessoa: espera a digitação parar e pede pelo menos 2 caracteres. Setas escolhem, Enter abre, Esc fecha. */
import { esc, html, iniciais } from '../util.js';
import { plural } from '../formato.js';
import { abrirJanela } from './janela.js';
import { icone } from './icones.js';
import { casa } from '../rotas-app.js';

const ESPERA = 250;
let aberta = null; // a busca aberta: o atalho de novo só devolve o foco ao campo

export function abrirBusca({ itens, buscarPessoas = null, aoAbrirPessoa = null, aoVerTodas = null, cidades = null, aoAbrirCidade = null, origem = null }) {
  if (aberta) { aberta.focus(); return; }
  const corpo = html(`<div class="busca"><div class="campo"><label for="busca-tudo">${buscarPessoas ? 'Pessoa, cidade, tela ou ação' : cidades ? 'Cidade, tela ou ação' : 'Tela ou ação'}</label>
    <input id="busca-tudo" type="text" enterkeyhint="go" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="busca-achados"></div>
    <p class="retorno" role="status"></p><div class="busca-achados" id="busca-achados" role="listbox" aria-label="Resultados"></div></div>`);
  const campo = corpo.querySelector('input'), lista = corpo.querySelector('.busca-achados'), retorno = corpo.querySelector('.retorno');
  let visiveis = [], ativo = 0, pessoas = null, pedido = 0, relogio, municipios = null, erroCidades = '';

  const j = abrirJanela({ titulo: 'Buscar', conteudo: corpo, origem, aoFechar: () => { aberta = null; clearTimeout(relogio); pedido += 1; } });
  aberta = campo;

  const marcar = () => {
    lista.querySelectorAll('[role="option"]').forEach((el, i) => {
      el.setAttribute('aria-selected', String(i === ativo));
      if (i === ativo) { campo.setAttribute('aria-activedescendant', el.id); el.scrollIntoView({ block: 'nearest' }); }
    });
    if (!visiveis.length) campo.removeAttribute('aria-activedescendant');
  };

  function desenhar() {
    const q = campo.value.trim();
    const achados = q ? itens.filter((i) => casa(`${i.nome} ${i.palavras || ''} ${i.detalhe || ''}`, q)) : itens;
    const grupos = new Map();
    const por = (g, i) => { if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(i); };
    for (const p of pessoas?.linhas || []) por('Pessoas', { nome: p.nome, detalhe: p.detalhe, avatar: iniciais(p.nome), executar: () => aoAbrirPessoa(p) });
    if (pessoas && pessoas.total > pessoas.linhas.length) por('Pessoas', { nome: `Ver as ${plural(pessoas.total, 'pessoa', 'pessoas')} na lista`, icone: 'rede', executar: () => { j.fechar(); aoVerTodas(q); } });
    if (q.length >= 2) for (const [cod, nome] of (municipios || []).filter(([, n]) => casa(n, q)).slice(0, 6)) por('Cidades', { nome, detalhe: 'Abrir a Rede com este filtro', icone: 'mapa', executar: () => { j.fechar(); aoAbrirCidade(cod); } });
    for (const i of achados) por(i.grupo, i);
    visiveis = [...grupos.values()].flat();
    ativo = Math.min(ativo, Math.max(0, visiveis.length - 1));
    let n = 0;
    lista.innerHTML = [...grupos].map(([g, linhas]) => `<div class="busca-grupo" role="group" aria-label="${esc(g)}"><p class="rotulo" aria-hidden="true">${esc(g)}</p>${linhas.map((i) => `<div class="busca-item" role="option" id="busca-${n}" data-i="${n++}">
      ${i.avatar ? `<span class="avatar" aria-hidden="true">${esc(i.avatar)}</span>` : `<span class="ic">${icone(i.icone)}</span>`}<span class="txt"><b>${esc(i.nome)}</b>${i.detalhe ? `<span>${esc(i.detalhe)}</span>` : ''}</span></div>`).join('')}</div>`).join('');
    marcar();
    const procura = buscarPessoas && q.length >= 2;
    const espera = procura && !pessoas ? 'Buscando pessoas.' : cidades && q.length >= 2 && !municipios && !erroCidades ? 'Buscando cidades.' : '';
    retorno.textContent = pessoas?.erro ? `Não foi possível buscar pessoas. ${pessoas.erro}`
      : erroCidades && q.length >= 2 ? `Não foi possível buscar cidades. ${erroCidades}`
      : espera ? espera
        : pessoas?.aviso && !visiveis.length ? pessoas.aviso
        : visiveis.length ? ''
          : buscarPessoas ? 'Nada encontrado. Confira a escrita, ou digite só o primeiro nome, o celular ou uma cidade com pessoas na rede.' : 'Nada encontrado. Digite o nome de uma tela ou de uma ação.';
  }

  // a lista de municípios do filtro Cidade: 1 pedido por abertura da busca
  let pediuCidades = false;
  async function pedirCidades() {
    if (!cidades || pediuCidades) return;
    pediuCidades = true;
    erroCidades = '';
    try { municipios = await cidades(); } catch (e) { pediuCidades = false; if (e.codigo === 'sessao_invalida') return; erroCidades = e.message; }
    desenhar();
  }

  async function procurar() {
    const q = campo.value.trim();
    const meu = ++pedido;
    let r;
    try { r = await buscarPessoas(q); } catch (e) { if (e.codigo === 'sessao_invalida') return; r = { total: 0, linhas: [], erro: e.message }; }
    if (meu !== pedido) return;
    pessoas = r;
    desenhar();
  }
  campo.addEventListener('input', () => {
    clearTimeout(relogio);
    pedido += 1;
    pessoas = null;
    ativo = 0;
    pedirCidades();
    desenhar();
    if (buscarPessoas && campo.value.trim().length >= 2) relogio = setTimeout(procurar, ESPERA);
  });
  const abrir = (i) => { if (i) i.executar(j.fechar); };
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (visiveis.length) { ativo = (ativo + (e.key === 'ArrowDown' ? 1 : -1) + visiveis.length) % visiveis.length; marcar(); }
    } else if (e.key === 'Enter') { e.preventDefault(); abrir(visiveis[ativo]); }
  });
  // o foco fica no campo: o toque não o tira
  lista.addEventListener('pointerdown', (e) => e.preventDefault());
  lista.addEventListener('click', (e) => { const el = e.target.closest('[data-i]'); if (el) abrir(visiveis[+el.dataset.i]); });
  desenhar();
  campo.focus();
}
