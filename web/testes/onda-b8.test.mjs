// web/testes/onda-b8.test.mjs
// Onda B8 sem navegador. 1. Quem trouxe quem no modo exemplo: a árvore inteira de cada perfil, ramo a ramo, comparada com a
// conta refeita aqui sobre as linhas cruas de base.json, com 2 pessoas que saíram da rede. 2. "Quem trouxe" em 1 regra só.
// 3. A faixa de filtros é 1 componente. Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const memoria = new Map();
globalThis.sessionStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
const cru = (f) => JSON.parse(readFileSync(new URL(`../exemplo/${f}.json`, import.meta.url), 'utf8'));
const BASE = cru('base'), todas = BASE.pessoas.filter((p) => p.campanha_id === 'c-renata'), porId = new Map(todas.map((p) => [p.id, p]));
const acima = (p) => { const l = []; for (let q = porId.get(p.indicado_por); q; q = porId.get(q.indicado_por)) l.push(q.id); return l; };
const cidades = new Set(BASE.regioes.find((r) => r.id === 'r-campinas').municipios), abaixo = (id) => todas.filter((p) => acima(p).includes(id)).length;
const LIDER = BASE.membros.find((m) => m.conta === 'lideranca@exemplo.com.br' && m.campanha_id === 'c-renata');
const maior = (l) => l.sort((a, b) => abaixo(b.id) - abaixo(a.id))[0];
const sairam = [maior(todas.filter((p) => acima(p).includes(LIDER.pessoa_id))), maior(todas.filter((p) => acima(p).length > 1 && !acima(p).includes(LIDER.pessoa_id) && p.id !== LIDER.pessoa_id && cidades.has(p.municipio_cod)))];
for (const p of sairam) p.removido_em = '2026-12-01T10:00:00-03:00';
globalThis.fetch = async (url) => ({ ok: true, json: async () => (String(url).endsWith('/base.json') ? structuredClone(BASE) : JSON.parse(readFileSync(new URL(url), 'utf8'))) });
const { chamar } = await import('../js/exemplo/servidor.js');
const { quemTrouxe } = await import('../js/regras.js');
const { PESSOAS, LIDERANCAS } = await import('../js/telas/planilha-pessoas.js');

const PERFIS = [['preso à região', 'm-reg', 'exemplo:regiao@exemplo.com.br', (p) => cidades.has(p.municipio_cod)],
  ['Liderança', LIDER.id, 'exemplo:lideranca@exemplo.com.br', (p) => acima(p).includes(LIDER.pessoa_id)], ['Acesso total', 'm-total-c1', 'exemplo:total@exemplo.com.br', () => true]];
const soma = (l) => l.reduce((s, d) => s + d.rede + (d.combina ? 1 : 0), 0);

for (const [nome, acesso, token, naArea] of PERFIS) {
  for (const [f, vale] of [[{}, () => true], [{ situacao: 'pendente' }, (p) => p.situacao === 'pendente']]) {
    const proprio = acesso === 'm-reg' ? 'c-renata-2' : LIDER.pessoa_id; // o próprio cadastro o acesso vê, mesmo fora da área
    test(`exemplo, ${nome}, ${JSON.stringify(f)}: cada pessoa da área aparece 1 vez na árvore, e os ramos somam a Lista`, async () => {
      const c = (fn, x) => chamar(fn, { p_acesso: acesso, ...x }, token);
      const certas = todas.filter((p) => !p.removido_em && p.papel !== 'candidato' && naArea(p) && vale(p)).map((p) => p.id).sort(), vistas = [];
      let deFora = 0, saiu = 0;
      const abrir = async (p_pessoa) => {
        const r = await c('rede_abrir', { p_pessoa, p_filtro: f, p_raizes: true }), g = await c('rede_de_fora', { p_pessoa, p_filtro: f });
        assert.deepEqual([g.total, soma(g.linhas), g.linhas.length], [r.fora, r.fora, g.ramos], 'o grupo é o que falta');
        assert.equal(soma(r.diretas) + g.total, r.total, 'ramos e grupo somam o total');
        for (const d of g.linhas) { const pai = porId.get(porId.get(d.id).indicado_por); assert.equal(d.indicado_por, naArea(pai) || pai.id === proprio ? pai.id : undefined, 'só diz quem trouxe quando está à vista'); if (pai.removido_em && naArea(pai)) saiu++; else deFora++; }
        for (const d of [...r.diretas, ...g.linhas]) { if (d.combina) vistas.push(d.id); if (d.rede) await abrir(d.id); }
        return r.total;
      };
      assert.equal(await abrir(null), certas.length);
      assert.deepEqual(vistas.sort(), certas, 'cada pessoa 1 vez');
      assert.equal((await c('pessoas_listar', { p_filtro: f })).total, certas.length, 'a Lista');
      assert.ok(nome === 'preso à região' ? deFora > 0 : saiu > 0 && !deFora, `${deFora} por pessoa de fora, ${saiu} por quem saiu`);
    });
  }
}

test('quem trouxe: o nome; quem está fora da área, pelo termo único; e nada para quem está no topo ou para quem o perfil não vê o nome', () => {
  const FORA = 'Pessoa de fora da sua área';
  for (const [p, certo] of [[{ indicado_por: 'x', indicado_por_nome: 'Ana', nivel: 2 }, 'Ana'], [{ nivel: 2 }, FORA], [{ nivel: 0 }, ''], [{ indicado_por: 'x', nivel: 2 }, ''], [{}, '']]) assert.equal(quemTrouxe(p), certo, JSON.stringify(p));
  for (const cols of [PESSOAS, LIDERANCAS]) assert.equal(cols.find((c) => c.nome === 'Quem trouxe').valor({ nivel: 3 }), FORA);
});

test('a faixa de filtros é 1 componente: nenhuma tela escreve a própria', () => {
  const js = new URL('../js/', import.meta.url), donos = [];
  for (const f of readdirSync(js, { recursive: true }).filter((x) => x.endsWith('.js'))) if (/class="(rede-filtros|faixa|ligados)"/.test(readFileSync(new URL(f.replaceAll('\\', '/'), js), 'utf8'))) donos.push(f.replaceAll('\\', '/'));
  assert.deepEqual(donos, ['componentes/faixa-filtros.js']);
});
