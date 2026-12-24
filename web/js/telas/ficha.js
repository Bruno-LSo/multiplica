/* web/js/telas/ficha.js
   Ficha da pessoa (pessoa_abrir) numa janela no centro: dados, trilha de quem trouxe, redes sociais (nova aba),
   autorizações, contatos feitos, "Abrir no WhatsApp", "Registrar contato feito" e "Trocar quem indicou".
   Trocar quem indicou só aparece para o Acesso total; o banco confere a permissão de novo. */
import dados from '../dados.js';
import { fData, fDataHora, plural } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { Estado } from '../componentes/estado.js';
import { PAPEIS, SITUACOES, TIPOS_CONTATO, RESULTADOS_CONTATO } from './filtros.js';
import { gravarComAviso } from '../componentes/gravar.js';
import { escolher, CAMPOS_CONTATO } from './lista-pessoas.js';
import { celularVisivel } from '../regras.js';
import { linhaNomeCompleto } from '../exibicao.js';
import { abrirListaPessoas } from './abrir-lista.js';

const NOME_REDE = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X', youtube: 'YouTube', kwai: 'Kwai', linkedin: 'LinkedIn', threads: 'Threads' };
const AUTORIZACAO = { cadastro: 'Guardar o cadastro', mensagens: 'Receber mensagens' };
// países com o DDI, para o celular de fora do Brasil; carrega 1 vez
let PAISES = [];
let pedidoPaises = null;
function paisesDaFicha() {
  pedidoPaises ||= dados.listas_cadastro().then((l) => { PAISES = l.paises || []; }).catch(() => { pedidoPaises = null; });
  return pedidoPaises;
}

// linha "rótulo: valor" só quando há valor
const item = (rotulo, valor) => (valor ? `<div><dt>${esc(rotulo)}</dt><dd>${valor}</dd></div>` : '');

// o número abre a lista que soma ele; o que o banco não mandou não vira 0
const numero = (n, qual) => (n == null ? '' : n ? `<button type="button" class="bt link num-bt" data-${qual}>${esc(plural(n, 'pessoa', 'pessoas'))}</button>` : '0 pessoas');

// Aberta de uma lista que já está numa janela, a ficha troca o conteúdo da mesma janela, com "Voltar à lista".
export function abrirFicha({ ctx, id, origem = null, aoMudar = null, voltar = 'Voltar à lista' }) {
  const caixa = html('<div class="ficha"></div>');
  const j = abrirJanela({ titulo: 'Ficha da pessoa', conteudo: caixa, origem, voltar });
  paisesDaFicha();
  const carregar = async () => {
    caixa.replaceChildren(Estado.carregando('lista'));
    try { const p = await dados.pessoa_abrir(ctx.acesso, id); await paisesDaFicha(); desenhar(p); } catch (e) { caixa.replaceChildren(Estado.erro({ texto: e.message, tentar: carregar })); }
  };

  function desenhar(p) {
    j.titulo(p.nome || 'Ficha da pessoa');
    const celular = p.celular ? p.celular.replace(/\D/g, '') : '';
    const end = p.endereco ? [p.endereco.logradouro, p.endereco.sem_numero ? 'sem número' : p.endereco.numero, p.endereco.complemento, p.endereco.bairro, p.endereco.cep].filter(Boolean).join(', ') : '';
    const topo = html(`<div class="ficha-topo"><span class="situacao ${esc(p.situacao)}">${esc(nomeDe(SITUACOES, p.situacao))}</span><span class="apoio">${esc(nomeDe(PAPEIS, p.papel))}. ${esc(p.municipio)} - ${esc(p.uf)}</span></div>`);
    const acoes = html('<div class="acoes"></div>');
    if (celular) acoes.append(html(`<a class="bt" href="https://wa.me/${esc(celular)}" target="_blank" rel="noopener noreferrer">Abrir no WhatsApp</a>`));
    const contato = html('<button type="button" class="bt sec">Registrar contato feito</button>');
    contato.addEventListener('click', async () => {
      const v = await escolher({ titulo: 'Registrar contato feito', campos: CAMPOS_CONTATO, rotulo: 'Registrar contato', origem: contato });
      if (!v) return;
      gravarComAviso('Contato registrado.', () => dados.pessoa_acao(ctx.acesso, [p.id], 'registrar_contato', v), { depois: () => { carregar(); aoMudar?.(); } });
    });
    acoes.append(contato);
    if (ctx.tipo === 'total' && p.papel !== 'candidato' && p.nivel > 0) {
      const trocar = html('<button type="button" class="bt sec">Trocar quem indicou</button>');
      trocar.addEventListener('click', () => trocarIndicador(p, trocar));
      acoes.append(trocar);
    }

    const dl = html(`<dl class="ficha-dados">${[
      linhaNomeCompleto(p), item('Celular', esc(celularVisivel(p.celular, PAISES))), item('E-mail', esc(p.email)), item('Nascimento', p.nascimento ? esc(fData(p.nascimento)) : ''),
      item('Segmento', esc(p.segmento)), item('Endereço', esc(end)),
      item('Título de eleitor', p.titulo ? esc(`${p.titulo.numero}, zona ${p.titulo.zona}, seção ${p.titulo.secao}`) : ''),
      item('Entrada', `${esc(fDataHora(p.entrada_em))}${p.canal ? `, por ${esc(p.canal)}` : ''}`),
      item('Entrou pelo link', p.entrou_pelo_link ? esc(p.entrou_pelo_link) : ''),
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
    }
    if (p.redes?.length) {
      partes.push(bloco('Redes sociais', html(`<ul class="linhas-simples">${p.redes.map((r) => `<li><span>${esc(NOME_REDE[r.rede] || r.rede)}</span><a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(r.exibir)}</a></li>`).join('')}</ul>`)));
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
    const ul = form.querySelector('ul');
    const jt = abrirJanela({ titulo: 'Trocar quem indicou', estreita: true, conteudo: form, origem });
    let espera;
    const buscar = async () => {
      const texto = form.querySelector('input').value.trim();
      if (texto.length < 2) { ul.innerHTML = ''; return; }
      try {
        const r = await dados.pessoas_listar(ctx.acesso, { texto }, 1);
        const opcoes = r.linhas.filter((x) => x.id !== p.id && x.id !== p.indicado_por).slice(0, 8);
        ul.innerHTML = opcoes.length ? '' : '<li class="apoio">Nenhuma pessoa com este nome.</li>';
        for (const x of opcoes) {
          const li = html(`<li><span>${esc(x.nome)}<span class="t-legenda"> ${esc(x.municipio)}</span></span><button type="button" class="bt sec">Escolher</button></li>`);
          li.querySelector('button').addEventListener('click', () => {
            jt.fechar();
            gravarComAviso(`${x.nome} passa a ser quem indicou ${p.nome}.`, () => dados.pessoa_trocar_indicador(ctx.acesso, p.id, x.id), { depois: () => { carregar(); aoMudar?.(); } });
          });
          ul.append(li);
        }
      } catch (e) { ul.innerHTML = `<li class="retorno erro">${esc(e.message)}</li>`; }
    };
    form.querySelector('input').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(buscar, 250); });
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
