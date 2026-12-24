/* web/js/convite.js
   Página do link de convite: endereco/<slug>. Em teste local, convite.html?c=<slug>.
   1 tela só: quem chamou e a candidatura (o banco decide o que aparece de Partido ou Frente), nome, celular e cidade,
   as autorizações, quem vê o cadastro e 1 botão. Os opcionais que a campanha ligou e o CEP ficam em "Mais sobre você".
   Depois do envio: o link próprio, com WhatsApp, "Copiar link" e QR.
   Meus dados: no link pessoal, a pessoa confirma o celular e pede para parar as mensagens ou apagar o cadastro. */
import dados from './dados.js';
import { ENDERECO_PUBLICO } from './config.js';
import { $, esc, html, linkHtml, anunciar, semMovimento } from './util.js';
import { marcaHtml } from './componentes/tema.js';
import { Estado } from './componentes/estado.js';
import { abrirJanela } from './componentes/janela.js';
import { fundoVivo } from './efeitos.js';
import { qrSvg } from './componentes/qr.js';
import { CampoNome } from './campos/nome.js';
import { CampoNomeExibicao } from './campos/nome-exibicao.js';
import { CampoCelular } from './campos/celular.js';
import { CampoCidade } from './campos/cidade.js';
import { CampoEmail } from './campos/email.js';
import { CampoCpf } from './campos/cpf.js';
import { CampoData } from './campos/data.js';
import { CampoLista } from './campos/lista.js';
import { CampoRede } from './campos/rede.js';
import { linhaCandidatura, textoQuemVe, textoOrganizacao } from './apresentacao.js';

const raiz = $('#convite');
const busca = new URLSearchParams(location.search);

