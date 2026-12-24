/* integracao/testes/pacote.test.mjs
   Garantia de que o endereço do banco local não vai para o ar.
   Monta o pacote de publicação e a cópia da prova, com o mesmo montar.mjs, em pastas temporárias, e compara arquivo
   por arquivo. Não usa publicacao/pacote: os testes de publicacao montam essa pasta ao mesmo tempo.
   Uso: node --test integracao/testes/ */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listar } from '../../publicacao/montar.mjs';
import { BANCO, montarSite } from '../pilha.mjs';
import { SUPABASE_URL } from '../../web/js/config.js';

test('pacote: o que vai ao ar só conhece o banco de produção; a cópia da prova só muda o endereço, a CSP e a versão', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'multiplica-pacote-'));
  try {
    const PACOTE = join(montarSite(join(pasta, 'publicado'), SUPABASE_URL), 'publicacao/pacote');
    const copia = join(montarSite(join(pasta, 'prova')), 'publicacao/pacote');
    const arquivos = listar(PACOTE);
    assert.deepEqual(listar(copia), arquivos);
    const ler = (base, f) => readFileSync(join(base, f), 'latin1');
    const local = /127\.0\.0\.1|localhost|multiplica-integracao|x-prova/;
    assert.deepEqual(arquivos.filter((f) => local.test(ler(PACOTE, f))), [], 'endereço local no pacote de publicação');
    assert.ok(ler(PACOTE, 'js/config.js').includes(SUPABASE_URL) && ler(PACOTE, '_headers').includes(SUPABASE_URL));
    assert.deepEqual(arquivos.filter((f) => ler(copia, f) !== ler(PACOTE, f)), ['/_headers', '/app/versao.json', '/js/config.js', '/sw.js']);
    // a cópia sem o endereço trocado é o arquivo de publicação, letra por letra
    assert.equal(ler(copia, 'js/config.js').replaceAll(BANCO, SUPABASE_URL), ler(PACOTE, 'js/config.js'));
    assert.ok(!ler(copia, 'js/config.js').includes(SUPABASE_URL) && !ler(copia, '_headers').includes(SUPABASE_URL), 'a cópia da prova não conhece a produção');
  } finally { rmSync(pasta, { recursive: true, force: true }); }
});
