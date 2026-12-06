/* web/js/campos/cidade.js
   CampoCidade: CEP primeiro. Consulta o ViaCEP (limite de 4 segundos e 1 nova tentativa) e preenche rua, bairro, cidade e UF.
   Sem CEP, a pessoa escolhe a UF e a cidade numa lista com busca sem acento.
   Se o ViaCEP não responde, a tela diz e segue pela lista. Se o CEP não bate com a cidade escolhida, vale o CEP e a tela avisa.
   comEndereco: devolve também o bloco de rua, número, complemento e bairro, para pôr em outro lugar da tela.
   Rua e bairro só ficam editáveis quando o CEP não traz rua. */
import { montarCampo } from './campo.js';
import { ligarCombo } from './combo.js';
import { CampoNumeroEndereco } from './numero-endereco.js';
import { normCep, mascaraCep, digitos } from '../regras.js';
import { esc, html } from '../util.js';

const VIACEP = 'https://viacep.com.br/ws/';
const LIMITE_MS = 4000;

async function consultarCep(cep) {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const ctl = new AbortController();
    const relogio = setTimeout(() => ctl.abort(), LIMITE_MS);
    try {
      const r = await fetch(`${VIACEP}${cep}/json/`, { signal: ctl.signal });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      return j.erro ? { naoAchou: true } : j;
    } catch { /* tenta de novo uma vez */ } finally { clearTimeout(relogio); }
  }
  return { falhou: true };
}

