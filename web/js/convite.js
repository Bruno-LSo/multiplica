/* web/js/convite.js
   Página do link de convite: endereco/<slug>. Em teste local, convite.html?c=<slug>.
   Passo 1: quem chamou e a candidatura. Passo 2: nome, celular e cidade, opcionais recolhidos e autorizações.
   Passo 3: o link próprio, com "Multiplique aí", "Copiar link" e QR. */
import dados from './dados.js';
import { ENDERECO_PUBLICO } from './config.js';
import { $, esc, html, linkHtml, anunciar, semMovimento } from './util.js';
import { marcaHtml } from './componentes/tema.js';
import { Estado } from './componentes/estado.js';
import { abrirJanela } from './componentes/janela.js';
import { qrSvg } from './componentes/qr.js';
import { CampoNome } from './campos/nome.js';
import { CampoCelular } from './campos/celular.js';
import { CampoCidade } from './campos/cidade.js';
import { CampoEmail } from './campos/email.js';
import { CampoCpf } from './campos/cpf.js';
import { CampoData } from './campos/data.js';
import { CampoLista } from './campos/lista.js';
import { CampoRede } from './campos/rede.js';

const raiz = $('#convite');

function lerSlug() {
  const c = new URLSearchParams(location.search).get('c');
  if (c) return c.trim().toLowerCase();
  const ultimo = location.pathname.split('/').filter(Boolean).at(-1) || '';
  return ultimo.endsWith('.html') ? '' : decodeURIComponent(ultimo).toLowerCase();
}
const enderecoDe = (slug) => `${(ENDERECO_PUBLICO || location.origin).replace(/\/$/, '')}/${slug}`;
const semProtocolo = (url) => url.replace(/^https?:\/\//, '');

// troca de passo com View Transitions; o foco vai para o título novo
function trocar(montar) {
  const fazer = () => { raiz.replaceChildren(...montar()); window.scrollTo(0, 0); raiz.querySelector('h1, h2')?.setAttribute('tabindex', '-1'); raiz.querySelector('h1, h2')?.focus(); };
  if (document.startViewTransition && !semMovimento()) document.startViewTransition(fazer); else fazer();
}
const topo = (passo, voltar = null) => {
  const t = html(`<header class="convite-topo">${marcaHtml()}<span class="passo">${passo ? `Passo ${passo} de 3` : ''}</span></header>`);
  if (voltar) {
    const b = html('<button type="button" class="bt link">Voltar</button>');
    b.addEventListener('click', voltar);
    t.querySelector('.passo').before(b);
  }
  return t;
};

/* ---------- passo 1 ---------- */
function passo1(conv, listas) {
  const c = conv.campanha;
  const cargo = [c.cargo, c.numero, c.partido_sigla].filter(Boolean).join(' · ');
  const titulo = conv.quem_chamou ? `${conv.quem_chamou} te chamou` : `Entre na rede de ${c.nome}`;
  const bloco = html(`<section class="quem">
      <h1 class="chamou">${esc(titulo)}</h1>
      <div class="candidatura"><span class="nome-c">${esc(c.nome)}</span><span class="cargo">${esc(cargo)}</span></div>
      ${conv.organizacao ? `<p class="organizacao">${esc(conv.organizacao.texto)}</p>` : ''}
    </section>`);
  const passos = html('<ol class="passos-lista"><li>Diga o seu nome, celular e cidade.</li><li>Receba o seu link.</li><li>Chame quem você conhece.</li></ol>');
  const ir = html('<button type="button" class="bt cheio">Entrar na rede</button>');
  ir.addEventListener('click', () => trocar(() => passo2(conv, listas)));
  return [topo(1), bloco, html('<p class="t-abertura">Leva 1 minuto. A campanha usa o seu cadastro para organizar a rede de apoio.</p>'), passos, ir, html(`<p class="rodape-convite">${esc(conv.exclusao)}</p>`)];
}

/* ---------- passo 2 ---------- */
function passo2(conv, listas) {
  const form = html('<form class="form-convite" novalidate></form>');
  const nome = CampoNome();
  const celular = CampoCelular({ listas });
  const opc = new Set(conv.campos_opcionais || []);
  const cidade = CampoCidade({ listas, dados, comEndereco: opc.has('endereco') });
  form.append(nome.el, celular.el, cidade.el);

  // opcionais que a campanha ligou, recolhidos
  const opcionais = [];
  let completar = null;
  if (opc.size) {
    completar = html('<details class="completar"><summary>Completar meu cadastro</summary><div class="dentro"></div></details>');
    const dentro = completar.querySelector('.dentro');
    const juntar = (chave, campo, el = campo.el) => { opcionais.push([chave, campo]); dentro.append(el); };
    if (opc.has('email')) juntar('email', CampoEmail());
    if (opc.has('cpf')) juntar('cpf', CampoCpf());
    if (opc.has('nascimento')) juntar('nascimento', CampoData());
    if (opc.has('segmento')) juntar('segmento', CampoLista({ rotulo: 'Área de atuação', opcoes: listas.segmentos }));
    if (opc.has('endereco')) dentro.append(cidade.endereco);
    if (opc.has('redes')) juntar('redes', CampoRede({ listas }));
    form.append(completar);
  }

  // uma caixa por finalidade, nunca já marcada; a do cadastro é obrigatória
  const cons = html('<fieldset class="consentimentos"><legend>Autorizações</legend></fieldset>');
  for (const c of conv.consentimentos) {
    cons.append(html(`<label class="caixa"><input type="checkbox" name="cons-${c.tipo}"><span>${esc(c.texto)}${c.obrigatorio ? ' <span class="opc">(obrigatório)</span>' : ''}</span></label>`));
    if (c.tipo === 'cadastro') {
      const ler = html('<button type="button" class="bt link ler">Ler o texto</button>');
      ler.addEventListener('click', () => abrirJanela({ titulo: 'Texto da autorização', estreita: true,
        conteudo: `<div class="texto">${conv.termo.texto.map((p) => `<p>${esc(p)}</p>`).join('')}<p class="t-legenda">Versão ${esc(conv.termo.versao)}.</p></div>` }));
      cons.append(ler);
    }
  }
  const erro = html('<p class="erro-form" role="alert"></p>');
  const enviar = html('<button type="submit" class="bt cheio">Entrar na rede</button>');
  form.append(cons, erro, enviar);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.textContent = '';
    const falha = (msg, focar) => { erro.textContent = msg; focar?.(); };
    const n = nome.ler(); if (n.erro) return falha('Confira o nome.', nome.focar);
    const cel = celular.ler(); if (cel.erro) return falha('Confira o celular.', celular.focar);
    const cid = cidade.ler();
    if (cid.erro) {
      if (cid.campoEndereco && completar) completar.open = true;
      return falha(cid.campoEndereco ? 'Confira o número do endereço.' : 'Confira o CEP ou a cidade.', cidade.focar);
    }
    const extra = {};
    for (const [chave, campo] of opcionais) {
      const r = campo.ler();
      if (r.erro) { completar.open = true; return falha('Confira os dados de "Completar meu cadastro".', r.focar || campo.focar); }
      if (r.valor != null && !(Array.isArray(r.valor) && !r.valor.length)) extra[chave] = r.valor;
    }
    const marcado = (tipo) => !!form.querySelector(`[name="cons-${tipo}"]`)?.checked;
    if (!marcado('cadastro')) return falha('Para entrar na rede, marque a autorização do cadastro.', () => form.querySelector('[name="cons-cadastro"]').focus());

    enviar.disabled = true;
    enviar.innerHTML = '<span class="carrega" aria-hidden="true"></span>Enviando';
    try {
      const r = await dados.convite_cadastrar(conv.slug, {
        nome: n.valor, pais: cel.pais, celular: cel.valor, ...cid.valor, ...extra,
        consentimentos: Object.fromEntries(conv.consentimentos.map((c) => [c.tipo, marcado(c.tipo)])), termo_versao: conv.termo.versao,
      });
      trocar(() => passo3(conv, r, n.valor));
    } catch (ex) {
      enviar.disabled = false;
      enviar.textContent = 'Entrar na rede';
      falha(`Não foi possível enviar. ${ex.message} Tente de novo.`);
    }
  });

  return [topo(2, () => trocar(() => passo1(conv, listas))), html('<h1>Seus dados</h1>'), form, html(`<p class="rodape-convite">${esc(conv.exclusao)}</p>`)];
}

