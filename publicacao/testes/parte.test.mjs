// publicacao/testes/parte.test.mjs
// Onda B23: as partes que só alguns acessos recebem. O Worker só as entrega com o bilhete que o banco confirma; negada, a resposta é, byte por
// byte, a de um endereço que não existe. Nenhum arquivo público as traz nem as cita. Uso: node --test publicacao/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';
import { after } from 'node:test';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CITA_PARTE, dadosSemParte, listar, semParte } from '../montar.mjs';
import { SEGURANCA } from '../cabecalhos.mjs';
import { PARTE } from '../rotas.mjs';
import { montarSite } from '../../integracao/pilha.mjs';
import { ENDERECO_PUBLICO, SUPABASE_CHAVE_PUBLICA, SUPABASE_URL } from '../../web/js/config.js';

// pacote próprio, numa pasta temporária: outros testes montam o de publicacao/pacote ao mesmo tempo
const pasta = mkdtempSync(join(tmpdir(), 'multiplica-parte-'));
after(() => rmSync(pasta, { recursive: true, force: true }));
const site = montarSite(pasta, SUPABASE_URL), PACOTE = join(site, 'publicacao', 'pacote'), arquivos = listar(PACOTE);
const { default: worker } = await import(pathToFileURL(join(site, 'publicacao', 'worker.mjs')));
const ORIGEM = new URL('../../web/js/total/', import.meta.url), PARTES = readdirSync(ORIGEM);
const env = { ASSETS: { fetch: async (u) => { try { return new Response(readFileSync(join(PACOTE, new URL(u).pathname)), { headers: { 'Content-Type': 'text/html; charset=utf-8' } }); } catch { return new Response(null, { status: 404 }); } } } };

const [B, S, S2] = ['a', 'b', 'c'].map((x) => x.repeat(64));
// o banco de mentira: 1 bilhete bom, da sessão S. Guarda o que recebeu
const chamadas = [];
const banco = async (url, o) => { chamadas.push([url, o]); const { p_bilhete, p_sessao } = JSON.parse(o.body); return Response.json(p_bilhete === B && p_sessao === S); };
async function pedir(caminho, { cookie, fetchFn = banco, base = ENDERECO_PUBLICO, ...o } = {}) {
  const antes = globalThis.fetch, erro = console.error;
  globalThis.fetch = fetchFn; console.error = () => {};
  try { return await worker.fetch(new Request(base + caminho, { headers: cookie ? { Cookie: cookie } : {}, ...o }), env); } finally { globalThis.fetch = antes; console.error = erro; }
}
const inteira = async (r) => ({ status: r.status, texto: r.statusText, cabecalhos: [...r.headers].sort(), corpo: await r.text() });
const NAO_EXISTE = await inteira(await pedir('/js/naoexiste.js'));
const BOM = `bilhete=${B}.${S}`;

test('parte: com bilhete válido, cada arquivo sai igual à origem, sem cache e com os cabeçalhos de segurança', async () => {
  assert.equal(PARTES.length, 3);
  for (const f of PARTES) for (const cookie of [BOM, `x=1; ${BOM}; y=2`]) {
    const r = await pedir(PARTE + f, { cookie });
    assert.equal(r.status, 200, f);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match(r.headers.get('content-type'), /^text\/javascript/);
    for (const [k, v] of Object.entries(SEGURANCA)) assert.equal(r.headers.get(k), v, k);
    assert.equal(await r.text(), readFileSync(new URL(f, ORIGEM), 'utf8'));
  }
});
test('parte: a pergunta ao banco leva só a chave pública, o bilhete e a prova', () => {
  const [url, o] = chamadas[0];
  assert.equal(url, `${SUPABASE_URL}/rest/v1/rpc/acesso_conferir`);
  assert.equal(o.headers.apikey, SUPABASE_CHAVE_PUBLICA);
  assert.deepEqual(JSON.parse(o.body), { p_bilhete: B, p_sessao: S });
  assert.ok(!Object.keys(o.headers).some((k) => /sessao|authorization|cookie/i.test(k)) && o.signal);
});