function lerSlug() {
  const c = busca.get('c');
  if (c) return c.trim().toLowerCase();
  const ultimo = location.pathname.split('/').filter(Boolean).at(-1) || '';
  return ultimo.endsWith('.html') ? '' : decodeURIComponent(ultimo).toLowerCase();
}
const enderecoDe = (slug) => `${(ENDERECO_PUBLICO || location.origin).replace(/\/$/, '')}/${slug}`;
const semProtocolo = (url) => url.replace(/^https?:\/\//, '');
const nomeCandidatura = (conv) => conv.apresentacao?.candidatura?.nome_urna || conv.apresentacao?.candidatura?.nome || 'a candidatura';
// texto do WhatsApp: a tela monta com a candidatura, porque convite_abrir não manda um texto pronto
const textoConvite = (conv) => `Entre comigo na rede de apoio de ${nomeCandidatura(conv)}. Leva 1 minuto:`;

// troca de tela com View Transitions; o foco vai para o título novo
function trocar(montar) {
  const fazer = () => { raiz.replaceChildren(...montar()); window.scrollTo(0, 0); raiz.querySelector('h1, h2')?.setAttribute('tabindex', '-1'); raiz.querySelector('h1, h2')?.focus(); };
  if (document.startViewTransition && !semMovimento()) document.startViewTransition(fazer); else fazer();
}
const topo = (voltar = null) => {
  const t = html(`<header class="convite-topo">${marcaHtml()}</header>`);
  if (voltar) {
    const b = html('<button type="button" class="bt link voltar">Voltar</button>');
    b.addEventListener('click', voltar);
    t.append(b);
  }
  return t;
};

// rodapé com o texto de exclusão; no link pessoal, o botão Meus dados
function rodape(conv, listas) {
  const r = html(`<div class="rodape-convite"><p>A campanha usa o seu cadastro para organizar a rede de apoio. ${esc(conv.exclusao)}</p></div>`);
  if (conv.tipo === 'pessoal') {
    const b = html('<button type="button" class="bt link">Meus dados</button>');
    b.addEventListener('click', () => trocar(() => meusDados(conv, listas)));
    r.append(b);
  }
  return r;
}

/* ---------- o convite: quem chamou e o cadastro ---------- */
function quemChamou(conv) {
  const c = conv.apresentacao?.candidatura || {};
  const titulo = conv.quem_chamou ? `${conv.quem_chamou} te chamou` : `Entre na rede de ${nomeCandidatura(conv)}`;
  const org = textoOrganizacao(conv.apresentacao);
  return html(`<section class="quem cartao">
      <h1 class="chamou">${esc(titulo)}</h1>
      <div class="candidatura"><span class="nome-c">${esc(c.nome_urna || c.nome || '')}</span><span class="cargo">${esc(linhaCandidatura(c))}</span></div>
      ${org ? `<p class="organizacao">${esc(org)}</p>` : ''}
      ${conv.texto ? `<p class="apoio texto-convite">${esc(conv.texto)}</p>` : ''}
      ${conv.rotulo ? `<p class="apoio">${esc(conv.rotulo)}</p>` : ''}
    </section>`);
}

function convite(conv, listas) {
  const form = html('<form class="form-convite cartao" novalidate><h2>Entre na rede em 1 minuto</h2></form>');
  const nome = CampoNome();
  const celular = CampoCelular({ listas });
  const opc = new Set(conv.campos || []);
  const cidade = CampoCidade({ listas, dados, comEndereco: opc.has('endereco') });
  form.append(nome.el, celular.el, cidade.el);

  // recolhidos: o nome que aparece e o CEP, sempre, e os opcionais que a campanha ligou
  const opcionais = [];
  const completar = html('<details class="completar"><summary><span>Mais sobre você <span class="opc">(opcional)</span></span></summary><div class="dentro"></div></details>');
  const dentro = completar.querySelector('.dentro');
  const juntar = (chave, campo) => { opcionais.push([chave, campo]); dentro.append(campo.el); };
  juntar('nome_exibicao', CampoNomeExibicao());
  dentro.append(cidade.elCep);
  if (opc.has('email')) juntar('email', CampoEmail());
  if (opc.has('cpf')) juntar('cpf', CampoCpf());
  if (opc.has('nascimento')) juntar('nascimento', CampoData());
  if (opc.has('segmento')) juntar('segmento', CampoLista({ rotulo: 'Área de atuação', opcoes: listas.segmentos }));
  if (opc.has('endereco')) dentro.append(cidade.endereco);
  if (opc.has('redes')) juntar('redes', CampoRede({ listas }));
  form.append(completar);

  // uma caixa por finalidade, nunca já marcada; a do cadastro é obrigatória.
  // A autorização para a organização saiu: quem vê o cadastro fica escrito antes do botão.
  const termos = (conv.termos || []).filter((t) => t.tipo !== 'organizacao');
  const cons = html('<fieldset class="consentimentos"><legend class="so-leitor">Autorizações</legend></fieldset>');
  // "Ler o texto" fica na mesma linha da autorização, logo depois dela
  for (const t of termos) {
    const id = `cons-${esc(t.tipo)}`;
    // o botão fica dentro do rótulo, mas o nome da caixa é só o texto da autorização
    const linha = html(`<label class="caixa autorizacao"><input type="checkbox" name="${id}" aria-labelledby="${id}-t"><span><span id="${id}-t">${esc(t.tipo === 'cadastro' ? 'Autorizo guardar o meu cadastro para a rede de apoio.' : 'Autorizo receber mensagens da campanha no meu celular.')}${t.obrigatorio ? ' <span class="opc">(obrigatório)</span>' : ''}</span> <button type="button" class="bt link ler">Ler o texto</button></span></label>`);
    const ler = linha.querySelector('.ler');
    ler.addEventListener('click', (e) => {
      e.preventDefault(); // não marca a caixa
      abrirJanela({ titulo: t.tipo === 'cadastro' ? 'Texto da autorização do cadastro' : 'Texto da autorização de mensagens', estreita: true,
        conteudo: `<div class="texto"><p>${esc(t.texto)}</p><p class="t-legenda">Versão ${esc(t.versao)}.</p></div>`, origem: ler });
    });
    cons.append(linha);
  }
  const quemVe = html(`<p class="quem-ve">${esc(textoQuemVe(conv))}</p>`);
  const erro = html('<p class="erro-form" role="alert"></p>');
  const enviar = html('<button type="submit" class="bt cheio">Entrar na rede</button>');
  form.append(cons, quemVe, erro, enviar);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const falha = (msg, focar) => { erro.textContent = msg; focar?.(); };
    const n = nome.ler(); if (n.erro) return falha('Confira o nome.', nome.focar);
    const cel = celular.ler(); if (cel.erro) return falha('Confira o celular.', celular.focar);
    const cid = cidade.ler();
    if (cid.erro) {
      if (cid.recolhido) completar.open = true;
      return falha(cid.recolhido || 'Confira a cidade.', cidade.focar);
    }
    const extra = {};
    for (const [chave, campo] of opcionais) {
      const r = campo.ler();
      if (r.erro) { completar.open = true; return falha('Confira os dados de "Mais sobre você".', r.focar || campo.focar); }
      if (r.valor != null && !(Array.isArray(r.valor) && !r.valor.length)) extra[chave] = r.valor;
    }
    const marcado = (tipo) => !!form.querySelector(`[name="cons-${tipo}"]`)?.checked;
    if (!marcado('cadastro')) return falha('Para entrar na rede, marque a autorização do cadastro.', () => form.querySelector('[name="cons-cadastro"]').focus());

    const { municipio_cod: municipio, uf, ...endereco } = cid.valor;
    enviar.disabled = true;
    enviar.innerHTML = '<span class="carrega" aria-hidden="true"></span>Enviando';
    try {
      const r = await dados.convite_cadastrar(conv.slug, {
        nome: n.valor, pais: cel.pais, celular: cel.valor, municipio, ...endereco, ...extra,
        canal: busca.get('canal') === 'qr' ? 'qr' : 'link',
        consentimentos: Object.fromEntries(termos.map((t) => [t.tipo, marcado(t.tipo)])),
      });
      // o banco devolve o nome que aparece: com apelido, ele inteiro; sem apelido, o primeiro nome
      const mostrado = r.nome || extra.nome_exibicao || n.valor;
      trocar(() => pronto(conv, r, extra.nome_exibicao ? mostrado : mostrado.split(' ')[0]));
    } catch (ex) {
      enviar.disabled = false;
      enviar.textContent = 'Entrar na rede';
      // celular repetido: o link só aparece quando o banco manda (mesmo primeiro nome)
      if (ex.codigo === 'celular_ja_na_rede' && ex.link) return trocar(() => pronto(conv, { slug: ex.link, repetido: true }, n.valor.split(' ')[0]));
      falha(ex.codigo === 'celular_ja_na_rede' ? ex.message : `Não foi possível enviar. ${ex.message}`);
    }
  });

  const grade = html('<div class="convite-grade"></div>');
  grade.append(quemChamou(conv), form, rodape(conv, listas));
  return [topo(), grade];
}