/* ---------- passo 3 ---------- */
function passo3(conv, r, nome) {
  const primeiro = nome.split(' ')[0];
  const url = enderecoDe(r.slug);
  const titulo = r.repetido ? `Você já está na rede, ${primeiro}` : `Agora é a sua vez, ${primeiro}`;
  const texto = r.repetido ? 'Este celular já está na rede. O seu link continua o mesmo.' : 'Mande o seu link para quem você conhece. Quem entrar por ele fica na sua rede.';
  const msg = `${r.texto_convite || conv.texto_convite} ${url}`;
  const bloco = html(`<section class="link-proprio">
      <p class="link-caixa" id="meu-link">${linkHtml(url)}</p>
      <div class="acoes"><a class="bt marca-bt" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener noreferrer">Multiplique aí</a><button type="button" class="bt sec" data-copiar>Copiar link</button></div>
      <div class="qr" aria-busy="true"></div></section>`);
  bloco.querySelector('[data-copiar]').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(url); e.currentTarget.textContent = 'Link copiado'; anunciar('Link copiado.'); }
    catch { e.currentTarget.textContent = 'Copie o link acima'; }
  });
  qrSvg(url, `QR do link ${semProtocolo(url)}`).then((svg) => {
    const q = bloco.querySelector('.qr');
    q.innerHTML = `${svg}<p class="t-legenda">Mostre o QR para quem está perto.</p>`;
    q.removeAttribute('aria-busy');
  }).catch(() => bloco.querySelector('.qr').remove());
  return [topo(3), html(`<h1>${esc(titulo)}</h1>`), html(`<p class="t-abertura">${esc(texto)}</p>`), bloco];
}

/* ---------- abrir ---------- */
async function abrir() {
  const slug = lerSlug();
  raiz.replaceChildren(topo(0), Estado.carregando('convite', 'Abrindo o convite.'));
  try {
    if (!slug) throw Object.assign(new Error('Este endereço não tem convite.'), { codigo: 'slug_inexistente' });
    const [conv, listas] = await Promise.all([dados.convite_abrir(slug), dados.listas_cadastro()]);
    document.title = `${conv.quem_chamou ? conv.quem_chamou + ' te chamou' : 'Convite'} | ${conv.campanha.nome}`;
    raiz.replaceChildren(...passo1(conv, listas));
  } catch (e) {
    raiz.replaceChildren(topo(0), e.codigo === 'slug_inexistente'
      ? Estado.vazio({ titulo: 'Este convite não existe', texto: 'O link pode estar errado ou foi desativado. Confira o link com quem enviou para você.' })
      : Estado.erro({ texto: e.message, tentar: abrir }));
  }
}
abrir();
