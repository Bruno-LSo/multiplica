/* integracao/pilha.mjs
   A pilha local: Postgres 17, PostgREST, a porta (porta.mjs) e a web servida pelo wrangler dev com a CSP.
   Tudo em 127.0.0.1, em portas próprias, com os arquivos numa pasta fora do repositório (PASTA).
   A web do teste é uma cópia com o endereço do banco trocado: o pacote publicado (publicacao/pacote) nunca é tocado.
   subir() para se a porta já tiver dono. derrubar() só encerra os processos que este script abriu. */
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { freemem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirPorta } from './porta.mjs';
import { escoar, LIGAR, NET_MINIMO, resendFalso } from '../banco/testes/correio.mjs';
import { SUPABASE_CHAVE_PUBLICA, SUPABASE_URL } from '../web/js/config.js';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA = process.env.MULTIPLICA_INTEGRACAO || join(process.env.LOCALAPPDATA || '/tmp', 'multiplica-integracao');
const PG = process.env.MULTIPLICA_PG || 'C:/Program Files/PostgreSQL/17/bin';
export const PORTAS = { pg: 5479, pgrst: 8793, porta: 8791, web: 8790, correio: 8794 };
export const BANCO = `http://127.0.0.1:${PORTAS.porta}`;
export const WEB = `http://127.0.0.1:${PORTAS.web}`;
const DADOS = join(PASTA, 'pg');
export const exe = (nome) => join(PG, process.platform === 'win32' ? `${nome}.exe` : nome);
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const ocupada = (porta) => new Promise((ok) => { const s = connect(porta, '127.0.0.1', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); });

