/* web/js/a-mais.js
   As partes que só alguns acessos têm. O código delas não é arquivo público: o servidor só o entrega com um bilhete do banco,
   que vale 60 segundos e só com a prova desta sessão. O banco diz o endereço; aqui ninguém o conhece.
   O bilhete e a prova vão num cookie preso à pasta do código, que o navegador apaga em 60 segundos: assim ele vale também
   para os arquivos que o primeiro importa. O token da sessão não sai para o servidor do site.
   No modo exemplo não há bilhete: o servidor de exemplo entrega as partes, e a cópia publicada dele não as tem. */
import dados, { sessao } from './dados.js';
import { MODO } from './config.js';

const RENOVA_MS = 45000;
let acesso = null, modulo = null, junto = [], pedido = 0;
const resumo = async (texto) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))].map((b) => b.toString(16).padStart(2, '0')).join('');

// antes de pedir mais um arquivo das partes: o bilhete velho é trocado por um novo
export async function renovarBilhete() {
  if (MODO === 'exemplo' || Date.now() - pedido < RENOVA_MS) return;
  const agora = Date.now(), prova = resumo(sessao.ler()).then((r) => resumo(`bilhete|${r}`));
  // pedir outro bilhete não repete gravação: a conexão que cai ganha mais 1 tentativa
  const pedir = () => dados.acesso_abrir(acesso), r = await pedir().catch((e) => { if (e.codigo !== 'rede') throw e; return pedir(); });
  document.cookie = `bilhete=${r.bilhete}.${await prova}; Path=${r.modulo.slice(0, r.modulo.lastIndexOf('/') + 1)}; Max-Age=60; SameSite=Strict${location.protocol === 'https:' ? '; Secure' : ''}`;
  modulo = r.modulo;
  junto = r.junto || [];
  pedido = agora;
}
// ao sair, o cookie não espera os 60 segundos
export function esquecerBilhete() {
  if (modulo) document.cookie = `bilhete=; Path=${modulo.slice(0, modulo.lastIndexOf('/') + 1)}; Max-Age=0; SameSite=Strict`;
}
export async function abrirPartes(id) {
  if (MODO === 'exemplo') return (await import('./exemplo/servidor.js')).partes();
  acesso = id;
  await renovarBilhete();
  // todos ao mesmo tempo: cada um espera a conferência do bilhete, e em fila as esperas somariam
  document.head.append(...junto.map((href) => Object.assign(document.createElement('link'), { rel: 'modulepreload', href })));
  return import(modulo);
}
