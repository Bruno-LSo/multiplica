/* integracao/rodar.mjs
   A prova real por 1 comando: sobe a pilha local do zero, roda o roteiro pela tela, a sonda de permissão, a árvore do perfil preso à região e os pedidos ao mesmo tempo, derruba tudo.
   Uso: node integracao/rodar.mjs [--banco N] [--rodadas 2] [--sem-longa] [--tempo] [--manter]
     --banco     quantas migrações o banco tem. Sem a opção, todas as do repositório: a web nova com o banco novo.
                 Para provar a web nova no banco que está no ar, diga o número dele: 73 é a versão 15. Com 2 números, compara os 2 bancos.
     --rodadas   quantas vezes repete cada banco, sempre do zero.
     --sem-longa pula a espera de 15 minutos (só para desenvolver; a entrega roda com ela).
     --tempo     na última rodada, enche a candidatura com 3.000 e com 30.000 pessoas fictícias e mede cada tela.
     --manter    só sobe a pilha e espera o arquivo "parar" na pasta de trabalho, para desenvolver.
   Saídas em PASTA/saida/<banco>-<rodada>/. Código 1 se alguma conferência falhar. */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { migracoes, PASTA, RAIZ, subir } from './pilha.mjs';

const args = process.argv.slice(2);
const valor = (nome, padrao) => (args.includes(nome) ? args[args.indexOf(nome) + 1] : padrao);
const bancos = valor('--banco', String(migracoes().length)).split(',').map(Number);
const rodadas = Number(valor('--rodadas', 1));
const PY = process.platform === 'win32' ? ['py', '-3.12'] : ['python3'];
// sem spawnSync: a porta de entrada roda neste processo e precisa continuar atendendo
const executar = (programa, lista) => new Promise((ok) => spawn(programa, lista, { cwd: RAIZ, stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' } }).on('error', () => ok(1)).on('exit', (c) => ok(c ?? 1)));

let falhas = 0;
for (let r = 1; r <= rodadas; r++) {
  for (const n of bancos) {
    const saida = join(PASTA, 'saida', `${n}-${r}`);
    rmSync(saida, { recursive: true, force: true });
    mkdirSync(saida, { recursive: true });
    console.log(`\n== Banco com ${n} migrações, rodada ${r} de ${rodadas} ==`);
    const pilha = await subir({ migracoes: n, registro: join(saida, 'chamadas.jsonl') });
    console.log(`Pilha no ar: banco ${pilha.nome}, última migração ${pilha.ultima}`);
    try {
      if (args.includes('--manter')) {
        const parar = join(PASTA, 'parar');
        rmSync(parar, { force: true });
        while (!existsSync(parar)) await new Promise((ok) => setTimeout(ok, 1000));
        rmSync(parar);
        continue;
      }
      const comum = ['--banco', String(n), '--saida', saida];
      falhas += await executar(PY[0], [...PY.slice(1), 'integracao/roteiro.py', ...comum, ...(args.includes('--sem-longa') ? ['--sem-longa'] : [])]) ? 1 : 0;
      falhas += await executar(process.execPath, ['integracao/sonda.mjs', ...comum]) ? 1 : 0;
      falhas += await executar(PY[0], [...PY.slice(1), 'integracao/roteiro.py', ...comum, 'arvore']) ? 1 : 0;
      falhas += await executar(process.execPath, ['integracao/simultaneos.mjs', ...comum]) ? 1 : 0;
      if (args.includes('--tempo') && r === rodadas) falhas += await executar(PY[0], [...PY.slice(1), 'integracao/roteiro.py', ...comum, 'tempo']) ? 1 : 0;
    } finally { pilha.derrubar(); console.log('Pilha derrubada.'); }
  }
}
if (!args.includes('--manter') && bancos.length === 2) falhas += await executar(process.execPath, ['integracao/comparar.mjs', ...bancos.map((n) => join(PASTA, 'saida', `${n}-${rodadas}`))]) ? 1 : 0;
process.exit(falhas ? 1 : 0);
