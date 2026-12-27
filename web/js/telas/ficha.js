/* web/js/telas/ficha.js
   Ficha da pessoa (pessoa_abrir) numa janela no centro: dados, trilha de quem trouxe, redes sociais (nova aba),
   autorizações, contatos feitos, "Abrir no WhatsApp" (só para quem autorizou mensagens), "Registrar contato feito" e "Trocar quem indicou".
   Cada ação só aparece para quem pode (permissoes.js); o banco confere a permissão de novo. */
import dados from '../dados.js';
import { fData, fDataHora, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { Estado } from '../componentes/estado.js';
import { PAPEIS, SITUACOES, TIPOS_CONTATO, RESULTADOS_CONTATO } from './filtros.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { escolherContato } from './lista-pessoas.js';
import { celularVisivel, podeMensagem, quemTrouxe, REDES_DE_CONVERSA } from '../regras.js';
import { linhaNomeCompleto } from '../exibicao.js';
import { abrirListaPessoas } from './abrir-lista.js';
import { escolherPessoa } from './escolher-pessoa.js';

const AUTORIZACAO = { cadastro: 'Guardar o cadastro', mensagens: 'Receber mensagens' };
// nomes das redes sociais e países com o DDI, para o celular de fora do Brasil; carrega 1 vez
let LISTAS = {};
let pedidoListas = null;
function listasDaFicha() {
  pedidoListas ||= dados.listas_cadastro().then((l) => { LISTAS = l; }).catch(() => { pedidoListas = null; });
  return pedidoListas;
}

// linha "rótulo: valor" só quando há valor
const item = (rotulo, valor) => (valor ? `<div><dt>${esc(rotulo)}</dt><dd>${valor}</dd></div>` : '');

// o número abre a lista que soma ele; o que o banco não mandou não vira 0
const numero = (n, qual) => (n == null ? '' : n ? `<button type="button" class="bt link num-bt" data-${qual}>${esc(plural(n, 'pessoa', 'pessoas'))}</button>` : '0 pessoas');

// Aberta de uma lista que já está numa janela, a ficha troca o conteúdo da mesma janela, com "Voltar à lista".
export function abrirFicha({ ctx, id, origem = null, aoMudar = null, voltar = 'Voltar à lista' }) {
  const caixa = html('<div class="ficha"></div>');
  const j = abrirJanela({ titulo: 'Ficha da pessoa', conteudo: caixa, origem, voltar });
  listasDaFicha();
  const carregar = async () => {
    caixa.replaceChildren(Estado.carregando('lista'));
    try { const p = await dados.pessoa_abrir(ctx.acesso, id); await listasDaFicha(); desenhar(p); } catch (e) { caixa.replaceChildren(Estado.falha(e, carregar, 'a ficha')); }
  };

  function desenhar(p) {
    j.titulo(p.nome || 'Ficha da pessoa');
    const celular = p.celular ? p.celular.replace(/\D/g, '') : '';
    const end = p.endereco ? [p.endereco.logradouro, p.endereco.sem_numero ? 'sem número' : p.endereco.numero, p.endereco.complemento, p.endereco.bairro, p.endereco.cep].filter(Boolean).join(', ') : '';
    const topo = html(`<div class="ficha-topo"><span class="situacao ${esc(p.situacao)}">${esc(nomeDe(SITUACOES, p.situacao))}</span><span class="apoio">${esc(nomeDe(PAPEIS, p.papel))}. ${esc(p.municipio)} - ${esc(p.uf)}</span></div>`);
    const acoes = html('<div class="acoes"></div>');
    const conversa = podeMensagem(p) === true;
    if (celular && !conversa) acoes.append(html('<p class="sem-mensagem" data-sem-mensagem>Não autorizou mensagens</p>'));
    if (celular && conversa) acoes.append(html(`<a class="bt" href="https://wa.me/${esc(celular)}" target="_blank" rel="noopener noreferrer">Abrir no WhatsApp</a>`));
    const contato = html('<button type="button" class="bt sec">Registrar contato feito</button>');
    contato.addEventListener('click', async () => {
      const v = await escolherContato([{ ...p, mensagens: conversa }], contato);
      if (!v) return;
      gravarComAviso('Contato registrado.', () => dados.pessoa_acao(ctx.acesso, [p.id], 'registrar_contato', v), { depois: () => { carregar(); aoMudar?.(); } });
    });
    if (ctx.pode.contato) acoes.append(contato);
    if (ctx.pode.tudo && p.papel !== 'candidato' && p.nivel > 0) {
      const trocar = html('<button type="button" class="bt sec">Trocar quem indicou</button>');
      trocar.addEventListener('click', () => trocarIndicador(p, trocar));
      acoes.append(trocar);
    }

    const dl = html(`<dl class="ficha-dados">${[
      linhaNomeCompleto(p), item('Celular', esc(celularVisivel(p.celular, LISTAS.paises || []))), item('E-mail', esc(p.email)), item('Nascimento', p.nascimento ? esc(fData(p.nascimento)) : ''),
      item('Segmento', esc(p.segmento)), item('Endereço', esc(end)),
      item('Título de eleitor', p.titulo ? esc(`${p.titulo.numero}, zona ${p.titulo.zona}, seção ${p.titulo.secao}`) : ''),
      item('Entrada', `${esc(fDataHora(p.entrada_em))}${p.canal ? `, por ${esc(p.canal)}` : ''}`),
      // o endereço costuma sair do nome de quem convidou: sem ver nomes, a ficha não mostra
      item('Entrou pelo link', p.nome && p.entrou_pelo_link ? esc(p.entrou_pelo_link) : ''),
      item('Rede desta pessoa', numero(p.rede, 'rede')),
      item('Convidadas por ela', numero(p.diretas, 'diretas')),
    ].join('')}</dl>`);

    dl.querySelector('[data-rede]')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { sub_rede_de: p.id }, titulo: `Rede de ${p.nome || 'esta pessoa'}`, origem: e.currentTarget }));
    dl.querySelector('[data-diretas]')?.addEventListener('click', (e) => abrirListaPessoas({ ctx, filtro: { indicado_por: p.id }, titulo: `Diretas de ${p.nome || 'esta pessoa'}`, origem: e.currentTarget }));
    const partes = [topo, acoes, dl];
    if (p.trilha?.length) {
      const ol = html('<ol class="trilha" aria-label="Quem trouxe esta pessoa, da fonte inicial até ela"></ol>');
      for (const a of p.trilha) {
        const li = html(`<li><button type="button" class="bt link">${esc(a.nome || `Nível ${a.nivel}`)}</button></li>`);
        // a trilha troca a ficha na mesma janela
        li.querySelector('button').addEventListener('click', () => { id = a.id; carregar(); });
        ol.append(li);
      }
      ol.append(html(`<li aria-current="true"><b>${esc(p.nome || 'Esta pessoa')}</b></li>`));
      partes.push(bloco('Quem trouxe', ol));
    } else if (quemTrouxe(p)) partes.push(bloco('Quem trouxe', html(`<p>${esc(quemTrouxe(p))}</p>`)));
    // rede sem conta para mostrar não sai: o rótulo sozinho não diz nada
    const redes = (p.redes || []).filter((r) => String(r.exibir ?? '').trim());
    if (redes.length) {
      partes.push(bloco('Redes sociais', html(`<ul class="linhas-simples">${redes.map((r) => `<li><span>${esc(LISTAS.redes?.find((x) => x.chave === r.rede)?.nome || r.rede)}</span>${/^https:\/\//.test(r.link) && (conversa || !REDES_DE_CONVERSA.includes(r.rede)) ? `<a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(r.exibir)}</a>` : `<span>${esc(r.exibir)}</span>`}</li>`).join('')}</ul>`)));
    }
    if (p.consentimentos?.length) {
      partes.push(bloco('Autorizações', html(`<ul class="linhas-simples">${p.consentimentos.map((k) => `<li><span>${esc(AUTORIZACAO[k.tipo] || k.tipo)}</span><span class="t-legenda">${k.revogado_em ? `Retirada em ${esc(fDataHora(k.revogado_em))}` : `Dada em ${esc(fDataHora(k.aceito_em))}`}</span></li>`).join('')}</ul>`)));
    }
    partes.push(bloco('Contatos feitos', p.contatos?.length
      ? html(`<ul class="linhas-simples">${p.contatos.map((k) => `<li><span>${esc(nomeDe(TIPOS_CONTATO, k.tipo))}: ${esc(nomeDe(RESULTADOS_CONTATO, k.resultado))}</span><span class="t-legenda">${esc(fDataHora(k.quando))}</span></li>`).join('')}</ul>`)
      : html('<p class="apoio">Nenhum contato registrado.</p>')));
    caixa.replaceChildren(...partes);
  }

  // escolhe a pessoa nova pela busca, entre as pessoas da rede
  function trocarIndicador(p, origem) {
    const form = html(`<form class="secao" novalidate role="search"><p class="apoio">Hoje quem indicou foi ${esc(p.indicado_por_nome || 'outra pessoa')}. Busque a pessoa nova pelo nome.</p>
      <div class="campo"><label for="ti-busca">Nome ou celular</label><input id="ti-busca" type="search" autocomplete="off"></div><ul class="linhas-simples escolha-pessoa" aria-live="polite"></ul></form>`);
    const jt = abrirJanela({ titulo: 'Trocar quem indicou', estreita: true, conteudo: form, origem });
    const { buscar } = escolherPessoa({ ctx, input: form.querySelector('input'), ul: form.querySelector('ul'), serve: (x) => x.id !== p.id && x.id !== p.indicado_por,
      aoEscolher: (x) => {
        jt.fechar();
        gravarComAviso(`${x.nome} passa a ser quem indicou ${p.nome}.`, () => dados.pessoa_trocar_indicador(ctx.acesso, p.id, x.id), { depois: () => { carregar(); aoMudar?.(); } });
      } });
    form.addEventListener('submit', (e) => { e.preventDefault(); buscar(); });
    form.querySelector('input').focus();
  }

  carregar();
  return j;
}

function bloco(titulo, conteudo) {
  const s = html(`<section class="ficha-bloco"><h3>${esc(titulo)}</h3></section>`);
  s.append(conteudo);
  return s;
}