const responde = (corpo, status = 200) => async () => new Response(corpo, { status });
const NEGADAS = [
  ['sem bilhete', {}], ['bilhete vencido', { cookie: BOM, fetchFn: responde('false') }], ['bilhete de outra sessão', { cookie: `bilhete=${B}.${S2}` }], ['bilhete inventado', { cookie: `bilhete=${S}.${S}` }],
  ['bilhete sem a prova', { cookie: `bilhete=${B}` }], ['bilhete malformado', { cookie: 'bilhete=x.y' }], ['bilhete com texto a mais', { cookie: `bilhete=${B}.${S}00` }], ['cookie de outro nome', { cookie: `outrobilhete=${B}.${S}` }],
  ['banco fora do ar', { cookie: BOM, fetchFn: async () => { throw new TypeError('fetch failed'); } }], ['banco lento', { cookie: BOM, fetchFn: async () => { throw new DOMException('tempo', 'TimeoutError'); } }],
  ['banco com erro 500', { cookie: BOM, fetchFn: responde('true', 500) }], ['função que não existe', { cookie: BOM, fetchFn: responde('{"code":"PGRST202"}', 404) }],
  ['resposta que não é JSON', { cookie: BOM, fetchFn: responde('<html>') }], ['resposta "true" em texto', { cookie: BOM, fetchFn: responde('"true"') }], ['outro método', { cookie: BOM, method: 'POST' }],
];
for (const [nome, o] of NEGADAS) {
  test(`parte: ${nome}: a resposta de um endereço que não existe, igual em corpo, código e cabeçalhos`, async () => {
    assert.equal(NAO_EXISTE.status, 404);
    for (const f of PARTES) assert.deepEqual(await inteira(await pedir(PARTE + f, o)), NAO_EXISTE, f);
  });
}
test('parte: com bilhete válido, só o nome exato entrega; o endereço antigo e os disfarces respondem 404', async () => {
  for (const c of [PARTE, `${PARTE}naoexiste.js`, `${PARTE}constructor`, `${PARTE}__proto__`, `${PARTE}partes.js/`, '/js//parte/partes.js', '/js/%70arte/partes.js', '/js/parte%2Fpartes.js', '/JS/parte/partes.js',
    ...PARTES.map((f) => `/js/total/${f}`), ...PARTES.map((f) => `/js/%74otal/${f}`), '/parte.gerado.mjs', '/worker.mjs']) assert.deepEqual(await inteira(await pedir(c, { cookie: BOM })), NAO_EXISTE, c);
});
test('parte: cada import das partes alcança uma parte ou um módulo público', () => {
  for (const f of PARTES) for (const [, de] of readFileSync(new URL(f, ORIGEM), 'utf8').matchAll(/(?:from |import\()'(\.[^']+)'/g)) {
    const alvo = posix.join(PARTE, de);
    assert.ok(arquivos.includes(alvo) || (alvo.startsWith(PARTE) && PARTES.includes(alvo.slice(PARTE.length))), `${f}: ${de}`);
  }
});
test('parte: os endereços que o banco diz são os que o Worker atende, todos', () => {
  const sql = readFileSync(new URL('../../banco/migracoes/202701090900_codigo_com_bilhete.sql', import.meta.url), 'utf8');
  const ditos = [...sql.matchAll(/'(\/js\/[^']+)'/g)].map(([, x]) => x);
  assert.deepEqual(ditos.sort(), PARTES.map((f) => PARTE + f).sort());
  assert.ok(sql.includes(`'modulo', '${PARTE}partes.js'`));
});

