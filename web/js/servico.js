/* web/js/servico.js
   Service worker visto da página: registro, aviso de versão nova, desligamento e o que sai do aparelho ao sair da conta.
   O registro mora no HTML de app.html e entrar.html (registrarServico): o PWABuilder procura o texto dele ali.
   Qualquer falha aqui só escreve um aviso no console: o site funciona igual sem o service worker. */
import { avisoFixo } from './componentes/aviso.js';
import { CHAVE_ACESSO, CHAVE_ORIGEM } from './config.js';

const MEIA_HORA = 30 * 60 * 1000;
let fixo = null;

function haVersaoNova(aoAtualizar) {
  fixo?.fechar();
  fixo = avisoFixo('Há uma versão nova.', { rotulo: 'Atualizar agora', aoClicar: aoAtualizar });
}

function vigiar(reg) {
  const sw = navigator.serviceWorker;
  let pediu = false;
  let tinha = !!sw.controller; // a primeira instalação não é versão nova
  const avisar = () => haVersaoNova(() => {
    pediu = true;
    if (reg.waiting) reg.waiting.postMessage('atualizar'); else location.reload();
  });
  const seguir = (novo) => novo?.addEventListener('statechange', () => { if (novo.state === 'installed' && sw.controller) avisar(); });
  if (reg.waiting && sw.controller) avisar();
  seguir(reg.installing);
  reg.addEventListener('updatefound', () => seguir(reg.installing));
  sw.addEventListener('controllerchange', () => {
    if (pediu) { location.reload(); return; }
    // outra aba atualizou: esta não recarrega sozinha, para não perder um formulário aberto
    if (tinha) haVersaoNova(() => location.reload());
    tinha = true;
  });
  // o aplicativo instalado passa dias aberto: confere ao voltar para a tela
  let ultima = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - ultima < MEIA_HORA) return;
    ultima = Date.now();
    reg.update().catch(() => {});
  });
}

async function desligar() {
  for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  for (const nome of await caches.keys()) if (nome.startsWith('multiplica-')) await caches.delete(nome);
}

async function ligar() {
  try {
    const { service_worker: chave } = await (await fetch('/app/versao.json', { cache: 'no-store' })).json();
    if (chave === 'desligado') { await desligar(); return; }
    // página sem a função (publicação anterior de volta no ar): segue com o registro que já existe
    vigiar(await (globalThis.registrarServico?.() ?? navigator.serviceWorker.getRegistration('/app/')));
  } catch (e) { console.warn('multiplica: sem service worker.', e?.message); }
}

// depois da página pronta, para não disputar a rede com o primeiro carregamento
export function ligarServico() {
  if (!('serviceWorker' in navigator)) return;
  const depois = () => setTimeout(ligar, 1000);
  if (document.readyState === 'complete') depois(); else addEventListener('load', depois, { once: true });
}

// Sair da conta: a sessão sai por dados.js; aqui saem o acesso escolhido e a malha dos estados que a pessoa abriu.
// Ficam o tema e o modo, que são do aparelho e não da pessoa.
export async function limparAparelho() {
  for (const chave of [CHAVE_ACESSO, CHAVE_ORIGEM]) sessionStorage.removeItem(chave);
  try { await globalThis.caches?.delete('multiplica-malha'); } catch { /* navegador sem Cache Storage */ }
}
