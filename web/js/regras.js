/* web/js/regras.js
   Regras de formato da seção 3.6 do PROJETO.md, repetidas na tela só para avisar na hora.
   Quem decide é o banco. Cada função devolve { valor, rotulo } ou { erro }.
   As listas (países, DDDs, redes) vêm de listas_cadastro(). O formato de cada rede e as palavras reservadas são cópia do banco. */

export const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
// para comparar textos: sem acento e em minúsculas. Toda busca da tela usa esta
export const paraBusca = (s) => semAcento(s).toLowerCase();
export const digitos = (s) => String(s ?? '').replace(/\D/g, '');

// valor em dinheiro nunca quebra: o espaço entre "R$" e o número não deixa a linha virar ali. Vale para o texto do banco também
export const colarReais = (texto) => String(texto ?? '').replace(/R\$\s(?=-?\d)/g, 'R$\u00a0');

/* ---------- nome ---------- */
const LIGACAO = new Set(['da', 'das', 'de', 'do', 'dos', 'e', 'di', 'du', 'del', 'la', 'van', 'von', 'der']);
export function normNome(entrada) {
  const limpo = String(entrada ?? '').replace(/\s+/g, ' ').trim();
  if (!limpo) return { erro: 'Digite o seu nome.' };
  if (/[^\p{L} '’-]/u.test(limpo)) return { erro: 'Use só letras, espaço, apóstrofo e hífen.' };
  const partes = limpo.toLowerCase().split(' ');
  if (partes.filter((p) => !LIGACAO.has(p)).length < 2) return { erro: 'Digite nome e sobrenome.' };
  if (limpo.length < 5) return { erro: 'O nome precisa de 5 letras ou mais.' };
  if (limpo.length > 80) return { erro: 'O nome pode ter até 80 caracteres.' };
  const maiuscula = (p) => p.split(/([-'’])/).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join('');
  const valor = partes.map((p, i) => (i > 0 && LIGACAO.has(p) ? p : maiuscula(p))).join(' ');
  return { valor, rotulo: valor };
}

/* ---------- nome que aparece (norm_nome_exibicao do banco, versão 5) ---------- */
// De 2 a 40 caracteres; letras (com acento), espaço, apóstrofo e hífen; cada palavra com 1 letra ou mais.
// A caixa digitada fica. Vazio vira nulo: aparece o nome completo.
const LETRAS = 'A-Za-zÀ-ÖØ-öø-ÿĀ-ſ';
export const REGRA_NOME_EXIBICAO = 'Apelido ou nome social. Se ficar vazio, aparece o nome completo.';
export function normNomeExibicao(entrada) {
  const v = String(entrada ?? '').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
  if (!v) return { valor: null };
  if (v.length < 2) return { erro: 'Use 2 caracteres ou mais.' };
  if (v.length > 40) return { erro: 'Use até 40 caracteres.' };
  if (!new RegExp(`^[${LETRAS}' -]+$`).test(v) || v.split(' ').some((w) => !new RegExp(`[${LETRAS}]`).test(w))) {
    return { erro: 'Use só letras, espaço, apóstrofo e hífen, sem número, e-mail ou site.' };
  }
  return { valor: v, rotulo: v };
}

/* ---------- nome de perfil e de região (as mesmas medidas do banco) ---------- */
// a medida conta letras, não bytes. regra: a dica do campo e a mensagem de erro
const nomeCom = (dono, min, max) => {
  const regra = `O nome ${dono} tem de ${min} a ${max} caracteres.`;
  return { min, max, regra, dica: `De ${min} a ${max} caracteres.`, norm: (entrada) => {
    const valor = String(entrada ?? '').trim(), n = [...valor].length;
    return n < min || n > max ? { erro: regra } : { valor, rotulo: valor };
  } };
};
export const NOME_PERFIL = nomeCom('do perfil', 3, 40);
export const NOME_REGIAO = nomeCom('da região', 2, 60);

/* ---------- celular ---------- */
// Brasil: DDD da lista + 9 + 8 dígitos. Grava +55DDDNÚMERO.
export function normCelular(paisIso, entrada, listas) {
  const pais = listas.paises.find((p) => p.iso2 === paisIso);
  if (!pais) return { erro: 'Escolha o país do celular.' };
  let d = digitos(entrada);
  if (!d) return { erro: 'Digite o celular.' };
  if (pais.iso2 === 'BR') {
    if (d.length === 12 && d[0] === '0') d = d.slice(1); // 0 da ligação a distância
    if (d.length === 13 && d.startsWith('55')) d = d.slice(2);
    const ddd = d.slice(0, 2);
    if (ddd.length === 2 && !listas.ddds.some((x) => x.ddd === ddd)) return { erro: `DDD ${ddd} não existe.` };
    if (d.length > 2 && d[2] !== '9') return { erro: 'Depois do DDD, o celular começa com 9.' };
    if (d.length !== 11) return { erro: 'Digite o DDD e os 9 números do celular.' };
    return { valor: '+55' + d, rotulo: `+55 (${ddd}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}` };
  }
  // outro país: regra E.164 do banco (banco/LEIA-ME.md, 7.2)
  if (/[^0-9 ().+\/-]/.test(String(entrada))) return { erro: 'Digite só os números do celular.' };
  if (/^\s*(\+|00)/.test(String(entrada))) {
    d = d.replace(/^00/, '');
    if (!d.startsWith(pais.ddi)) return { erro: `O número começa com outro código de país. O código de ${pais.nome} é +${pais.ddi}.` };
    d = d.slice(pais.ddi.length);
  }
  const maximo = 15 - pais.ddi.length;
  if (d.length < 4 || d.length > maximo) return { erro: `Para ${pais.nome}, digite o número sem o código +${pais.ddi}: de 4 a ${maximo} dígitos.` };
  return { valor: '+' + pais.ddi + d, rotulo: `+${pais.ddi} ${d}` };
}
// Máscara do Brasil: (19) 9 9999-9999
export function mascaraCelular(paisIso, entrada) {
  let d = digitos(entrada);
  if (paisIso !== 'BR') return d.slice(0, 15);
  if (d.length === 13 && d.startsWith('55')) d = d.slice(2);
  if (d.length === 12 && d[0] === '0') d = d.slice(1);
  d = d.slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length === 3) return `(${d.slice(0, 2)}) ${d[2]}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3)}`;
  return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}`;
}

// Celular gravado como a pessoa lê. Brasil: (19) 90932-1030. Outro país: +DDI e o número, com o DDI da lista de países.
export function celularVisivel(gravado, paises = []) {
  const t = String(gravado || '');
  if (/^\+55\d{11}$/.test(t)) return `(${t.slice(3, 5)}) ${t.slice(5, 10)}-${t.slice(10)}`;
  if (!/^\+\d{5,15}$/.test(t)) return t;
  const ddi = paises.map((p) => String(p.ddi)).filter((d) => t.startsWith('+' + d)).sort((a, b) => b.length - a.length)[0];
  return ddi ? `+${ddi} ${t.slice(ddi.length + 1)}` : t;
}

/* ---------- e-mail ---------- */
export function normEmail(entrada) {
  const v = String(entrada ?? '').trim().toLowerCase();
  if (!v) return { erro: 'Digite o e-mail.' };
  if (v.length > 120) return { erro: 'O e-mail pode ter até 120 caracteres.' };
  if ((v.match(/@/g) || []).length !== 1) return { erro: 'O e-mail tem 1 arroba. Exemplo: maria@multiplica.example.' };
  if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v)) return { erro: 'Confira o domínio depois do arroba. Exemplo: maria@multiplica.example.' };
  return { valor: v, rotulo: v };
}

/* ---------- CPF ---------- */
export function normCpf(entrada) {
  const d = digitos(entrada);
  if (!d) return { erro: 'Digite o CPF.' };
  if (d.length !== 11) return { erro: `O CPF tem 11 números. Você digitou ${d.length}.` };
  if (/^(\d)\1{10}$/.test(d)) return { erro: 'CPF com todos os números iguais não existe.' };
  const dv = (n) => { let soma = 0; for (let i = 0; i < n; i++) soma += +d[i] * (n + 1 - i); const r = (soma * 10) % 11; return r === 10 ? 0 : r; };
  if (dv(9) !== +d[9] || dv(10) !== +d[10]) return { erro: 'Os 2 últimos números do CPF não conferem.' };
  return { valor: d, rotulo: `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` };
}
export function mascaraCpf(entrada) {
  const d = digitos(entrada).slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

/* ---------- CEP ---------- */
export function normCep(entrada) {
  const d = digitos(entrada);
  if (!d) return { erro: 'Digite o CEP.' };
  if (d.length !== 8) return { erro: 'O CEP tem 8 números.' };
  return { valor: d, rotulo: `${d.slice(0, 5)}-${d.slice(5)}` };
}
export const mascaraCep = (entrada) => { const d = digitos(entrada).slice(0, 8); return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d; };

/* ---------- data de nascimento ---------- */
// Entrada dd/mm/aaaa. Grava aaaa-mm-dd. Menor de 16 anos não se cadastra (PROJETO.md, seção 7).
export function normData(entrada, hoje = new Date()) {
  const d = digitos(entrada);
  if (!d) return { erro: 'Digite a data de nascimento.' };
  if (d.length !== 8) return { erro: 'Use dia, mês e ano: 25/03/1990.' };
  const dia = +d.slice(0, 2), mes = +d.slice(2, 4), ano = +d.slice(4);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return { erro: 'Esta data não existe.' };
  const ref = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  if (data.getTime() > ref) return { erro: 'A data está no futuro.' };
  const idade = hoje.getFullYear() - ano - ((hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia)) ? 1 : 0);
  if (idade < 16) return { erro: 'O cadastro pede 16 anos ou mais.' };
  if (idade > 120) return { erro: 'Confira o ano de nascimento.' };
  const iso = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  return { valor: iso, rotulo: `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}` };
}
export const mascaraData = (entrada) => { const d = digitos(entrada).slice(0, 8); return d.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2})\/(\d{2})(\d)/, '$1/$2/$3'); };

/* ---------- número do endereço ---------- */
export function normNumeroEndereco(entrada, semNumero) {
  if (semNumero) return { valor: null, sem_numero: true, rotulo: 'Sem número' };
  const v = String(entrada ?? '').trim();
  if (!v) return { erro: 'Digite o número ou marque "Sem número".' };
  if (!/^\d{1,6}$/.test(v)) return { erro: 'Use só números, até 6.' };
  return { valor: String(+v), sem_numero: false, rotulo: String(+v) };
}

/* ---------- rede social ---------- */
// Cópia do formato de rede_social do banco (migração 01), só para avisar na hora. listas_cadastro() não manda o padrão.
const FORMATO_REDE = {
  instagram: { padrao: /^[a-z0-9._]{1,30}$/, url: 'https://www.instagram.com/{id}/', link: /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#]+)/i, dominios: ['instagram.com'] },
  facebook: { padrao: /^([a-z0-9.]{5,50}|id:[0-9]{5,20})$/, url: 'https://www.facebook.com/{id}', link: /^(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook|fb)\.com\/(?:profile\.php\?id=([0-9]+)|([^/?#]+))/i, dominios: ['facebook.com', 'fb.com'] },
  tiktok: { padrao: /^[a-z0-9._]{1,23}[a-z0-9_]$/, url: 'https://www.tiktok.com/@{id}', link: /^(?:https?:\/\/)?(?:www\.|m\.|vm\.)?tiktok\.com\/@([^/?#]+)/i, dominios: ['tiktok.com'] },
  x: { padrao: /^[a-z0-9_]{4,15}$/, url: 'https://x.com/{id}', link: /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([^/?#]+)/i, dominios: ['x.com', 'twitter.com'] },
  youtube: { padrao: /^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/, url: 'https://www.youtube.com/@{id}', link: /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/@([^/?#]+)/i, dominios: ['youtube.com', 'youtu.be'] },
  linkedin: { padrao: /^[a-z0-9-]{3,100}$/, url: 'https://www.linkedin.com/in/{id}', link: /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#]+)/i, dominios: ['linkedin.com'] },
  kwai: { padrao: /^(?=.*[a-z])[a-z0-9._]{5,20}$/, url: 'https://www.kwai.com/@{id}', link: /^(?:https?:\/\/)?(?:www\.|m\.)?kwai\.com\/@([^/?#]+)/i, dominios: ['kwai.com', 'kwai.app'] },
  threads: { padrao: /^[a-z0-9._]{1,30}$/, url: 'https://www.threads.net/@{id}', link: /^(?:https?:\/\/)?(?:www\.)?threads\.(?:net|com)\/@([^/?#]+)/i, dominios: ['threads.net', 'threads.com'] },
  telegram: { padrao: /^[a-z0-9_]{5,32}$/, url: 'https://t.me/{id}', link: /^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\/([^/?#]+)/i, dominios: ['t.me', 'telegram.me'] },
};
const hostDe = (v) => (v.toLowerCase().match(/^(?:[a-z]+:\/\/)?([^/?#]+)/) || [])[1] || '';
const daRede = (host, chave) => FORMATO_REDE[chave].dominios.some((d) => host === d || host.endsWith('.' + d));

// Mesmo caminho de norm_rede: link da própria rede, @ ou usuário. Devolve { valor, link, rotulo } ou { erro }.
export function normRede(chave, entrada, listas) {
  const rede = listas.redes.find((r) => r.chave === chave);
  const f = FORMATO_REDE[chave];
  if (!rede || !f) return { erro: 'Escolha a rede social na lista.' };
  let v = String(entrada ?? '').trim();
  if (!v) return { erro: 'Preencha a conta da rede social.' };
  const m = v.match(f.link);
  if (m) v = chave === 'facebook' && m[1] ? 'id:' + m[1] : (m[1] || m[2]);
  else if (/^https?:\/\//i.test(v) || /^(www\.)?([a-z0-9-]+\.)+[a-z]{2,}\//i.test(v)) {
    const host = hostDe(v);
    if (daRede(host, chave)) return { erro: `Cole o link do perfil no formato ${f.url.replace('{id}', 'usuario')}.` };
    const outra = listas.redes.find((r) => FORMATO_REDE[r.chave] && daRede(host, r.chave));
    return { erro: outra ? `Este link é do ${outra.nome}. Escolha ${outra.nome} na lista.` : `O link não é do ${rede.nome}. Confira a rede escolhida.` };
  }
  v = v.replace(/^@/, '');
  if (!v.startsWith('id:')) v = v.replace(/[/?#].*$/, '');
  v = v.toLowerCase();
  if (!f.padrao.test(v)) return { erro: rede.regra || `Conta do ${rede.nome} fora do formato.` };
  const id = v.startsWith('id:');
  return { valor: v, link: id ? `https://www.facebook.com/profile.php?id=${v.slice(3)}` : f.url.replace('{id}', v), rotulo: id ? v : (rede.prefixo || '') + v };
}

/* ---------- slug ---------- */
// Palavras reservadas: endereços do próprio site. É a lista do banco (palavra_reservada, 50 palavras), repetida aqui 1 vez
// só: o convite, a rota do Worker e o pacote leem esta. O teste compara com banco/cargas/0200_referencia.sql.
export const RESERVADAS = [
  '404', 'admin', 'ajuda', 'api', 'app', 'assets', 'cadastro', 'campanha', 'conta', 'contato', 'convite', 'css',
  'dados', 'entrar', 'erro', 'exemplo', 'favicon', 'ferramentas', 'fontes', 'frente', 'health', 'imagens', 'img',
  'index', 'integracao', 'js', 'login', 'logout', 'mail', 'manifest', 'multiplica', 'multiplique', 'multipliqueai',
  'organizacao', 'partido', 'privacidade', 'publicacao', 'robots', 'sair', 'sitemap', 'sobre', 'static', 'status',
  'suporte', 'suporte-multiplica', 'sw', 'termos', 'testes', 'vendor', 'www',
];
export function normSlug(entrada) {
  const v = String(entrada ?? '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(v) || v.includes('--')) return { erro: 'Use de 3 a 40 letras sem acento, números ou hífen. Comece e termine com letra ou número.' };
  if (RESERVADAS.includes(v)) return { erro: 'Este endereço é reservado. Escolha outro.' };
  return { valor: v, rotulo: v };
}
// Slug a partir do nome, como slug_de_nome do banco: "Paula Souza" vira "paula-souza". Até 34 caracteres, cortado na palavra.
export function slugDoNome(nome) {
  let v = semAcento(nome).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (v.length > 34) { v = v.slice(0, 35); v = v.includes('-') ? v.replace(/-[^-]*$/, '') : v.slice(0, 34); }
  return v.length < 3 ? `pessoa-${v}`.replace(/-$/, '') : v;
}

// regra da senha nova, igual à do banco: 10 a 72 caracteres, com letra e número
export const REGRA_SENHA = 'De 10 a 72 caracteres, com letra e número.';
export function conferirSenha(s, email = '') {
  if (s.length < 10) return 'senha_curta';
  if (s.length > 72) return 'senha_longa';
  if (!/\p{L}/u.test(s)) return 'senha_sem_letra';
  if (!/\d/.test(s)) return 'senha_sem_numero';
  if (email && s.toLowerCase() === email.toLowerCase()) return 'senha_igual_email';
  return '';
}

/* ---------- autorização de mensagens ---------- */
// A regra única da tela: só quem autorizou recebe oferta de mensagem. true, false, ou null quando o banco não disse.
// Do banco com 60 migrações em diante, a resposta vem pronta (mensagens). Antes, sai das autorizações da ficha.
export const podeMensagem = (p) => (typeof p?.mensagens === 'boolean' ? p.mensagens
  : Array.isArray(p?.consentimentos) ? p.consentimentos.some((k) => k.tipo === 'mensagens' && !k.revogado_em) : null);
// Quem trouxe a pessoa, em toda lista, ficha e planilha. O banco não identifica quem está fora da área de quem pede: sem
// indicado_por, só quem está no topo da rede (nível 0) não tem quem a trouxe.
export const quemTrouxe = (p) => p.indicado_por_nome || (p.indicado_por || !(p.nivel > 0) ? '' : 'Pessoa de fora da sua área');
// rede social que abre conversa: o link também é oferta de mensagem
export const REDES_DE_CONVERSA = ['telegram'];

/* ---------- meta da rede ---------- */
// Parte da meta com 1 casa, por corte: 199 de 200 dá 99,5 e só dá 100 quando a rede chega à meta. Passou da meta: 100.
export const parteDaMeta = (total, meta) => (!meta || meta <= 0 ? 0 : total >= meta ? 100 : Math.floor((Math.max(0, total) * 1000) / meta) / 10);
// Dias até a meta no ritmo dos últimos 7 dias. { atingida: true }, { dias } ou null (sem meta ou sem entrada em 7 dias).
export function previsaoDaMeta({ total, meta, entradas7 }) {
  if (!meta || meta <= 0) return null;
  if (total >= meta) return { atingida: true };
  if (!entradas7 || entradas7 <= 0) return null;
  return { dias: Math.ceil(((meta - total) * 7) / entradas7) };
}
// Taxa em pessoas por dia dita no 1º período em que ela chega a 1: dia, semana (7 dias) ou mês (30 dias). 1 casa.
// Sem arredondar outro, sobe: quem precisa de 0,13 por dia ouve "1 por semana". null: menos de 1 por mês.
const PERIODOS = [['dia', 1], ['semana', 7], ['mês', 30]];
export function porPeriodo(porDia, arredondar = Math.ceil) {
  for (const [periodo, dias] of PERIODOS) {
    const quantas = arredondar(Math.round(porDia * dias * 1e7) / 1e6) / 10; // sem a sobra binária: 7 x 1/7 é 1
    if (quantas >= 1) return { quantas, periodo };
  }
  return null;
}
// O ritmo até o prazo, usado em Hoje e em Metas. dias: do dia de hoje ao prazo, como o banco manda; no próprio dia do
// prazo, conta 1. precisa, entra e falta são pessoas por dia. chegaEm: dias até a meta neste ritmo (null sem entrada em
// 7 dias). depois: dias entre o prazo e a chegada. null: sem prazo, meta batida ou banco sem este dado.
export function ritmoDaMeta({ total, meta, entradas7, dias }) {
  if (!meta || total >= meta || !Number.isInteger(dias) || !Number.isInteger(entradas7)) return null;
  const chegaEm = previsaoDaMeta({ total, meta, entradas7 })?.dias ?? null;
  if (dias < 0) return { passou: true, chegaEm };
  const d = Math.max(1, dias), precisa = (meta - total) / d, entra = entradas7 / 7, chega = entradas7 * d >= (meta - total) * 7;
  return { precisa, entra, chega, chegaEm, falta: chega ? 0 : precisa - entra, depois: chega || !chegaEm ? 0 : chegaEm - dias };
}
