/* web/js/campos/candidatura.js
   CamposCandidatura: partido, cargo, estado, cidade (quando o cargo pede) e número de urna, por lista ou máscara.
   Serve à Nova candidatura e ao Mudar dados da organização e da plataforma.
   id: prefixo dos ids ("nc" dá #nc-cargo). partido: 'editar', 'ler' ou false. numero: mostra o número de urna.
   ano: mostra o ano da eleição, que o banco calcula pelo cargo (listas_cadastro, eleicoes). O ano que a pessoa digita fica.
   A faixa do ano (listas_cadastro, eleicao_faixa) é a mesma na criação e em Mudar dados. Quem decide é o banco.
   Em Mudar dados, o campo abre com o ano atual, e trocar o cargo sugere o ano do cargo novo, com aviso embaixo do campo.
   inicial: { partido_sigla, cargo (chave ou nome), ufs, municipio (código), municipio_nome, numero, eleicao_ano }.
   parcial: Mudar dados. Campo em branco fica como está, e ler() devolve só o que mudou (o banco grava envio parcial).
   ler(): { valor } pronto para p_dados, ou { erro, focar }. */
import dados from '../dados.js';
import { esc, html } from '../util.js';
import { CARGOS, buscarPartido } from '../referencias.js';
import { paraBusca } from '../regras.js';
import { ligarCombo, buscarCidade } from './combo.js';

// o banco manda o nome do cargo; o exemplo guarda às vezes no feminino ("Deputada Estadual")
const raiz = (t) => paraBusca(t || '').split(' ').map((w) => w.replace(/[ao]$/, '')).join(' ');
const chaveDoCargo = (t) => (CARGOS.find(([k, n]) => k === t || raiz(n) === raiz(t)) || [])[0] || '';

