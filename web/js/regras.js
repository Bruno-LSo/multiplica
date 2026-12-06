/* web/js/regras.js
   Regras de formato da seção 3.6 do PROJETO.md, repetidas na tela só para avisar na hora.
   Quem decide é o banco. Cada função devolve { valor, rotulo } ou { erro }.
   As listas (países, DDDs, redes) vêm de listas_cadastro(), nunca daqui. */

export const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
export const digitos = (s) => String(s ?? '').replace(/\D/g, '');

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
  if (d.startsWith(pais.ddi) && d.length > pais.digitos_max) d = d.slice(pais.ddi.length);
  if (d.length < pais.digitos_min || d.length > pais.digitos_max) {
    return { erro: pais.digitos_min === pais.digitos_max
      ? `O número de ${pais.nome} tem ${pais.digitos_min} dígitos.`
      : `O número de ${pais.nome} tem de ${pais.digitos_min} a ${pais.digitos_max} dígitos.` };
  }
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

/* ---------- e-mail ---------- */
export function normEmail(entrada) {
  const v = String(entrada ?? '').trim().toLowerCase();
  if (!v) return { erro: 'Digite o e-mail.' };
  if (v.length > 120) return { erro: 'O e-mail pode ter até 120 caracteres.' };
  if ((v.match(/@/g) || []).length !== 1) return { erro: 'O e-mail tem 1 arroba. Exemplo: maria@gmail.com.' };
  if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v)) return { erro: 'Confira o domínio depois do arroba. Exemplo: maria@gmail.com.' };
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
// Outros endereços da mesma rede, além do host de url_modelo.
const OUTROS_HOSTS = { x: ['twitter.com'], threads: ['threads.com'], facebook: ['fb.com', 'm.facebook.com'], youtube: ['m.youtube.com'], tiktok: ['vm.tiktok.com'] };
const hostDe = (url) => url.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
const hostsDa = (rede) => [hostDe(rede.url_modelo), ...(OUTROS_HOSTS[rede.chave] || [])];
// Parte do caminho antes do identificador: "@" no TikTok, "in/" no LinkedIn.
const caminhoAntes = (rede) => rede.url_modelo.replace(/^https?:\/\/[^/]+\//, '').split('{id}')[0];

export function normRede(chave, entrada, listas) {
  const rede = listas.redes.find((r) => r.chave === chave);
  if (!rede) return { erro: 'Escolha a rede na lista.' };
  let v = String(entrada ?? '').trim();
  if (!v) return { erro: `Digite a conta do ${rede.nome}.` };
  const pareceLink = /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(v) || /^https?:\/\//i.test(v);
  if (pareceLink) {
    const host = hostDe(v.toLowerCase());
    const dona = listas.redes.find((r) => hostsDa(r).includes(host));
    if (!dona) return { erro: `Este link não é do ${rede.nome}.` };
    if (dona.chave !== rede.chave) return { erro: `Este link é do ${dona.nome}. Escolha ${dona.nome} na lista.` };
    let caminho = v.replace(/^https?:\/\//i, '').split(/[?#]/)[0].split('/').slice(1).join('/');
    const antes = caminhoAntes(rede);
    if (antes && caminho.toLowerCase().startsWith(antes.toLowerCase())) caminho = caminho.slice(antes.length);
    v = caminho.split('/')[0];
  }
  v = v.replace(/^@/, '');
  if (rede.minusculo) v = v.toLowerCase();
  if (!new RegExp(rede.padrao).test(v)) return { erro: rede.mensagem || `Conta do ${rede.nome} fora do formato.` };
  return { valor: v, link: rede.url_modelo.replace('{id}', v), rotulo: rede.prefixo === '@' ? '@' + v : rede.prefixo + v };
}

/* ---------- slug ---------- */
export function normSlug(entrada, reservadas = []) {
  const v = String(entrada ?? '').trim().toLowerCase();
  if (!/^[a-z0-9-]{3,40}$/.test(v)) return { erro: 'Use de 3 a 40 letras sem acento, números ou hífen.' };
  if (/^-|-$|--/.test(v)) return { erro: 'O hífen fica só entre palavras.' };
  if (reservadas.includes(v)) return { erro: 'Este endereço é reservado. Escolha outro.' };
  return { valor: v, rotulo: v };
}
// Slug sugerido a partir do nome: "Paula Souza" vira "paula-souza".
export const slugDoNome = (nome) => semAcento(nome).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