/* ---------- depois do envio ---------- */
function pronto(conv, r, primeiro) {
  const url = enderecoDe(r.slug);
  const titulo = r.repetido ? `Você já está na rede, ${primeiro}` : `Agora é a sua vez, ${primeiro}`;
  const texto = r.repetido ? 'Este celular já está na rede. O seu link continua o mesmo.' : 'Mande o seu link para quem você conhece. Quem entrar por ele fica na sua rede.';
  const bloco = html(`<section class="link-proprio">
      <p class="link-caixa" id="meu-link">${linkHtml(url)}</p>
      <div class="acoes"><a class="bt" href="https://wa.me/?text=${encodeURIComponent(`${textoConvite(conv)} ${url}`)}" target="_blank" rel="noopener noreferrer">Mandar no WhatsApp</a><button type="button" class="bt sec" data-copiar>Copiar link</button></div>
      <div class="qr" aria-busy="true"></div></section>`);
  bloco.querySelector('[data-copiar]').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = 'Link copiado'; anunciar('Link copiado.'); } catch { b.textContent = 'Copie o link acima'; }
  });
  qrSvg(url, `QR do link ${semProtocolo(url)}`).then((svg) => {
    const q = bloco.querySelector('.qr');
    q.innerHTML = `${svg}<p class="t-legenda">Mostre o QR para quem está perto.</p>`;
    q.removeAttribute('aria-busy');
  }).catch(() => bloco.querySelector('.qr').remove());
  return [topo(), html(`<h1>${esc(titulo)}</h1>`), html(`<p class="t-abertura">${esc(texto)}</p>`), bloco];
}

