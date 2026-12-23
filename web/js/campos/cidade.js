/* web/js/campos/cidade.js
   CampoCidade: a cidade numa lista com busca sem acento, à vista; o CEP em outro campo (elCep), opcional.
   O CEP consulta o ViaCEP (limite de 4 segundos e 1 nova tentativa) e preenche rua, bairro e cidade.
   Se o ViaCEP não responde, a tela diz e a cidade vem da lista. Se o CEP não bate com a cidade escolhida, vale o CEP
   e a tela avisa. Cidade com nome repetido: "Bom Jesus, PI" busca só no estado.
   comEndereco: devolve também o bloco de rua, número, complemento e bairro.
   Rua e bairro só ficam editáveis quando o CEP não traz rua. */
import { montarCampo } from './campo.js';
import { ligarCombo } from './combo.js';
import { CampoNumeroEndereco } from './numero-endereco.js';
import { normCep, mascaraCep, digitos } from '../regras.js';
import { html } from '../util.js';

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
  const c = montarCampo({ rotulo: 'Cidade' });
  const cidInput = html('<input placeholder="Digite e escolha na lista">');
  c.ligar(cidInput);
  c.el.querySelector('label').after(cidInput);
  const cc = montarCampo({ rotulo: 'CEP da sua casa', opcional: true });
  const cep = html('<input inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000">');
  cc.ligar(cep);
  cc.el.querySelector('label').after(cep);

  const st = { municipio: null, cep: null, logradouro: '', bairro: '', porCep: false, buscando: false };
  const largarCep = () => { st.porCep = false; st.cep = null; st.logradouro = st.bairro = ''; preencherEndereco(); };

  ligarCombo({
    input: cidInput,
    buscar: async (q) => {
      // "Bom Jesus, PI" ou "Campinas - SP": o que vem depois do sinal é o estado
      const m = q.match(/^(.+?)\s*[,/-]\s*([a-z]{2})$/i);
      const uf = m && listas.ufs.find((u) => u.sigla === m[2].toUpperCase())?.sigla;
      const achados = (await dados.municipios_buscar(uf ? m[1] : q, uf || null)).municipios || [];
      if (achados.length >= 20) c.retorno.textContent = 'Muitas cidades com este nome. Escreva também o estado, como em "Bom Jesus, PI".';
      return achados.map((x) => ({ valor: x.cod, texto: x.nome, extra: x.uf }));
    },
    aoEscolher: (it) => {
      c.mostrar(null, cidInput);
      st.municipio = it && { cod_ibge: it.valor, nome: it.texto, uf: it.extra };
      if (st.porCep) { cep.value = ''; ultimo = ''; cc.mostrar(null, cep); largarCep(); }
    },
  });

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
    if (d.length < 8) { if (st.porCep) largarCep(); cc.mostrar(null, cep); ultimo = ''; st.buscando = false; return; }
    if (d === ultimo) return;
    ultimo = d;
    cc.retorno.className = 'retorno';
    cc.retorno.textContent = 'Buscando o endereço do CEP.';
    const antes = st.municipio;
    st.buscando = true;
    const r = await consultarCep(d);
    if (digitos(cep.value) !== d) return; // a pessoa mudou o CEP enquanto esperava
    st.buscando = false;
    if (r.falhou) {
      cc.mostrar({ erro: 'O serviço de CEP não respondeu. Escolha a cidade na lista. O cadastro segue sem o CEP.' }, cep);
      return;
    }
    if (r.naoAchou) { cc.mostrar({ erro: 'CEP não encontrado. Confira os números ou deixe o CEP em branco.' }, cep); return; }
    st.porCep = true;
    st.cep = d;
    st.logradouro = r.logradouro || '';
    st.bairro = r.bairro || '';
    st.municipio = { cod_ibge: String(r.ibge), nome: r.localidade, uf: r.uf };
    cidInput.value = `${r.localidade} - ${r.uf}`;
    preencherEndereco();
    const trocou = antes && antes.cod_ibge !== st.municipio.cod_ibge;
    c.mostrar(null, cidInput);
    cc.mostrar({ rotulo: `${r.localidade} - ${r.uf}${st.logradouro ? `, ${st.logradouro}` : ''}` }, cep, trocou ? `O CEP é de outra cidade. Vale a do CEP:` : 'Fica gravado assim:');
  });

  // focar leva ao campo que barrou o envio
  let comErro = cidInput;
  const ler = (mostrar = true) => {
    comErro = cidInput;
    if (!st.municipio) {
      const r = { erro: cidInput.value.trim() ? 'Toque na sua cidade na lista.' : 'Digite a sua cidade e escolha na lista.' };
      if (mostrar) c.mostrar(r, cidInput);
      return r;
    }
    const d = digitos(cep.value);
    if (d && d.length !== 8) { comErro = cep; const r = normCep(cep.value); if (mostrar) cc.mostrar(r, cep); return { ...r, recolhido: 'Confira o CEP.' }; }
    if (st.buscando) { comErro = cep; return { erro: 'O CEP ainda está em busca.', recolhido: 'Espere a busca do CEP terminar.' }; }
    const valor = { municipio_cod: st.municipio.cod_ibge, uf: st.municipio.uf, cep: st.porCep ? st.cep : null };
    if (endereco) {
      const n = numero.ler(mostrar);
      if (n.erro) { comErro = numero.input; return { erro: n.erro, recolhido: 'Confira o número do endereço.' }; }
      Object.assign(valor, {
        logradouro: endereco.querySelector(`#${c.id}-rua`).value.trim().replace(/\s+/g, ' ') || null,
        bairro: endereco.querySelector(`#${c.id}-bairro`).value.trim().replace(/\s+/g, ' ') || null,
        complemento: endereco.querySelector(`#${c.id}-comp`).value.trim() || null,
        numero: n.valor ?? null, sem_numero: !!n.sem_numero,
      });
    }
    return { valor };
  };
  return { el: c.el, elCep: cc.el, endereco, input: cidInput, ler, focar: () => comErro.focus() };
}