function rodar(programa, args, opcoes = {}) {
  const r = spawnSync(programa, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...opcoes });
  if (r.status !== 0) throw new Error(`${programa} ${args.slice(0, 6).join(' ')}: ${r.error?.message || r.stderr || r.stdout}`.slice(0, 1500));
  return r.stdout;
}
export const psql = (banco, args, papel = 'postgres') => rodar(exe('psql'), ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', PORTAS.pg, '-U', papel, '-d', banco, ...args], { env: { ...process.env, PGCLIENTENCODING: 'UTF8' } });

export const migracoes = () => readdirSync(join(RAIZ, 'banco/migracoes')).filter((f) => f.endsWith('.sql')).sort();

// a memória que falta derruba o notebook inteiro: espera em vez de subir
async function esperarMemoria() {
  for (let i = 0; freemem() < 3e9; i++) {
    if (i === 20) throw new Error('Menos de 3 GB de memória livre por 5 minutos. Feche algum programa e rode de novo.');
    console.log(`memória livre: ${(freemem() / 1e9).toFixed(1).replace('.', ',')} GB. Espero 15 segundos.`);
    await espera(15000);
  }
}

export async function subirPostgres() {
  if (!existsSync(join(DADOS, 'PG_VERSION'))) {
    rodar(exe('initdb'), ['-D', DADOS, '-U', 'supabase_admin', '-A', 'trust', '-E', 'UTF8', '--locale-provider=builtin', '--locale=C', '--builtin-locale=C.UTF-8', '--no-sync']);
    writeFileSync(join(DADOS, 'postgresql.auto.conf'), `listen_addresses = '127.0.0.1'\nport = ${PORTAS.pg}\ntimezone = 'UTC'\nshared_buffers = '224MB'\nwork_mem = '2184kB'\nmax_connections = 60\nfsync = off\n`);
  }
  // pg_ctl guarda a saída aberta no Windows: sem herdar os canais, para não prender quem chama
  const r = spawnSync(exe('pg_ctl'), ['-D', DADOS, '-l', join(PASTA, 'pg.log'), '-w', 'start'], { stdio: 'ignore' });
  if (r.status !== 0) throw new Error(`O Postgres local não subiu. Veja ${join(PASTA, 'pg.log')}`);
}

// banco novo com as n primeiras migrações e as 4 cargas; sem dados de exemplo
export function criarBanco(n) {
  const nome = `multiplica_${n}`;
  psql('template1', ['-c', `drop database if exists ${nome} with (force)`, '-c', `create database ${nome}`], 'supabase_admin');
  psql(nome, ['-1', '-f', join(RAIZ, 'integracao/base.sql')], 'supabase_admin');
  psql(nome, ['-c', `alter database ${nome} owner to postgres`], 'supabase_admin');
  const lista = migracoes();
  if (n > lista.length) throw new Error(`O repositório tem ${lista.length} migrações, não ${n}.`);
  const cargas = readdirSync(join(RAIZ, 'banco/cargas')).filter((f) => f.endsWith('.sql')).sort();
  psql(nome, [...lista.slice(0, n).map((f) => join(RAIZ, 'banco/migracoes', f)), ...cargas.map((f) => join(RAIZ, 'banco/cargas', f))].flatMap((f) => ['-f', f]));
  return { nome, ultima: lista[n - 1] };
}

// Linhas de uma consulta, com o nome da coluna. A conta é a do dono do servidor local: só o correio de prova usa.
function linhas(banco, consulta) {
  const [cab, ...resto] = psql(banco, ['-A', '-P', 'footer=off', '-F', '\x1f', '-R', '\x1e', '-c', consulta], 'supabase_admin').replace(/\r?\n$/, '').split('\x1e');
  return resto.map((l) => Object.fromEntries(l.split('\x1f').map((v, i) => [cab.split('\x1f')[i], v])));
}

// O correio de prova no lugar do pg_net e do Resend. Banco antes do envio de e-mail: nada muda.
async function ligarCorreio(banco) {
  if (linhas(banco, "select to_regclass('multiplica.email_parametro') as t")[0].t === '') return null;
  psql(banco, ['-c', NET_MINIMO]);
  psql(banco, ['-c', LIGAR(PORTAS.correio)], 'supabase_admin');
  const correio = await resendFalso(PORTAS.correio);
  correio.antes = async () => { await escoar(async (c) => linhas(banco, c)); psql(banco, ['-c', 'select multiplica.email_conferir()']); };
  return correio;
}

// cópia da web com o endereço do banco local, montada pelo montar.mjs de verdade: Worker, rotas, CSP e service worker iguais
export function montarSite(site = join(PASTA, 'site'), endereco = BANCO) {
  rmSync(site, { recursive: true, force: true });
  mkdirSync(site, { recursive: true });
  const fora = /[\\/](node_modules|pacote|testes|ferramentas|\.wrangler|__pycache__)$/;
  for (const p of ['web', 'publicacao']) cpSync(join(RAIZ, p), join(site, p), { recursive: true, filter: (de) => !fora.test(de) });
  const config = join(site, 'web/js/config.js');
  const texto = readFileSync(config, 'utf8');
  if (!texto.includes(SUPABASE_URL)) throw new Error('config.js mudou: não achei o endereço do banco para trocar.');
  writeFileSync(config, texto.replaceAll(SUPABASE_URL, endereco));
  rodar(process.execPath, [join(site, 'publicacao/montar.mjs')]);
  return site;
}

export async function subir({ migracoes: n, registro }) {
  const abertos = [];
  const fechar = [];
  const derrubar = () => {
    for (const p of abertos) { if (process.platform === 'win32') spawnSync('taskkill', ['/PID', p.pid, '/T', '/F'], { stdio: 'ignore' }); else p.kill(); }
    for (const f of fechar.reverse()) f();
  };
  try {
    for (const [nome, porta] of Object.entries(PORTAS)) if (await ocupada(porta)) throw new Error(`A porta ${porta} (${nome}) já tem dono. Não encerro processo que não abri.`);
    await esperarMemoria();
    mkdirSync(PASTA, { recursive: true });
    await subirPostgres();
    fechar.push(() => spawnSync(exe('pg_ctl'), ['-D', DADOS, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' }));
    const banco = criarBanco(n);
    const correio = await ligarCorreio(banco.nome);
    if (correio) fechar.push(correio.fechar);
    const conf = join(PASTA, 'postgrest.conf');
    writeFileSync(conf, Object.entries({ 'db-uri': `postgres://authenticator@127.0.0.1:${PORTAS.pg}/${banco.nome}`, 'db-schemas': 'public, multiplica', 'db-anon-role': 'anon', 'db-extra-search-path': 'public, extensions', 'db-max-rows': 1000,
      // só a sonda de permissão pede para desfazer (Prefer: tx=rollback); a web nunca manda esse pedido
      'db-tx-end': 'commit-allow-override', 'server-host': '127.0.0.1', 'server-port': PORTAS.pgrst, 'log-level': 'warn' }).map(([k, v]) => `${k} = ${typeof v === 'number' ? v : `"${v}"`}`).join('\n'));
    const saida = (f) => openSync(join(PASTA, f), 'w');
    const ambiente = { ...process.env, PATH: `${PG}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH}` };
    const abrir = (programa, args, log, cwd) => { const s = saida(log); const p = spawn(programa, args, { cwd, env: ambiente, stdio: ['ignore', s, s], windowsHide: true }); abertos.push(p); return p; };
    // às vezes o PostgREST fica preso ao abrir no Windows: 15 segundos sem escutar, encerra este processo e abre outro
    for (let vez = 1; ; vez++) {
      const pgrst = abrir(join(PASTA, 'bin', process.platform === 'win32' ? 'postgrest.exe' : 'postgrest'), [conf], 'postgrest.log');
      for (let i = 0; i < 30 && !(await ocupada(PORTAS.pgrst)); i++) await espera(500);
      if (await ocupada(PORTAS.pgrst)) break;
      if (vez === 3) throw new Error(`O PostgREST não escutou em 3 tentativas. Veja ${join(PASTA, 'postgrest.log')}`);
      console.log('O PostgREST não escutou em 15 segundos. Abro de novo.');
      abertos.splice(abertos.indexOf(pgrst), 1);
      pgrst.kill();
    }
    const porta = await abrirPorta({ porta: PORTAS.porta, destino: `http://127.0.0.1:${PORTAS.pgrst}`, chave: SUPABASE_CHAVE_PUBLICA, arquivo: registro });
    fechar.push(porta.fechar);
    const site = montarSite();
    abrir(process.execPath, [join(RAIZ, 'publicacao/node_modules/wrangler/bin/wrangler.js'), 'dev', '--config', join(site, 'publicacao/wrangler.jsonc'), '--port', PORTAS.web, '--ip', '127.0.0.1', '--show-interactive-dev-session=false'], 'wrangler.log', join(site, 'publicacao'));
    const responde = async (url, opcoes) => { for (let i = 0; i < 120; i++) { try { const r = await fetch(url, opcoes); if (r.ok) return; } catch { /* ainda subindo */ } await espera(500); } throw new Error(`${url} não respondeu em 60 segundos.`); };
    await responde(`${BANCO}/rest/v1/rpc/listas_cadastro`, { method: 'POST', headers: { apikey: SUPABASE_CHAVE_PUBLICA, 'Content-Type': 'application/json', 'Content-Profile': 'multiplica' }, body: '{}' });
    await responde(`${WEB}/app/entrar.html`);
    return { ...banco, site, derrubar };
  } catch (e) { derrubar(); throw e; }
}
