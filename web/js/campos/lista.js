/* web/js/campos/lista.js
   CampoLista: escolha numa lista fechada com busca sem acento (segmento e outras listas do banco).
   opcoes: [{ chave, nome }]. Grava a chave. */
import { montarCampo } from './campo.js';
import { ligarCombo } from './combo.js';
import { semAcento } from '../regras.js';

export function CampoLista({ rotulo, opcoes, opcional = true }) {
  const c = montarCampo({ rotulo, opcional, dica: 'Digite para buscar e toque na opção.' });
  const input = document.createElement('input');
  c.ligar(input);
  c.el.querySelector('label').after(input);
  let escolhida = null;
  const norm = (s) => semAcento(s).toLowerCase();
  ligarCombo({
    input, minimo: 1,
    buscar: async (q) => opcoes.filter((o) => norm(o.nome).includes(norm(q))).map((o) => ({ valor: o.chave, texto: o.nome })),
    aoEscolher: (it) => { escolhida = it; c.mostrar(it ? { rotulo: it.texto } : null, input); },
  });
  const ler = (mostrar = true) => {
    if (!input.value.trim() && opcional) { if (mostrar) c.mostrar(null, input); return { valor: null }; }
    const r = escolhida ? { valor: escolhida.valor, rotulo: escolhida.texto } : { erro: 'Escolha uma opção da lista.' };
    if (mostrar) c.mostrar(r, input);
    return r;
  };
  return { el: c.el, input, ler, focar: () => input.focus() };
}
