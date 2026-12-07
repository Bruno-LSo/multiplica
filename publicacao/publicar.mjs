/* publicacao/publicar.mjs
   Publica a web da Multiplica no Worker "multiplica" da Cloudflare.
   Sem --publicar: ensaio. Confere a árvore, roda os testes, monta o pacote e roda "wrangler deploy --dry-run".
   Com --publicar: exige árvore limpa na main e as variáveis CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID,
   publica e imprime a versão publicada e a anterior.
   Uso, na raiz do repositório: node publicacao/publicar.mjs [--publicar] */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { montar } from './montar.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const WRANGLER = join(AQUI, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const PUBLICAR = process.argv.includes('--publicar');

function rodar(comando, args, { cwd = RAIZ, mostrar = true } = {}) {
  const r = spawnSync(comando, args, { cwd, encoding: 'utf8', stdio: mostrar ? 'inherit' : 'pipe' });
  if (r.error) throw r.error;
  return { codigo: r.status, saida: (r.stdout || '').trim() };
}
const git = (...args) => rodar('git', args, { mostrar: false }).saida;
const wrangler = (args, mostrar = true) => rodar(process.execPath, [WRANGLER, ...args], { cwd: AQUI, mostrar });
function parar(texto) { console.error(`\nParou: ${texto}`); process.exit(1); }
function passo(texto) { console.log(`\n== ${texto}`); }

// Versões no ar: a mais nova primeiro. Lê da API (só leitura).
function versoesNoAr() {
  const r = wrangler(['deployments', 'list', '--json'], false);
  if (r.codigo !== 0) return null;
  try {
    const lista = JSON.parse(r.saida);
    return lista.map((d) => ({ quando: d.created_on, versao: d.versions?.[0]?.version_id, mensagem: d.annotations?.['workers/message'] || '' }))
      .sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
  } catch { return null; }
}

passo(`Modo: ${PUBLICAR ? 'PUBLICAR' : 'ensaio (nada vai ao ar)'}`);

passo('Árvore do git');
const ramo = git('rev-parse', '--abbrev-ref', 'HEAD');
const sujos = git('status', '--porcelain');
const commit = git('rev-parse', '--short', 'HEAD');
console.log(`ramo ${ramo}, commit ${commit}, ${sujos ? 'com mudança sem commit' : 'limpa'}`);
if (PUBLICAR && ramo !== 'main') parar('publique só a partir da main.');
if (PUBLICAR && sujos) parar('há mudança sem commit:\n' + sujos);
if (!PUBLICAR && (ramo !== 'main' || sujos)) console.log('Aviso: no ensaio isso passa; com --publicar, para aqui.');

passo('Testes: node --test web/testes/ publicacao/testes/');
if (rodar(process.execPath, ['--test', 'web/testes/', 'publicacao/testes/']).codigo !== 0) parar('teste falhou.');

passo('Pacote');
montar();

if (!PUBLICAR) {
  passo('Ensaio: wrangler deploy --dry-run');
  const r = wrangler(['deploy', '--dry-run', '--outdir', '.wrangler/ensaio']);
  if (r.codigo !== 0) parar('o ensaio falhou.');
  console.log('\nEnsaio concluído. Para publicar: node publicacao/publicar.mjs --publicar');
  process.exit(0);
}

passo('Credenciais');
for (const v of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) if (!process.env[v]) parar(`defina a variável de ambiente ${v}.`);

const antes = versoesNoAr();
passo('Publicação');
if (wrangler(['deploy', '--message', `main ${commit}`]).codigo !== 0) parar('a publicação falhou. A versão anterior continua no ar.');

const depois = versoesNoAr();
passo('Versões');
if (!depois) {
  console.log('Não foi possível ler as versões. Rode: npx wrangler deployments list (na pasta publicacao).');
} else {
  console.log(`no ar:    ${depois[0]?.versao}  ${depois[0]?.quando}  ${depois[0]?.mensagem}`);
  console.log(`anterior: ${depois[1]?.versao || (antes?.[0]?.versao ?? 'nenhuma')}  ${depois[1]?.quando || ''}  ${depois[1]?.mensagem || ''}`);
  console.log('Para voltar à anterior: npx wrangler rollback (na pasta publicacao).');
}
