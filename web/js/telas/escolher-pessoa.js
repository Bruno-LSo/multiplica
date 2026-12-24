/* web/js/telas/escolher-pessoa.js
   Busca de pessoa da rede com a lista embaixo e o botão Escolher (pessoas_listar): dono do convite e quem indicou.
   serve(pessoa): tira da lista quem não pode ser escolhido. Resposta atrasada de uma busca antiga não entra.
   Devolve { buscar, limpar }. */
import dados from '../dados.js';
import { esc, html } from '../util.js';

const ESPERA = 250, LIMITE = 8;

export function escolherPessoa({ ctx, input, ul, serve = () => true, aoEscolher }) {
  let espera, vez = 0;
  const limpar = () => { vez += 1; ul.innerHTML = ''; };
  const buscar = async () => {
    clearTimeout(espera);
    const texto = input.value.trim();
    if (texto.length < 2) { limpar(); return; }
    const minha = ++vez;
    try {
      const linhas = (await dados.pessoas_listar(ctx.acesso, { texto }, 1)).linhas.filter(serve).slice(0, LIMITE);
      if (minha !== vez) return;
      ul.innerHTML = linhas.length ? '' : '<li class="apoio">Nenhuma pessoa com este nome.</li>';
      for (const p of linhas) {
        const li = html(`<li><span>${esc(p.nome)}<span class="t-legenda"> ${esc(p.municipio)}</span></span><button type="button" class="bt sec">Escolher</button></li>`);
        li.querySelector('button').addEventListener('click', () => aoEscolher(p));
        ul.append(li);
      }
    } catch (e) { if (minha === vez) ul.innerHTML = `<li class="retorno erro">${esc(e.message)}</li>`; }
  };
  input.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(buscar, ESPERA); });
  return { buscar, limpar };
}