export function CamposCandidatura({ id, partido = false, numero = true, ano = false, inicial = {}, parcial = false }) {
  const cargo0 = chaveDoCargo(inicial.cargo), uf0 = (inicial.ufs || [])[0] || '', ano0 = String(inicial.eleicao_ano || '');
  const opc = parcial ? '' : ' <span class="opc">(opcional)</span>';
  const el = html(`<div class="campos-candidatura">
    ${partido === 'editar' ? `<div class="campo"><label for="${id}-partido">Partido</label><input id="${id}-partido" placeholder="Sigla ou nome" value="${esc(inicial.partido_sigla || '')}"><p class="retorno" aria-live="polite"></p></div>` : ''}
    ${partido === 'ler' && inicial.partido_sigla ? `<dl class="ficha-dados"><div><dt>Partido</dt><dd>${esc(inicial.partido_sigla)}</dd></div></dl><p class="dica">O Partido só reúne candidaturas do próprio partido.</p>` : ''}
    <div class="campo"><label for="${id}-cargo">Cargo</label><select id="${id}-cargo"><option value="">Escolha o cargo</option>${CARGOS.map(([k, n]) => `<option value="${k}" ${k === cargo0 ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
    ${ano ? `<div class="campo" data-ano hidden><label for="${id}-ano">Ano da eleição</label><p class="dica" id="${id}-ano-d">${parcial ? 'O campo abre com o ano gravado da eleição desta candidatura. Você pode trocar.' : 'É o ano da próxima eleição do cargo. Mude se for outro.'}</p><input id="${id}-ano" inputmode="numeric" maxlength="4" autocomplete="off" aria-describedby="${id}-ano-d" value="${esc(ano0)}"><p class="retorno" aria-live="polite"></p></div>` : ''}
    <div class="campo"><label for="${id}-uf">Estado</label><select id="${id}-uf"><option value="">${parcial && !uf0 ? 'Fica como está' : 'Escolha o estado'}</option>${uf0 ? `<option value="${esc(uf0)}" selected>${esc(uf0)}</option>` : ''}</select></div>
    <div class="campo" data-cidade hidden><label for="${id}-cidade">Cidade</label><input id="${id}-cidade" value="${esc(inicial.municipio_nome || '')}"><p class="retorno" aria-live="polite"></p></div>
    ${numero ? `<div class="campo"><label for="${id}-numero">Número de urna${opc}</label><p class="dica" id="${id}-numero-d">De 2 a 5 algarismos.</p><input id="${id}-numero" inputmode="numeric" maxlength="5" autocomplete="off" aria-describedby="${id}-numero-d" value="${esc(inicial.numero || '')}"></div>` : ''}
  </div>`);
  const $ = (s) => el.querySelector(s);
  // o banco diz o ano de cada cargo; sem essa lista, o campo não aparece e o banco calcula na gravação
  const campoAno = $(`#${id}-ano`);
  let eleicoes = null, faixa = null, anoTocado = false;
  const mostrarAno = () => {
    if (!campoAno || !(eleicoes || ano0)) return;
    const cargo = $(`#${id}-cargo`).value, mesmo = parcial && cargo === cargo0;
    $('[data-ano]').hidden = !cargo;
    if (anoTocado) return;
    // Mudar dados: com o cargo de hoje, o ano gravado; com outro cargo, a sugestão do banco
    campoAno.value = mesmo ? ano0 : eleicoes?.[cargo] ?? ano0;
    $('[data-ano] .retorno').textContent = parcial && campoAno.value !== ano0 ? `Ano sugerido para o cargo novo.${ano0 ? ` O gravado é ${ano0}.` : ''}` : '';
  };
  campoAno?.addEventListener('input', () => { campoAno.value = campoAno.value.replace(/\D/g, ''); anoTocado = !!campoAno.value; $('[data-ano] .retorno').textContent = ''; });
  // estados por lista; o atual continua escolhido quando a lista chega
  dados.listas_cadastro().then((l) => {
    eleicoes = l.eleicoes || null;
    faixa = l.eleicao_faixa || null;
    mostrarAno();
    const sel = $(`#${id}-uf`);
    const atual = sel.value;
    sel.querySelectorAll('option[value]:not([value=""])').forEach((o) => o.remove());
    sel.insertAdjacentHTML('beforeend', l.ufs.map((u) => `<option value="${esc(u.sigla)}" ${u.sigla === atual ? 'selected' : ''}>${esc(u.nome)}</option>`).join(''));
  }).catch(() => {});

  let sigla = inicial.partido_sigla || null;
  if (partido === 'editar') {
    ligarCombo({ input: $(`#${id}-partido`), minimo: 1, buscar: buscarPartido,
      aoEscolher: (it) => { sigla = it?.valor || null; $(`#${id}-partido`).closest('.campo').querySelector('.retorno').textContent = it ? `Partido: ${it.texto}.` : ''; } });
  }
  let cidade = inicial.municipio || null, cidadeTocada = false;
  ligarCombo({ input: $(`#${id}-cidade`), buscar: buscarCidade(() => $(`#${id}-uf`).value || null),
    aoEscolher: (it) => { cidade = it?.valor || null; cidadeTocada = true; $('[data-cidade] .retorno').textContent = it ? `Cidade: ${it.texto}.` : ''; } });
  $(`#${id}-cidade`).addEventListener('input', () => { cidade = null; cidadeTocada = true; });
  const abrangencia = () => (CARGOS.find(([k]) => k === $(`#${id}-cargo`).value) || [])[2];
  const mostrarCidade = () => { $('[data-cidade]').hidden = abrangencia() !== 'municipio'; };
  $(`#${id}-cargo`).addEventListener('change', () => { mostrarCidade(); mostrarAno(); });
  // outro estado pede a cidade de novo
  $(`#${id}-uf`).addEventListener('change', () => { if ($(`#${id}-uf`).value !== uf0 || cidadeTocada) { cidade = null; cidadeTocada = true; $(`#${id}-cidade`).value = ''; $('[data-cidade] .retorno').textContent = ''; } });
  const num = $(`#${id}-numero`);
  num?.addEventListener('input', () => { num.value = num.value.replace(/\D/g, '').slice(0, 5); });
  mostrarCidade();
  mostrarAno();

  function ler() {
    const falha = (erro, sel) => ({ erro, focar: () => $(sel).focus() });
    const v = { cargo: $(`#${id}-cargo`).value, uf: $(`#${id}-uf`).value, numero: num ? num.value.trim() : '' };
    if (!v.cargo) return falha('Escolha o cargo.', `#${id}-cargo`);
    const anoVisivel = campoAno && !$('[data-ano]').hidden;
    // em Mudar dados, o ano em branco ou igual ao gravado fica como está, mesmo de eleição passada
    if (anoVisivel && !(parcial && ['', ano0].includes(campoAno.value))) {
      if (campoAno.value.length !== 4) return falha('Digite o ano da eleição com 4 algarismos.', `#${id}-ano`);
      if (faixa && (campoAno.value < faixa.de || campoAno.value > faixa.ate)) return falha(`O ano da eleição vai de ${faixa.de} a ${faixa.ate}.`, `#${id}-ano`);
    }
    if (!v.uf && !parcial) return falha('Escolha o estado.', `#${id}-uf`);
    const municipal = abrangencia() === 'municipio';
    const mudouLugar = v.cargo !== cargo0 || (v.uf && v.uf !== uf0);
    // de um cargo de município para outro, no mesmo estado, a cidade guardada continua
    const eraMunicipal = (CARGOS.find(([k]) => k === cargo0) || [])[2] === 'municipio';
    const precisaCidade = municipal && (!parcial || cidadeTocada || (v.uf && v.uf !== uf0) || !eraMunicipal);
    if (precisaCidade && !cidade) return falha('Escolha a cidade na lista.', `#${id}-cidade`);
    if (v.numero && !/^\d{2,5}$/.test(v.numero)) return falha('Digite o número de urna com 2 a 5 algarismos.', `#${id}-numero`);
    if (partido === 'editar' && $(`#${id}-partido`).value.trim() && !sigla) return falha('Escolha o partido na lista.', `#${id}-partido`);
    if (!parcial) return { valor: { cargo: v.cargo, ufs: [v.uf], municipio: municipal ? cidade : null, ...(v.numero ? { numero: v.numero } : {}), ...(anoVisivel ? { eleicao_ano: Number(campoAno.value) } : {}) } };
    // envio parcial: só o que mudou
    const d = {};
    if (v.cargo !== cargo0) d.cargo = v.cargo;
    if (v.uf && v.uf !== uf0) d.ufs = [v.uf];
    // cargo que não é de município não guarda cidade: o banco não limpa sozinho
    if (precisaCidade) d.municipio = cidade; else if (!municipal && mudouLugar) d.municipio = null;
    if (num && v.numero !== (inicial.numero || '') && (v.numero || inicial.numero)) d.numero = v.numero || null;
    if (anoVisivel && campoAno.value && campoAno.value !== ano0) d.eleicao_ano = Number(campoAno.value);
    if (partido === 'editar' && sigla && sigla !== (inicial.partido_sigla || null)) d.partido_sigla = sigla;
    return { valor: d };
  }
  return { el, ler, focar: () => $(`#${id}-cargo`).focus() };
}
