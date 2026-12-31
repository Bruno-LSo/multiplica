// web/testes/onda-b24.test.mjs
// Onda B24, sem navegador: as datas de "E-mails enviados" no modo exemplo seguem o relógio do exemplo, e a janela usa o cabeçalho de filtros das listas.
// O que a tela mostra fica em navegador.py (teste_emails_enviados e teste_sobras).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const loja = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.location = { origin: 'https://multipliqueai.com.br', search: '' };
globalThis.sessionStorage = loja();
globalThis.localStorage = loja();
globalThis.fetch = async (u) => new Response(readFileSync(fileURLToPath(u)));
const { chamar } = await import('../js/exemplo/servidor.js');
const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const emails = (p_pagina) => chamar('plataforma_emails', { p_filtro: {}, p_pagina }, 'exemplo:plataforma@exemplo.com.br');

test('exemplo: as datas dos e-mails partem do relógio do exemplo, e não do dia de hoje', async () => {
  const agora = new Date(JSON.parse(ler('exemplo/base.json')).agora).getTime(), hora = 36e5;
  const [a, b] = [await emails(1), await emails(2)], quando = [...a.linhas, ...b.linhas].map((x) => new Date(x.quando).getTime());
  assert.deepEqual(quando, Array.from({ length: 64 }, (_, i) => agora - (i * 5 + 0.2) * hora));
  assert.equal(a.pedidos_24h, 5);
});

test('exemplo: com o relógio do aparelho em outro ano, as datas são as mesmas', async () => {
  const antes = (await emails(1)).linhas.map((x) => x.quando), real = Date.now;
  Date.now = () => real() + 400 * 864e5;
  try { assert.deepEqual((await emails(1)).linhas.map((x) => x.quando), antes); } finally { Date.now = real; }
});

test('e-mails enviados: os filtros são os do Painel, e a janela não tem faixa própria', () => {
  const t = ler('js/telas/emails-enviados.js');
  assert.match(t, /Painel\(\{\s*ctx: \{\}, emJanela: true/);
  assert.doesNotMatch(t, /\bLista\(|Mais filtros|filtros: \[/);
});
