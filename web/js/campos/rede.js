/* web/js/campos/rede.js
   CampoRede: a pessoa escolhe a rede numa lista; o campo mostra o prefixo certo (@ ou o endereço da rede).
   Aceita usuário, @ ou link colado e mostra como vai ficar gravado. Recusa link de outra rede.
   1 conta por rede: a rede já usada some das outras linhas. "Incluir outra rede" abre mais uma linha. */
import { normRede } from '../regras.js';
import { esc, html, novoId } from '../util.js';

export function CampoRede({ listas }) {
  const redes = listas.redes; // já vêm na ordem do banco
  const id = novoId('redes');
  const el = html(`<fieldset class="campo redes" aria-describedby="${id}-d"><legend>Redes sociais <span class="opc">(opcional)</span></legend>
    <p class="dica" id="${id}-d">Escolha a rede e digite o usuário. Pode colar o link do perfil.</p><div class="secao linhas"></div>
    <button type="button" class="bt sec">Incluir outra rede</button></fieldset>`);
  const caixa = el.querySelector('.linhas'), incluir = el.querySelector('fieldset > .bt');
  const linhas = [];

  const usadas = (exceto) => new Set(linhas.filter((l) => l !== exceto).map((l) => l.sel.value));
  const atualizarOpcoes = () => {
    for (const l of linhas) {
      const outras = usadas(l);
      l.sel.querySelectorAll('option').forEach((o) => { o.disabled = outras.has(o.value); });
    }
    incluir.hidden = linhas.length >= redes.length;
  };

  function novaLinha() {
    const livre = redes.find((r) => !usadas(null).has(r.chave));
    if (!livre) return;
    const lid = novoId('rede');
    const l = { el: html(`<div class="rede-linha">
        <div class="topo-rede"><label class="so-leitor" for="${lid}-s">Rede</label><select id="${lid}-s">${redes.map((r) => `<option value="${esc(r.chave)}">${esc(r.nome)}</option>`).join('')}</select>
          <button type="button" class="bt fantasma">Tirar</button></div>
        <label class="so-leitor" for="${lid}-i">Usuário</label><div class="com-prefixo"><span class="prefixo" aria-hidden="true"></span><input id="${lid}-i" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="${lid}-r"></div>
        <p class="retorno" id="${lid}-r" aria-live="polite"></p></div>`) };
    l.sel = l.el.querySelector('select');
    l.input = l.el.querySelector('input');
    l.retorno = l.el.querySelector('.retorno');
    l.sel.value = livre.chave;
    const prefixo = () => { const r = redes.find((x) => x.chave === l.sel.value); l.el.querySelector('.prefixo').textContent = r.prefixo; l.input.placeholder = (r.exemplo || '').replace(r.prefixo, ''); l.el.querySelector('label[for$="-i"]').textContent = `Usuário do ${r.nome}`; };
    l.ler = (mostrar = true) => {
      if (!l.input.value.trim()) { if (mostrar) { l.retorno.textContent = ''; l.input.removeAttribute('aria-invalid'); } return { valor: null }; }
      const r = normRede(l.sel.value, l.input.value, listas);
      if (mostrar) {
        l.retorno.className = 'retorno' + (r.erro ? ' erro' : '');
        if (r.erro) { l.retorno.textContent = r.erro; l.input.setAttribute('aria-invalid', 'true'); }
        else { l.retorno.innerHTML = `Fica gravado assim: <b>${esc(r.rotulo)}</b>`; l.input.removeAttribute('aria-invalid'); }
      }
      return { ...r, rede: l.sel.value };
    };
    l.sel.addEventListener('change', () => { prefixo(); atualizarOpcoes(); l.ler(); });
    // o @ já está na frente do campo: o que a pessoa digita ou cola não repete
    l.input.addEventListener('input', () => { if (/^@/.test(l.input.value)) l.input.value = l.input.value.replace(/^@+/, ''); l.ler(); });
    l.el.querySelector('.topo-rede .bt').addEventListener('click', () => {
      linhas.splice(linhas.indexOf(l), 1);
      l.el.remove();
      if (!linhas.length) novaLinha();
      atualizarOpcoes();
      (linhas.at(-1)?.sel || incluir).focus();
    });
    prefixo();
    linhas.push(l);
    caixa.append(l.el);
    atualizarOpcoes();
    return l;
  }
  incluir.addEventListener('click', () => novaLinha()?.sel.focus());
  novaLinha();

  const ler = (mostrar = true) => {
    const saida = [];
    for (const l of linhas) {
      const r = l.ler(mostrar);
      if (r.erro) return { erro: r.erro, focar: () => l.input.focus() };
      if (r.valor) saida.push({ rede: r.rede, conta: r.valor });
    }
    return { valor: saida };
  };
  return { el, ler, focar: () => linhas[0].input.focus() };
}
