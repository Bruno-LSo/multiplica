/* web/js/convite.js
   Página do link de convite: endereco/<slug>. Em teste local, convite.html?c=<slug>.
   1 tela só: quem chamou e a candidatura (o banco decide o que aparece de Partido ou Frente), nome, celular e cidade,
   as autorizações, quem vê o cadastro e 1 botão. Os opcionais que a campanha ligou e o CEP ficam em "Mais sobre você".
   A tela fica no centro e não rola. O cadastro que não cabe inteiro, e sempre até 560 px de altura, vem em passos
   (componentes/passos.js), cada um inteiro na tela.
   Depois do envio: o link próprio, com WhatsApp, "Copiar link" e QR.
   Link de equipe (espera_aprovacao): o e-mail fica à vista, porque é com ele que a pessoa vai entrar, e a tela diz que a equipe confirma o acesso.
   Convite de candidatura: leva a entrar na Multiplica, e a Frente abre com o endereço já preenchido.
   Meus dados: no link pessoal, a pessoa confirma o celular e pede para parar as mensagens ou apagar o cadastro. */
import dados from './dados.js';
import { enderecoDoConvite, NOME_PRODUTO } from './config.js';
import { $, esc, html, linkHtml, rolarAoAlto } from './util.js';
import { marcaHtml } from './componentes/tema.js';
import { Estado } from './componentes/estado.js';
import { abrirJanela } from './componentes/janela.js';
import { fundoVivo, trocarTela } from './efeitos.js';
import { CaixaQr } from './componentes/qr.js';
import { copiarLink, mandarNoWhatsApp } from './componentes/copiar.js';
import { CampoNome } from './campos/nome.js';
import { CampoNomeExibicao } from './campos/nome-exibicao.js';
import { CampoCelular } from './campos/celular.js';
import { CampoCidade } from './campos/cidade.js';
import { CampoEmail } from './campos/email.js';
import { CampoCpf } from './campos/cpf.js';
import { CampoLista } from './campos/lista.js';
import { CampoRede } from './campos/rede.js';
import { linhaCandidatura, textoQuemVe, textoOrganizacao } from './apresentacao.js';
import { LINK_DA_CAMPANHA } from './regras.js';

const raiz = $('#convite');
const baixa = matchMedia('(max-height: 560px)');
const transborda = () => raiz.scrollHeight > raiz.clientHeight + 1;
let Passos = null; // só a tela em que o cadastro não cabe baixa este arquivo
const lerPassos = async (precisa = baixa.matches) => { if (precisa) Passos ||= (await import('./componentes/passos.js').catch(() => ({}))).Passos || null; };
const busca = new URLSearchParams(location.search);

function lerSlug() {
  const c = busca.get('c');
  if (c) return c.trim().toLowerCase();
  const ultimo = location.pathname.split('/').filter(Boolean).at(-1) || '';
  // slug só tem a-z, 0-9 e hífen: endereço que não decodifica vira convite que não existe
  try { return ultimo.endsWith('.html') ? '' : decodeURIComponent(ultimo).toLowerCase(); } catch { return ''; }
}
const nomeCandidatura = (conv) => conv.apresentacao?.candidatura?.nome_urna || conv.apresentacao?.candidatura?.nome || 'a candidatura';
// texto do WhatsApp: a tela monta com a candidatura, porque convite_abrir não manda um texto pronto
const textoConvite = (conv) => `Entre comigo na rede de apoio de ${nomeCandidatura(conv)}. Leva 1 minuto:`;

