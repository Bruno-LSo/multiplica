// web/testes/onda-b18.test.mjs
// Onda B18, sem navegador: a frase da prévia do convite, 1 regra só para os filtros do celular e o erro do final do link.
// O que a tela mostra fica em navegador.py (teste_nada_cobre_*, teste_filtros_em_toda_tela, teste_equipe_aviso, teste_mapa_lista,
// teste_frase_do_convite, teste_convite_computador_baixo e teste_hoje_inteira).
// Uso: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fraseDoPedido } from '../js/componentes/previa.js';

const ler = (f) => readFileSync(fileURLToPath(new URL(`../${f}`, import.meta.url)), 'utf8').replaceAll('\r\n', '\n');
const semMarca = (t) => t.replace(/<[^>]+>/g, '');

test('prévia: a frase muda só com os campos, em qualquer ordem', () => {
  assert.equal(semMarca(fraseDoPedido([])), 'Pede nome, celular e cidade.');
  assert.equal(semMarca(fraseDoPedido(['nascimento'])), 'Pede nome, celular, cidade e a declaração de 16 anos ou mais.');
  assert.equal(semMarca(fraseDoPedido(['redes', 'email', 'titulo'])), 'Pede nome, celular e cidade. Em "Mais sobre você": E-mail, Redes sociais.');
  assert.equal(fraseDoPedido(['redes', 'nascimento', 'email']), fraseDoPedido(['email', 'redes', 'nascimento']));
  assert.equal(fraseDoPedido(null), 'Pede nome, celular e cidade. A candidatura escolhe os outros campos.');
});

test('prévia: Marca e Ajustes usam a mesma função, e nenhuma tela escreve a frase', () => {
  for (const f of ['js/telas/organizacao.js', 'js/telas/ajustes.js']) {
    assert.match(ler(f), /previa\.mostrar\(\{[\s\S]{0,260}campos/, f);
    assert.doesNotMatch(ler(f), /Pede nome/, f);
  }
});

test('filtros: nenhuma tela tem regra própria para o celular', () => {
  for (const f of ['js/componentes/cabecalho.js', 'js/componentes/faixa-filtros.js', 'js/total/gastos.js', 'js/telas/equipe.js']) assert.doesNotMatch(ler(f), /recolher|minimo/, f);
});

test('final do link: digitar limpa o erro da tentativa anterior', () => {
  assert.match(ler('js/telas/mudar-link.js'), /form\.addEventListener\('input', \(\) => \{ erro\.textContent = ''; \}\)/);
});