/* ---------- Meus dados ---------- */
function meusDados(conv, listas) {
  const form = html(`<form class="form-convite" novalidate><p class="t-abertura">Confirme o celular do seu cadastro e escolha o pedido. O pedido vale só se o celular for o deste link.</p></form>`);
  const celular = CampoCelular({ listas, rotulo: 'Celular do seu cadastro' });
  const pedido = html(`<fieldset class="campo pedidos"><legend>O que você quer fazer</legend>
      <label class="caixa"><input type="radio" name="pedido" value="parar_mensagens"><span><b>Parar de receber mensagens</b><span class="apoio">O cadastro continua. As mensagens param a partir de agora.</span></span></label>
      <label class="caixa"><input type="radio" name="pedido" value="excluir"><span><b>Apagar o meu cadastro</b><span class="apoio">A campanha apaga os seus dados em até 48 horas.</span></span></label></fieldset>`);
  const erro = html('<p class="erro-form" role="alert"></p>');
  const enviar = html('<button type="submit" class="bt cheio">Enviar o pedido</button>');
  form.append(celular.el, pedido, erro, enviar);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const cel = celular.ler(); if (cel.erro) { erro.textContent = 'Confira o celular.'; return celular.focar(); }
    const tipo = form.querySelector('[name="pedido"]:checked')?.value;
    if (!tipo) { erro.textContent = 'Escolha o pedido.'; return form.querySelector('[name="pedido"]').focus(); }
    enviar.disabled = true;
    enviar.innerHTML = '<span class="carrega" aria-hidden="true"></span>Enviando';
    try {
      const r = await dados.titular_pedir(conv.slug, cel.pais, cel.valor, tipo);
      // a resposta do banco é a mesma com ou sem cadastro: não diz se o celular existe
      trocar(() => [topo(() => trocar(() => convite(conv, listas))), html('<h1>Pedido enviado</h1>'), html(`<p class="t-abertura" role="status">${esc(r.mensagem)}</p>`)]);
    } catch (ex) {
      enviar.disabled = false;
      enviar.textContent = 'Enviar o pedido';
      erro.textContent = ex.message;
    }
  });
  return [topo(() => trocar(() => convite(conv, listas))), html('<h1>Meus dados</h1>'), form];
}

/* ---------- abrir ---------- */
async function abrir() {
  const slug = lerSlug();
  raiz.replaceChildren(topo(), Estado.carregando('convite', 'Abrindo o convite.'));
  try {
    if (!slug) throw Object.assign(new Error('Este endereço não tem convite.'), { codigo: 'slug_nao_existe' });
    const [conv, listas] = await Promise.all([dados.convite_abrir(slug), dados.listas_cadastro()]);
    // o banco abre o link de candidatura como convite e só recusa no envio: a tela avisa antes, sem pedir dado
    if (conv.tipo === 'candidatura') throw Object.assign(new Error('Este convite é para candidaturas.'), { codigo: 'link_de_candidatura' });
    document.title = `${conv.quem_chamou ? conv.quem_chamou + ' te chamou' : 'Convite'} | ${nomeCandidatura(conv)}`;
    raiz.replaceChildren(...(busca.has('meus-dados') && conv.tipo === 'pessoal' ? meusDados(conv, listas) : convite(conv, listas)));
  } catch (e) {
    const fechado = {
      slug_nao_existe: ['Este convite não existe', 'Confira o endereço com quem enviou o link para você.'],
      link_inativo: ['Este convite foi desativado', 'Peça um link novo a quem chamou você.'],
      link_vencido: ['Este convite venceu', 'Peça um link novo a quem chamou você.'],
      link_de_candidatura: ['Este convite é para candidaturas', 'Quem coordena a candidatura entra na Multiplica e cola este endereço em Gestão, Frente.', { rotulo: 'Entrar na Multiplica', aoClicar: () => location.assign('/app/entrar.html') }],
    }[e.codigo];
    raiz.replaceChildren(topo(), fechado
      ? Estado.vazio({ titulo: fechado[0], texto: fechado[1], acao: fechado[2], selo: null })
      : Estado.erro({ texto: e.message, tentar: abrir }));
  }
}
fundoVivo();
abrir();