// troca de tela com View Transitions; o foco vai para o título novo
function trocar(montar) {
  const fazer = () => { raiz.replaceChildren(...montar()); rolarAoAlto(); raiz.querySelector('h1, h2')?.setAttribute('tabindex', '-1'); raiz.querySelector('h1, h2')?.focus(); };
  trocarTela(raiz, fazer);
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
      ${conv.rotulo && conv.rotulo !== LINK_DA_CAMPANHA ? `<p class="apoio">${esc(conv.rotulo)}</p>` : ''}
    </section>`);
}

// dividido: o cadastro inteiro não coube nesta tela
function convite(conv, listas, dividido = false) {
  const form = html('<form class="form-convite cartao" novalidate><h2 class="convite-titulo">Entre na rede em 1 minuto</h2></form>');
  const nome = CampoNome();
  const celular = CampoCelular({ listas });
  const opc = new Set(conv.campos || []);
  const cidade = CampoCidade({ listas, dados });
  const deEquipe = !!conv.espera_aprovacao;
  const email = opc.has('email') ? CampoEmail({ opcional: !deEquipe }) : null;
  form.append(nome.el, celular.el, ...(deEquipe ? [email.el] : []), cidade.el);
  if (deEquipe) form.querySelector('h2').after(html('<p class="apoio">Este convite é para a equipe da campanha. Depois do cadastro, a equipe confirma o seu acesso. Você entra com o e-mail que informar aqui.</p>'));

  // recolhidos: o nome que aparece e o CEP, sempre, e os opcionais que a campanha ligou
  const opcionais = [];
  const completar = html('<details class="completar"><summary><span>Mais sobre você <span class="opc">(opcional)</span></span></summary><div class="dentro"></div></details>');
  const dentro = completar.querySelector('.dentro');
  const juntar = (chave, campo) => { opcionais.push([chave, campo]); dentro.append(campo.el); };
  juntar('nome_exibicao', CampoNomeExibicao());
  dentro.append(cidade.elCep);
  if (email && !deEquipe) juntar('email', email);
  if (opc.has('cpf')) juntar('cpf', CampoCpf());
  if (opc.has('segmento')) juntar('segmento', CampoLista({ rotulo: 'Área de atuação', opcoes: listas.segmentos }));
  if (opc.has('redes')) juntar('redes', CampoRede({ listas }));
  form.append(completar);

  // uma caixa por finalidade, nunca já marcada; a do cadastro é obrigatória.
  // A autorização para a organização saiu: quem vê o cadastro fica escrito antes do botão.
  const termos = (conv.termos || []).filter((t) => t.tipo !== 'organizacao');
  const cons = html('<fieldset class="consentimentos"><legend class="so-leitor">Autorizações</legend></fieldset>');
  // a idade é só declarada: a data de nascimento não é pedida nem guardada
  const pedeIdade = opc.has('nascimento');
  if (pedeIdade) cons.append(html('<label class="caixa"><input type="checkbox" name="cons-idade"><span>Tenho 16 anos ou mais. <span class="opc">(obrigatório)</span></span></label>'));
  // "Ler o texto" fica na mesma linha da autorização, logo depois dela
  for (const t of termos) {
    const id = `cons-${esc(t.tipo)}`;
    // o botão fica dentro do rótulo, mas o nome da caixa é só o texto da autorização
    const linha = html(`<label class="caixa autorizacao"><input type="checkbox" name="${id}" aria-labelledby="${id}-t"><span><span id="${id}-t">${esc(t.tipo === 'cadastro' ? 'Autorizo guardar o meu cadastro para a rede de apoio.' : 'Autorizo receber mensagens da campanha no meu celular.')}${t.obrigatorio ? ' <span class="opc">(obrigatório)</span>' : ''}</span> <button type="button" class="bt link ler">Ler o texto</button></span></label>`);
    const ler = linha.querySelector('.ler');
    ler.addEventListener('click', (e) => {
      e.preventDefault(); // não marca a caixa
      abrirJanela({ titulo: t.tipo === 'cadastro' ? 'Texto da autorização do cadastro' : 'Texto da autorização de mensagens', estreita: true,
        conteudo: `<div class="texto"><p>${esc(t.texto).replaceAll('e-mail', '<span class="nw">e-mail</span>')}</p><p class="t-legenda">Versão ${esc(t.versao)}.</p></div>`, origem: ler });
    });
    cons.append(linha);
  }
  const quemVe = html(`<p class="quem-ve">${esc(textoQuemVe(conv))}</p>`);
  const erro = html('<p class="erro-form" role="alert"></p>');
  const enviar = html('<button type="submit" class="bt cheio">Entrar na rede</button>');
  form.append(cons, quemVe, erro, enviar);
  const quem = quemChamou(conv), fim = rodape(conv, listas);
  const emPassos = (baixa.matches || dividido) && Passos;
  if (emPassos) {
    // confere cada campo do passo: o texto do primeiro erro e o campo que recebe o foco
    const conferir = (...campos) => () => { for (const [texto, campo] of campos) { const r = campo.ler(); if (r.erro) return [r.recolhido || texto, { focus: r.focar || campo.focar }]; } return null; };
    const maisDados = opcionais.map(([, campo]) => ['Confira os dados deste passo.', campo]), pares = [];
    const deTexto = maisDados.filter(([, c]) => !c.el.matches('.redes')), redes = maisDados.filter(([, c]) => c.el.matches('.redes'));
    for (let i = 0; i < deTexto.length; i += 2) pares.push(deTexto.slice(i, i + 2));
    if (redes.length) pares.push(redes);
    completar.remove();
    Passos(form, { erro, enviar, passos: [
      { nome: 'Convite', els: [quem, fim] },
      { nome: 'Nome e celular', els: [nome.el, celular.el], conferir: conferir(['Confira o nome.', nome], ['Confira o celular.', celular]) },
      { nome: deEquipe ? 'E-mail e cidade' : 'Cidade', els: [deEquipe && form.querySelector('h2 + .apoio'), deEquipe && email.el, cidade.el, cidade.elCep], conferir: conferir(...(deEquipe ? [['Confira o e-mail.', email]] : []), ['Confira a cidade.', cidade]) },
      ...pares.map((p, i) => ({ nome: `Mais sobre você${pares.length > 1 ? `, parte ${i + 1}` : ''}`, els: p.map(([, c]) => c.el), conferir: conferir(...p) })),
      { nome: 'Autorizações', els: [cons, quemVe] },
    ] });
  }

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
    if (deEquipe) {
      const m = email.ler();
      if (m.erro) return falha('Confira o e-mail.', email.focar);
      extra.email = m.valor;
    }
    for (const [chave, campo] of opcionais) {
      const r = campo.ler();
      if (r.erro) { completar.open = true; return falha('Confira os dados de "Mais sobre você".', r.focar || campo.focar); }
      if (r.valor != null && !(Array.isArray(r.valor) && !r.valor.length)) extra[chave] = r.valor;
    }
    const marcado = (tipo) => !!form.querySelector(`[name="cons-${tipo}"]`)?.checked;
    if (pedeIdade && !marcado('idade')) return falha('Para entrar na rede, marque que você tem 16 anos ou mais.', () => form.querySelector('[name="cons-idade"]').focus());
    if (!marcado('cadastro')) return falha('Para entrar na rede, marque a autorização do cadastro.', () => form.querySelector('[name="cons-cadastro"]').focus());

    const { municipio_cod: municipio, cep } = cid.valor;
    enviar.disabled = true;
    enviar.innerHTML = '<span class="carrega" aria-hidden="true"></span>Enviando';
    try {
      const r = await dados.convite_cadastrar(conv.slug, {
        nome: n.valor, pais: cel.pais, celular: cel.valor, municipio, cep, ...(pedeIdade ? { tem_16_anos: true } : {}), ...extra,
        canal: busca.get('canal') === 'qr' ? 'qr' : 'link',
        consentimentos: Object.fromEntries(termos.map((t) => [t.tipo, marcado(t.tipo)])),
      });
      // o envio de antes já tinha entrado e só a resposta se perdeu: o link vem quando o banco reconhece a pessoa
      if (r.repetida) return trocar(() => (r.link ? pronto(conv, { slug: r.link, espera_aprovacao: r.espera_aprovacao }, n.valor.split(' ')[0]) : recebido(r)));
      // o banco devolve o nome que aparece: com apelido, ele inteiro; sem apelido, o primeiro nome
      const mostrado = r.nome || extra.nome_exibicao || n.valor;
      trocar(() => pronto(conv, r, extra.nome_exibicao ? mostrado : mostrado.split(' ')[0]));
    } catch (ex) {
      enviar.disabled = false;
      enviar.textContent = 'Entrar na rede';
      // celular repetido: o link só aparece quando o banco manda (mesmo primeiro nome)
      if (ex.codigo === 'celular_ja_na_rede' && ex.link) return trocar(() => pronto(conv, { slug: ex.link, repetido: true, espera_aprovacao: ex.espera_aprovacao }, n.valor.split(' ')[0]));
      falha(['celular_ja_na_rede', 'tente_de_novo'].includes(ex.codigo) ? ex.message : `Não foi possível enviar. ${ex.message}`);
    }
  });

  const grade = html('<div class="convite-grade"></div>');
  grade.append(...(emPassos ? [form] : [quem, form, fim]));
  // a tela abriu, a letra chegou ou o aparelho girou, e nada foi preenchido: o cadastro fica no arranjo que cabe
  const arrumar = async () => {
    const livre = () => form.isConnected && !completar.open && !form.contains(document.activeElement?.closest('input, select')) && [...form.elements].every((e) => (e.matches('[type=checkbox]') ? !e.checked : e.matches('input') ? !e.value : true));
    if (!livre()) return;
    const cabe = () => innerWidth >= dividido.largura && innerHeight >= dividido.altura;
    const passos = baixa.matches || (emPassos ? !!dividido && !cabe() : transborda());
    if (passos === !!emPassos) return;
    // o que o cadastro inteiro pediu nesta largura: com menos do que isso, ele continua em passos
    const pedido = passos && !baixa.matches && { largura: innerWidth, altura: raiz.scrollHeight };
    raiz.style.visibility = 'hidden'; // sem piscar o arranjo que não cabe
    await lerPassos(passos);
    raiz.style.visibility = '';
    if (livre() && (Passos || !passos)) { removeEventListener('resize', arrumar); raiz.replaceChildren(...convite(conv, listas, pedido)); }
  };
  addEventListener('resize', arrumar);
  requestAnimationFrame(arrumar);
  document.fonts.ready.then(arrumar);
  return [topo(), grade];
}

/* ---------- depois do envio ---------- */
const ESPERA = 'A equipe confirma o seu acesso e manda a senha inicial. Até lá, não tente entrar no app.';
// o cadastro entrou, mas sem o link na resposta
const recebido = (r) => [topo(), html('<h1>Cadastro recebido</h1>'), html(`<p class="t-abertura" role="status">O seu cadastro já entrou na rede. ${r.espera_aprovacao ? esc(ESPERA) : 'Peça o seu link a quem chamou você.'}</p>`)];
function pronto(conv, r, primeiro) {
  const url = enderecoDoConvite(r.slug);
  const titulo = r.repetido ? `Você já está na rede, ${primeiro}` : `Agora é a sua vez, ${primeiro}`;
  const texto = r.repetido ? 'Este celular já está na rede. O seu link continua o mesmo.' : 'Mande o seu link para quem você conhece. Quem entrar por ele fica na sua rede.';
  const bloco = html(`<section class="link-proprio">
      <p class="link-caixa" id="meu-link">${linkHtml(url)}</p>
      <div class="acoes"><button type="button" class="bt sec" data-copiar>Copiar link</button></div></section>`);
  copiarLink(bloco.querySelector('[data-copiar]'), url);
  bloco.querySelector('.acoes').prepend(mandarNoWhatsApp(textoConvite(conv), url));
  bloco.append(CaixaQr(url));
  return [topo(), html(`<h1>${esc(titulo)}</h1>`), ...(r.espera_aprovacao ? [html(`<p class="nota" role="status" data-espera>${esc(ESPERA)}</p>`)] : []), html(`<p class="t-abertura">${esc(texto)}</p>`), bloco];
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
      trocar(() => [topo(() => trocar(() => convite(conv, listas))), html('<h1>Pedido enviado</h1>'), html(`<p class="t-abertura" role="status">${esc(r.mensagem || 'O seu pedido já tinha chegado. A campanha atende em até 48 horas.')}</p>`)]);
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
    if (!slug) throw Object.assign(new Error('Este link não tem convite.'), { codigo: 'slug_nao_existe' });
    const [conv, listas] = await Promise.all([dados.convite_abrir(slug), dados.listas_cadastro(), lerPassos()]);
    // o banco abre o link de candidatura como convite e só recusa no envio: a tela avisa antes, sem pedir dado
    if (conv.tipo === 'candidatura') throw Object.assign(new Error('Este convite é para candidaturas.'), { codigo: 'link_de_candidatura' });
    document.title = `${conv.quem_chamou ? conv.quem_chamou + ' te chamou' : 'Convite'} | ${nomeCandidatura(conv)}`;
    raiz.replaceChildren(...(busca.has('meus-dados') && conv.tipo === 'pessoal' ? meusDados(conv, listas) : convite(conv, listas)));
  } catch (e) {
    const fechado = {
      slug_nao_existe: ['Este convite não existe', 'Confira o link com quem enviou o link para você.'],
      link_inativo: ['Este convite foi desativado', 'Peça um link novo a quem chamou você.'],
      link_vencido: ['Este convite venceu', 'Peça um link novo a quem chamou você.'],
      campanha_inativa: ['Esta candidatura não recebe cadastros agora', 'Fale com quem enviou o link para você.'],
      link_de_candidatura: ['Este convite é para candidaturas', `Quem coordena a candidatura entra na ${NOME_PRODUTO} e confirma a ligação em Gestão, Frente. O final do link já vai preenchido.`, { rotulo: `Entrar na ${NOME_PRODUTO}`, aoClicar: () => location.assign(`/app/entrar.html?ligar=${encodeURIComponent(slug)}`) }],
    }[e.codigo];
    raiz.replaceChildren(topo(), fechado
      ? Estado.vazio({ titulo: fechado[0], texto: fechado[1], acao: fechado[2], selo: null })
      : Estado.erro({ texto: e.message, tentar: abrir }));
  }
}
fundoVivo();
abrir();
