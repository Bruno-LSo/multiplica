// web/testes/onda-b25.test.mjs
// Onda B25, sem navegador: o título que abre e fecha sai de 1 lugar só, e o botão de filtros tem 1 nome só nas listas em janela.
// O que a tela mostra fica em navegador.py (teste_busca_uma_janela, teste_filtros_da_lista_em_janela e teste_titulos_que_abrem).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const raiz = new URL('../js/', import.meta.url);
const arquivos = readdirSync(raiz, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.js'));
const ler = (f) => readFileSync(new URL(f, raiz), 'utf8');
const com = (padrao) => arquivos.filter((f) => padrao.test(ler(f))).sort();

test('o título que abre e fecha é montado só em secao.js, e as 3 telas o usam', () => {
  assert.deepEqual(com(/<details class="dias-link/), ['componentes/secao.js']);
  assert.deepEqual(com(/tituloQueAbre\('|return tituloQueAbre\(/), ['telas/inicio.js', 'telas/plataforma.js', 'telas/simular.js']);
});

test('a lista em janela diz "Filtros (N)", e não "Mais filtros"', () => {
  assert.doesNotMatch(ler('componentes/lista.js'), /Mais filtros/);
  assert.match(ler('componentes/lista.js'), /`Filtros \(\$\{n\}\)` : 'Filtros'/);
});