export function CampoCidade({ listas, dados, comEndereco = false }) {
  const c = montarCampo({ rotulo: 'CEP da sua casa' });
  const cep = html('<input inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000">');
  c.ligar(cep);
  const alternar = html('<button type="button" class="bt link" aria-expanded="false">Não sei o CEP</button>');
  const lista = html(`<div class="linha-campos" hidden>
      <div class="campo estreito"><label for="${c.id}-uf">Estado</label><select id="${c.id}-uf"><option value="">UF</option>${listas.ufs.map((u) => `<option value="${u.sigla}">${esc(u.sigla)} ${esc(u.nome)}</option>`).join('')}</select></div>
      <div class="campo cresce"><label for="${c.id}-cid">Cidade</label><input id="${c.id}-cid" placeholder="Digite o nome"></div></div>`);
  const rotulo = c.el.querySelector('label');
  const linhaRotulo = html('<div class="rotulo-linha"></div>');
  rotulo.replaceWith(linhaRotulo);
  linhaRotulo.append(rotulo, alternar);
  linhaRotulo.after(cep, lista);
  const uf = lista.querySelector('select'), cidInput = lista.querySelector('input');
  cidInput.setAttribute('aria-describedby', `${c.id}-r`);

  const st = { municipio: null, cep: null, logradouro: '', bairro: '', porCep: false };
  const gravado = () => st.municipio && { rotulo: `${st.municipio.nome} - ${st.municipio.uf}` };
  const mostrarLista = (abrir) => { lista.hidden = !abrir; alternar.setAttribute('aria-expanded', String(abrir)); alternar.textContent = abrir ? 'Fechar a lista' : 'Não sei o CEP'; };
  alternar.addEventListener('click', () => { mostrarLista(lista.hidden); if (!lista.hidden) uf.focus(); });

  const combo = ligarCombo({
    input: cidInput,
    buscar: async (q) => (await dados.municipios_buscar(q, uf.value || null)).map((m) => ({ valor: m.cod_ibge, texto: m.nome, extra: m.uf })),
    aoEscolher: (it) => {
      if (!it) { if (!st.porCep) st.municipio = null; return; }
      st.municipio = { cod_ibge: it.valor, nome: it.texto, uf: it.extra };
      if (st.porCep) { st.porCep = false; st.cep = null; cep.value = ''; preencherEndereco(); }
      c.mostrar(gravado(), cep);
    },
  });
  uf.addEventListener('change', () => { cidInput.value = ''; if (!st.porCep) st.municipio = null; c.mostrar(null, cep); });

  // bloco de endereço (opcional)
  let endereco = null, numero = null;
  if (comEndereco) {
    numero = CampoNumeroEndereco();
    endereco = html(`<div class="endereco secao">
      <div class="campo"><label for="${c.id}-rua">Rua</label><input id="${c.id}-rua" autocomplete="address-line1" maxlength="120"></div>
      <div class="campo"><label for="${c.id}-comp">Complemento <span class="opc">(opcional)</span></label><input id="${c.id}-comp" maxlength="40" autocomplete="address-line2"></div>
      <div class="campo"><label for="${c.id}-bairro">Bairro</label><input id="${c.id}-bairro" maxlength="80"></div></div>`);
    endereco.querySelector('.campo').after(numero.el);
  }
  function preencherEndereco() {
    if (!endereco) return;
    const rua = endereco.querySelector(`#${c.id}-rua`), bairro = endereco.querySelector(`#${c.id}-bairro`);
    rua.value = st.logradouro; bairro.value = st.bairro;
    const travar = st.porCep && !!st.logradouro;
    rua.readOnly = travar; bairro.readOnly = travar;
  }

  let ultimo = '';
  cep.addEventListener('input', async () => {
    cep.value = mascaraCep(cep.value);
    const d = digitos(cep.value);
    if (d.length < 8) { if (st.porCep) { st.porCep = false; st.municipio = null; st.cep = null; st.logradouro = st.bairro = ''; preencherEndereco(); } c.mostrar(null, cep); ultimo = ''; return; }
    if (d === ultimo) return;
    ultimo = d;
    c.retorno.className = 'retorno';
    c.retorno.textContent = 'Buscando o endereço do CEP.';
    const antes = st.municipio;
    const r = await consultarCep(d);
    if (digitos(cep.value) !== d) return; // a pessoa mudou o CEP enquanto esperava
    if (r.falhou) {
      mostrarLista(true);
      c.mostrar({ erro: 'O serviço de CEP não respondeu. Escolha o estado e a cidade na lista.' }, cep);
      return;
    }
    if (r.naoAchou) { mostrarLista(true); c.mostrar({ erro: 'CEP não encontrado. Confira os números ou escolha a cidade na lista.' }, cep); return; }
    st.porCep = true;
    st.cep = d;
    st.logradouro = r.logradouro || '';
    st.bairro = r.bairro || '';
    st.municipio = { cod_ibge: String(r.ibge), nome: r.localidade, uf: r.uf };
    uf.value = r.uf; cidInput.value = `${r.localidade} - ${r.uf}`;
    preencherEndereco();
    const trocou = antes && antes.cod_ibge !== st.municipio.cod_ibge;
    c.mostrar({ rotulo: `${r.localidade} - ${r.uf}${st.logradouro ? `, ${st.logradouro}` : ''}` }, cep, trocou ? `O CEP é de outra cidade. Vale a do CEP:` : 'Fica gravado assim:');
  });

  const ler = (mostrar = true) => {
    const d = digitos(cep.value);
    if (d && d.length !== 8) { const r = normCep(cep.value); if (mostrar) c.mostrar(r, cep); return r; }
    if (!st.municipio) {
      const r = { erro: d ? 'Espere o CEP preencher a cidade ou escolha a cidade na lista.' : 'Digite o CEP ou escolha a cidade na lista.' };
      if (mostrar) { c.mostrar(r, cep); }
      return r;
    }
    const valor = { municipio_cod: st.municipio.cod_ibge, uf: st.municipio.uf, cep: st.porCep ? st.cep : null };
    if (endereco) {
      const n = numero.ler(mostrar);
      if (n.erro) return { erro: n.erro, campoEndereco: true };
      Object.assign(valor, {
        logradouro: endereco.querySelector(`#${c.id}-rua`).value.trim().replace(/\s+/g, ' ') || null,
        bairro: endereco.querySelector(`#${c.id}-bairro`).value.trim().replace(/\s+/g, ' ') || null,
        complemento: endereco.querySelector(`#${c.id}-comp`).value.trim() || null,
        numero: n.valor ?? null, sem_numero: !!n.sem_numero,
      });
    }
    if (mostrar) c.mostrar(gravado(), cep);
    return { valor, rotulo: gravado().rotulo };
  };
  return { el: c.el, endereco, input: cep, ler, focar: () => (lista.hidden ? cep : cidInput).focus(), combo };
}
