/* publicacao/montar.mjs
   Monta o pacote publicado em publicacao/pacote a partir de web/.
   Entra só o que está na lista ENTRA. Testes, ferramentas, LEIA-ME e scripts Python ficam fora.
   Acrescenta: 404.html, erro.html, _headers e, em cada página, o aviso dos módulos que ela usa (modulepreload). / leva à entrada pelo Worker (rotas.mjs, LEVA).
   Tira os comentários do CSS: quem abre a tela baixa só as regras.
   Tira do pacote as partes que só alguns acessos recebem (web/js/total/) e grava em parte.gerado.mjs, que vai dentro do Worker.
   Tira do modo exemplo o que é delas: na cópia publicada, ele não as mostra. Se algum arquivo público ainda as citar, o pacote é recusado.
   Escreve a versão do pacote (resumo do conteúdo) e a lista da casca em sw.js e em app/versao.json.
   Uso: node publicacao/montar.mjs */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { basename, dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESERVADAS } from './rotas.mjs';
import { ROBOS, SCRIPTS_EMBUTIDOS, textoHeaders } from './cabecalhos.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const WEB = join(AQUI, '..', 'web');
export const PACOTE = join(AQUI, 'pacote');

// O que vai ao ar, a partir de web/.
export const ENTRA = ['app', 'convite.html', 'css', 'js', 'dados', 'fontes', 'vendor', 'exemplo', 'imagens', 'manifest.webmanifest', 'sw.js', 'favicon.svg', 'favicon.ico', 'robots.txt'];
// Entra só quando existir: assetlinks.json, que a loja do Android pede (web/LEIA-ME.md, Aplicativo instalável).
export const SE_EXISTIR = ['.well-known'];
// Dentro do que entra, fica fora: documentação, Python e cache do Python.
export const FICA_FORA = (nome) => nome.endsWith('.md') || nome.endsWith('.py') || nome === '__pycache__' || (nome.startsWith('.') && !SE_EXISTIR.includes(nome));

export function listar(pasta, base = pasta) {
  const saida = [];
  for (const nome of readdirSync(pasta)) {
    const p = join(pasta, nome);
    if (statSync(p).isDirectory()) saida.push(...listar(p, base));
    else saida.push('/' + relative(base, p).split(sep).join('/'));
  }
  return saida.sort();
}

// O que o service worker guarda: o que as telas de /app/ usam. Fora: convite, modo exemplo, malha, imagens e licença.
// As partes de alguns acessos nem estão no pacote.
export const daCasca = (arquivos) => arquivos.filter((f) => /^\/(css|js|vendor|fontes)\/|^\/app\/.*\.html$/.test(f) && !/^\/js\/exemplo\/|^\/js\/convite\.js$|\.(txt|md)$/.test(f));

// ---------- as partes que só alguns acessos recebem ----------
export const GERADO = join(AQUI, 'parte.gerado.mjs');
const PASTA_PARTE = join('js', 'total');
// o que nenhum arquivo público pode citar, nem em comentário
export const CITA_PARTE = /gast[oa]s?\b|gasto_|_gasto|financ|pagament|despesa|spce|comprovante|contrato_arq|dinheiro|tesoura?ri|tesourei|presta[cç][aã]o de contas|total\/|@parte|@publico|js\/parte/i;
// modo exemplo: "// @parte" no fim tira a linha; "// @parte {" até "// @parte }" tira o bloco; "// @publico x" vira x
export const semParte = (js) => js.replace(/^\/\/ @parte \{\n[\s\S]*?^\/\/ @parte \}\n/gm, '').replace(/^.*\/\/ @parte\n/gm, '').replace(/\/\/ @publico /g, '');
// os dados do exemplo: saem os registros, a permissão, a tela, o perfil que só tem isso, quem o usa e as linhas do Histórico
export function dadosSemParte(texto) {
  const d = JSON.parse(texto, (k, v) => (k === 'financeiro' || k === 'gastos' ? undefined : Array.isArray(v) ? v.filter((x) => x !== 'gastos' && !CITA_PARTE.test(x?.alvo_tipo ?? '')) : v));
  const fora = (d.perfis || []).filter((p) => CITA_PARTE.test(p.nome)).map((p) => p.id);
  if (fora.length) { d.perfis = d.perfis.filter((p) => !fora.includes(p.id)); d.membros = d.membros.filter((m) => !fora.includes(m.perfil_id)); }
  return JSON.stringify(d);
}
// grava de uma vez, e só quando muda: os testes rodam em paralelo e outro processo pode estar lendo
function gravarPartes() {
  const partes = Object.fromEntries(readdirSync(join(WEB, PASTA_PARTE)).sort().map((f) => [f, readFileSync(join(WEB, PASTA_PARTE, f), 'utf8')]));
  const texto = `// Gerado por publicacao/montar.mjs. Não edite à mão.\nexport default ${JSON.stringify(partes, null, 1)};\n`;
  if (existsSync(GERADO) && readFileSync(GERADO, 'utf8') === texto) return texto;
  writeFileSync(`${GERADO}.${process.pid}`, texto);
  renameSync(`${GERADO}.${process.pid}`, GERADO);
  return texto;
}

