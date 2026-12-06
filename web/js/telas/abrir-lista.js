/* web/js/telas/abrir-lista.js
   Abre a lista que soma um número, numa janela no centro. A lista nasce do cartão clicado.
   Pessoas: dados.pessoas_listar. Cidades: dados.mapa_dados (número de organização abre números, nunca nomes). */
import dados from '../dados.js';
import { esc, fDataHora, plural } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { Lista, fonteLocal } from '../componentes/lista.js';
import { avisar } from '../componentes/aviso.js';
import { Estado } from '../componentes/estado.js';

const SITUACAO = { confirmado: 'Confirmado', pendente: 'A confirmar' };
const PAPEL = { lideranca: 'Liderança', apoiador: 'Apoiador', coordenacao: 'Coordenação', candidato: 'Candidatura' };
const MEDIDA_SOMA = { pessoas: ['pessoa', 'pessoas'], confirmados: ['pessoa com celular confirmado', 'pessoas com celular confirmado'], liderancas: ['liderança', 'lideranças'] };

function baixarCsv(linhas, nome) {
  const cab = ['Nome', 'Cidade', 'UF', 'Situação', 'Entrada', 'Indicada por'];
  const campo = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cab, ...linhas.map((l) => [l.nome, l.municipio, l.uf, SITUACAO[l.situacao], fDataHora.format(new Date(l.entrada_em)), l.indicado_por])]
    .map((r) => r.map(campo).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nome}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ações em volume por perfil; a gravação espera o aviso sumir ("Desfazer")
function acoesDo(perfil) {
  const emVolume = (rotulo, acao, feito) => ({ rotulo, executar: (linhas, limpar) => {
    const ids = linhas.map((l) => l.id);
    limpar();
    avisar(`${feito} ${plural(ids.length, 'pessoa', 'pessoas')}.`, { aoConfirmar: () => dados.pessoa_acao(ids, acao).catch((e) => avisar(`Não foi possível gravar. ${e.message}`)) });
  } });
  const planilha = { rotulo: 'Baixar planilha', executar: (linhas, limpar) => { baixarCsv(linhas, 'pessoas'); limpar(); avisar(`Planilha com ${plural(linhas.length, 'pessoa', 'pessoas')} baixada.`); } };
  if (perfil === 'total') return [emVolume('Registrar contato', 'registrar_contato', 'Contato registrado para'), emVolume('Marcar confirmado', 'marcar_confirmado', 'Celular confirmado para'), planilha];
  if (perfil === 'lideranca') return [emVolume('Registrar contato', 'registrar_contato', 'Contato registrado para'), planilha];
  return [];
}

export function abrirListaPessoas({ ctx, perfil, chave, titulo, origem }) {
  const lista = Lista({
    fonte: (extra, pagina) => dados.pessoas_listar(ctx, { chave, ...extra }, pagina),
    colunas: [
      { campo: 'nome', nome: 'Nome', principal: true },
      { campo: 'municipio', nome: 'Cidade', formato: (l) => `${esc(l.municipio)} - ${esc(l.uf)}` },
      { campo: 'situacao', nome: 'Celular', formato: (l) => `<span class="situacao ${esc(l.situacao)}">${esc(SITUACAO[l.situacao] || l.situacao)}</span>` },
      { campo: 'papel', nome: 'Papel', formato: (l) => esc(PAPEL[l.papel] || l.papel) },
      { campo: 'entrada_em', nome: 'Entrada', formato: (l) => esc(fDataHora.format(new Date(l.entrada_em))) },
      { campo: 'indicado_por', nome: 'Indicada por' },
    ],
    filtros: [
      { campo: 'situacao', nome: 'Celular', todos: 'Todos', opcoes: [['confirmado', 'Confirmado'], ['pendente', 'A confirmar']] },
      { campo: 'papel', nome: 'Papel', todos: 'Todos', opcoes: [['lideranca', 'Liderança'], ['apoiador', 'Apoiador']] },
    ],
    acoes: acoesDo(perfil),
  });
  return abrirJanela({ titulo, conteudo: lista, origem });
}

export function abrirListaCidades({ ctx, indicador, conta, titulo, origem }) {
  const caixa = document.createElement('div');
  caixa.append(Estado.carregando('lista'));
  const j = abrirJanela({ titulo, conteudo: caixa, origem });
  const carregar = () => dados.mapa_dados(ctx, indicador).then((m) => {
    caixa.replaceChildren(Lista({
      fonte: fonteLocal(m.linhas),
      colunas: [{ campo: 'nome', nome: 'Cidade', principal: true }, { campo: 'uf', nome: 'UF' }, { campo: 'valor', nome: MEDIDA_SOMA[indicador][1].replace(/^./, (c) => c.toUpperCase()), num: true }],
      medida: ['cidade', 'cidades'], medidaSoma: conta === 'soma' || conta === 'linhas' ? MEDIDA_SOMA[indicador] : null, chaveLinha: 'municipio_cod',
    }));
  }).catch((e) => caixa.replaceChildren(Estado.erro({ texto: e.message, tentar: carregar })));
  carregar();
  return j;
}