/* ---------- nenhum arquivo público traz nem cita as partes ---------- */
test('pacote: as partes não são arquivo, e nenhum texto público as cita, nem em comentário', () => {
  assert.deepEqual(arquivos.filter((f) => /total|parte/i.test(f)), []);
  const textos = arquivos.filter((f) => /\.(js|mjs|css|html|json|txt|svg|webmanifest)$|_headers$/.test(f));
  assert.ok(textos.length > 120);
  // os 2 nomes de função e a pasta também não aparecem; o da função que a web chama, sim, e é neutro
  assert.deepEqual(textos.filter((f) => { const t = readFileSync(join(PACOTE, f), 'utf8'); return CITA_PARTE.test(t.replace(/tesoura\b/gi, '')) || t.includes('acesso_conferir') || t.includes('partes.js'); }), []);
});
test('pacote: o que procura enxerga: os arquivos de origem são acusados', () => {
  for (const f of ['js/total/partes.js', 'js/total/gastos.js', 'js/exemplo/gestao.js', 'exemplo/gestao.json', 'exemplo/base.json']) assert.match(readFileSync(new URL(`../../web/${f}`, import.meta.url), 'utf8'), CITA_PARTE, f);
});
test('exemplo publicado: as marcas saem em par e o resto fica igual', () => {
  assert.equal(semParte("a\n// @parte {\nb\n// @parte }\nc // @parte\n  // @publico d\ne\n"), 'a\n  d\ne\n');
  for (const f of ['gestao.js', 'servidor.js']) { const t = readFileSync(new URL(`../../web/js/exemplo/${f}`, import.meta.url), 'utf8'); assert.equal(t.split('// @parte {').length, t.split('// @parte }').length, f); }
  const d = JSON.parse(dadosSemParte('{"perfis":[{"id":"1","nome":"Financeiro","financeiro":true},{"id":"2","nome":"X","destinos":["a","gastos"]}],"membros":[{"perfil_id":"1"},{"perfil_id":"2"}],"gastos":[1],"auditoria":[{"alvo_tipo":"gasto"},{"alvo_tipo":"link"}]}'));
  assert.deepEqual(d, { perfis: [{ id: '2', nome: 'X', destinos: ['a'] }], membros: [{ perfil_id: '2' }], auditoria: [{ alvo_tipo: 'link' }] });
});
test('exemplo publicado: toda leitura de cada conta de teste responde, e nenhuma resposta cita as partes', async () => {
  // o servidor de exemplo da cópia publicada, sem navegador
  const guarda = new Map();
  globalThis.sessionStorage ??= { getItem: (k) => guarda.get(k) ?? null, setItem: (k, v) => guarda.set(k, String(v)), removeItem: (k) => guarda.delete(k) };
  const buscar = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync(join(PACOTE, String(u).replace(/^.*?\/(exemplo|dados)\//, '$1/'))));
  try {
    const js = (f) => import(pathToFileURL(join(PACOTE, 'js', f)));
    const { chamar, partes } = await js('exemplo/servidor.js'), { PARAMS } = await js('dados.js'), { LEITURAS } = await js('gravacao.js');
    await assert.rejects(partes());
    let respostas = 0; const falhas = [], citam = [];
    for (const c of JSON.parse(readFileSync(join(PACOTE, 'exemplo', 'base.json'), 'utf8')).contas) {
      const token = `exemplo:${c.email}`, acessos = await chamar('meus_acessos', {}, token);
      assert.ok(!acessos.some((a) => 'mais' in a), c.email);
      const ler = async (nome, args) => { try { const t = JSON.stringify(await chamar(nome, args, token)); respostas++; if (CITA_PARTE.test(t)) citam.push(`${c.email} ${nome}`); } catch (e) { if (!e.codigo) falhas.push(`${c.email} ${nome}: ${e.message}`); if (CITA_PARTE.test(`${e.codigo} ${e.message}`)) citam.push(`${c.email} ${nome}: ${e.message}`); } };
      for (const nome of LEITURAS) if (!PARAMS[nome].includes('p_acesso') && PARAMS[nome].length === 0 && nome !== 'listas_cadastro') await ler(nome, {});
      for (const nome of ['plataforma_historico', 'plataforma_acessos', 'plataforma_emails']) await ler(nome, {});
      for (const { acesso } of acessos) {
        for (const nome of LEITURAS) if (PARAMS[nome][0] === 'p_acesso' && nome !== 'acesso_abrir') await ler(nome, { p_acesso: acesso });
        for (const q of ['numeros', 'links', 'perfis', 'equipe', 'historico', 'metas', 'nada', 'gastos'.slice(0, 5)]) await ler('planilha', { p_acesso: acesso, p_qual: q });
      }
    }
    assert.deepEqual(falhas, []);
    assert.deepEqual(citam, []);
    assert.ok(respostas > 100, String(respostas));
    console.log(`exemplo publicado: ${respostas} respostas lidas`);
  } finally { globalThis.fetch = buscar; }
});