// Versão = resumo de todo o conteúdo do pacote e das partes que vão no Worker. Pacote igual, versão igual: publicar de novo sem mudança não avisa ninguém.
function carimbar(arquivos, partes) {
  const resumo = createHash('sha256').update(partes);
  for (const f of arquivos) resumo.update(f).update(readFileSync(join(PACOTE, f)));
  const versao = resumo.digest('hex').slice(0, 12);
  const trocar = (arquivo, pares) => {
    let texto = readFileSync(join(PACOTE, arquivo), 'utf8');
    for (const [de, para] of pares) {
      if (!de.test(texto)) throw new Error(`Pacote recusado:\n${arquivo}: não achei ${de} para escrever a versão.`);
      texto = texto.replace(de, () => para);
    }
    writeFileSync(join(PACOTE, arquivo), texto);
  };
  trocar('sw.js', [[/^const VERSAO = .*$/m, `const VERSAO = '${versao}';`], [/^const CASCA = .*$/m, `const CASCA = ${JSON.stringify(daCasca(arquivos))};`]]);
  trocar('app/versao.json', [[/"versao": "[^"]*"/, `"versao": "${versao}"`]]);
  return versao;
}

// Módulos que uma página usa ao abrir, seguindo os import fixos. import() fica fora: é o que só carrega quando precisa.
export function modulosDe(entrada, ler) {
  const vistos = new Set();
  const seguir = (arquivo) => {
    if (vistos.has(arquivo)) return;
    vistos.add(arquivo);
    for (const m of ler(arquivo).matchAll(/^(?:import|export)\s(?:[^;'"]*?\sfrom\s*)?'(\.[^']+)'/gm)) seguir(posix.join(posix.dirname(arquivo), m[1]));
  };
  seguir(entrada);
  return [...vistos];
}

// Sem o aviso, o navegador descobre os módulos um nível por vez, com 1 ida e volta em cada nível. Com ele, pede todos de uma vez.
function avisarModulos(paginas) {
  const ler = (f) => readFileSync(join(PACOTE, f), 'utf8');
  for (const f of paginas) {
    const texto = ler(f);
    const script = texto.match(/^<script type="module" src="([^"]+)"><\/script>$/m);
    if (!script) continue;
    const avisos = modulosDe(posix.join('/', script[1]), ler).slice(1).map((m) => `<link rel="modulepreload" href="${m}">`);
    writeFileSync(join(PACOTE, f), texto.replace(script[0], () => [script[0], ...avisos].join('\n')));
  }
}

// CSS sem comentário e sem linha vazia. Texto entre aspas fica como está.
export const semComentarios = (css) => css.replace(/("[^"\n]*"|'[^'\n]*')|\/\*[\s\S]*?\*\//g, (_, texto) => texto ?? '').replace(/^\s*\n/gm, '');

const hashDe = (texto) => 'sha256-' + createHash('sha256').update(texto).digest('base64');
export function scriptsEmbutidos(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => hashDe(m[1]));
}

export function montar({ silencioso = false } = {}) {
  // esvazia sem apagar a pasta: o wrangler dev segura a pasta aberta
  mkdirSync(PACOTE, { recursive: true });
  for (const nome of readdirSync(PACOTE)) rmSync(join(PACOTE, nome), { recursive: true, force: true });
  for (const item of [...ENTRA, ...SE_EXISTIR.filter((x) => existsSync(join(WEB, x)))]) {
    cpSync(join(WEB, item), join(PACOTE, item), { recursive: true, filter: (origem) => !FICA_FORA(basename(origem)) && !origem.endsWith(PASTA_PARTE) });
  }
  copyFileSync(join(AQUI, 'paginas', '404.html'), join(PACOTE, '404.html'));
  copyFileSync(join(AQUI, 'paginas', 'erro.html'), join(PACOTE, 'erro.html'));
  writeFileSync(join(PACOTE, '_headers'), textoHeaders());

  const arquivos = listar(PACOTE);
  const problemas = [];
  for (const f of arquivos.filter((a) => a.startsWith('/css/'))) writeFileSync(join(PACOTE, f), semComentarios(readFileSync(join(PACOTE, f), 'utf8')));
  const mudar = (padrao, fn) => { for (const f of arquivos.filter((a) => padrao.test(a))) writeFileSync(join(PACOTE, f), fn(readFileSync(join(PACOTE, f), 'utf8'))); };
  mudar(/^\/js\/exemplo\/.*\.js$/, semParte);
  mudar(/^\/exemplo\/(base|gestao)\.json$/, dadosSemParte);
  avisarModulos(arquivos.filter((a) => a.endsWith('.html')));
  const versao = carimbar(arquivos, gravarPartes());
  // Buscador: toda página diz que não entra. CSP: todo script embutido precisa estar liberado pelo hash
  for (const f of arquivos.filter((a) => a.endsWith('.html'))) {
    const texto = readFileSync(join(PACOTE, f), 'utf8');
    if (!texto.includes(`<meta name="robots" content="${ROBOS}">`)) problemas.push(`${f}: sem a meta robots "${ROBOS}".`);
    for (const h of scriptsEmbutidos(texto)) {
      if (!SCRIPTS_EMBUTIDOS[h]) problemas.push(`${f}: script embutido sem hash na CSP (${h}). Atualize SCRIPTS_EMBUTIDOS em cabecalhos.mjs.`);
    }
  }
  // Rota: todo nome da raiz precisa ser palavra reservada, para nenhum slug cair num arquivo
  for (const nome of readdirSync(PACOTE)) {
    const trecho = nome.replace(/\.[a-z]+$/, '');
    if (nome !== '_headers' && !SE_EXISTIR.includes(nome) && !RESERVADAS.has(trecho)) problemas.push(`/${nome}: "${trecho}" não está nas palavras reservadas (rotas.mjs).`);
  }
  // Nenhum arquivo público cita as partes que só alguns acessos recebem
  for (const f of arquivos.filter((a) => /\.(js|mjs|css|html|json|txt|svg|webmanifest)$|^\/_headers$/.test(a) && !a.startsWith('/dados/'))) {
    const achado = CITA_PARTE.exec(readFileSync(join(PACOTE, f), 'utf8'));
    if (achado) problemas.push(`${f}: cita "${achado[0]}", que só alguns acessos podem conhecer.`);
  }
  // Nada de teste, ferramenta ou documentação no pacote
  for (const f of arquivos) {
    if (/^\/(testes|ferramentas)\//.test(f) || /\.(md|py)$/.test(f) || f.includes('__pycache__')) problemas.push(`${f}: não devia ir ao ar.`);
  }
  if (problemas.length) {
    throw new Error('Pacote recusado:\n' + problemas.join('\n'));
  }

  const tamanho = (fs) => fs.reduce((s, f) => s + statSync(join(PACOTE, f)).size, 0);
  const resumo = {
    versao,
    arquivos: arquivos.length,
    bytes: tamanho(arquivos),
    exemplo: { arquivos: arquivos.filter((f) => /^\/(exemplo|js\/exemplo)\//.test(f)).length, bytes: tamanho(arquivos.filter((f) => /^\/(exemplo|js\/exemplo)\//.test(f))) },
    maior: arquivos.map((f) => [f, statSync(join(PACOTE, f)).size]).sort((a, b) => b[1] - a[1])[0],
  };
  if (!silencioso) {
    const kb = (n) => (n / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' KB';
    console.log(`Pacote montado em ${PACOTE}, versão ${versao}`);
    console.log(`  ${resumo.arquivos} arquivos, ${kb(resumo.bytes)}; maior: ${resumo.maior[0]} com ${kb(resumo.maior[1])}`);
    console.log(`  modo exemplo: ${resumo.exemplo.arquivos} arquivos, ${kb(resumo.exemplo.bytes)} (só carrega com ?modo=exemplo)`);
  }
  return { arquivos, resumo };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { montar(); } catch (e) { console.error(e.message); process.exit(1); }
}
