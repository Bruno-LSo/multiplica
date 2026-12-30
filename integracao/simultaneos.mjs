/* integracao/simultaneos.mjs
   Pedidos ao mesmo tempo, com sessões de verdade no Postgres 17 (o PGlite das outras provas tem 1 sessão só).
   1. Total de e-mails por dia: 2 sessões com 1 vaga, 12 sessões com 20 vagas e 2 pedidos de código com 1 vaga. O total nunca passa.
   2. Final do link: 2 candidaturas pedem o mesmo final. 1 fica com ele, a outra recebe a recusa clara.
   Antes da migração 81, passar do total conta como defeito conhecido: é a prova de que a conferência enxerga o defeito.
   Uso: node integracao/simultaneos.mjs --banco 83, com a pilha no ar (rodar.mjs chama no fim). Usa só dados próprios. */
import { spawn } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { exe, PORTAS, psql } from './pilha.mjs';

const banco = Number(process.argv[process.argv.indexOf('--banco') + 1]), nome = `multiplica_${banco}`;
const PRE = 'set search_path = multiplica, extensions, public;';
const sql = (q) => psql(nome, ['-A', '-t', '-c', `${PRE} ${q}`]).trim();
// 1 sessão nova do banco por chamada; os comandos vão pela entrada, cada um na sua transação ou no begin que trouxer
const sessao = (q) => new Promise((ok) => {
  const p = spawn(exe('psql'), ['-X', '-q', '-A', '-t', '-h', '127.0.0.1', '-p', PORTAS.pg, '-U', 'postgres', '-d', nome], { env: { ...process.env, PGCLIENTENCODING: 'UTF8' } });
  let s = '', e = '';
  p.stdout.on('data', (x) => { s += x; }); p.stderr.on('data', (x) => { e += x; });
  p.on('exit', () => ok({ s: s.trim().split(/\r?\n/).filter(Boolean), e })); p.stdin.end(`${PRE}\n${q}`);
});
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const cab = (n, token) => `select set_config('request.headers', '${JSON.stringify({ 'cf-connecting-ip': `198.18.90.${n}`, ...(token ? { 'x-multiplica-sessao': token } : {}) })}', false) \\g /dev/null\n`.replace('/dev/null', process.platform === 'win32' ? 'NUL' : '/dev/null');
const contagem = () => Number(sql("select count(*) from email_envio where situacao = 'pedido' and quando > now() - interval '1 day'"));
const vagas = (n) => sql(`update email_parametro set total_dia = ${contagem() + n}`);

let falhas = 0, conhecidos = 0;
const ok = (certo, texto, defeito = false) => {
  if (certo) return console.log(`  ok ${texto}`);
  if (defeito) { conhecidos++; return console.log(`  DEFEITO CONHECIDO, corrigido na migração 81: ${texto}`); }
  falhas++; console.log(`  FALHA ${texto}`);
};
const novo = banco >= 81, total = sql('select total_dia from email_parametro');
console.log(`Pedidos ao mesmo tempo, banco ${banco}`);

// 2 sessões abertas juntas: a 1ª pede e segura a transação por 1,5 s; a 2ª pede no meio
let antes = contagem(); vagas(1);
const primeira = sessao("begin; select email_enviar('conta_nova', 'simultanea.1@example.com'); select pg_sleep(1.5) is null; commit;");
await espera(500);
const t0 = Date.now(), segunda = await sessao("select email_enviar('conta_nova', 'simultanea.2@example.com');"), esperou = Date.now() - t0;
const uma = await primeira;
ok(contagem() - antes === 1 && uma.s[0] === 'pedido' && segunda.s[0] === 'recusado_limite', `2 sessões, 1 vaga: saiu ${contagem() - antes}. A 2ª esperou ${esperou} ms e respondeu ${segunda.s[0]}`, !novo);

// 12 sessões, 5 e-mails cada uma, 20 vagas
antes = contagem(); vagas(20);
const doze = await Promise.all(Array.from({ length: 12 }, (_, i) => sessao(Array.from({ length: 5 }, (_, k) => `select email_enviar('conta_nova', 'rajada.${i}.${k}@example.com');`).join('\n'))));
const saidas = doze.flatMap((x) => x.s);
ok(contagem() - antes === 20 && saidas.length === 60 && saidas.filter((x) => x === 'recusado_limite').length === 40 && doze.every((x) => !/ERROR|deadlock/i.test(x.e)), `12 sessões, 60 pedidos, 20 vagas: saíram ${contagem() - antes}, sem trava cruzada`, !novo);

// 2 pedidos de código com 1 vaga: a resposta é a mesma, 1 código sai
for (const n of [1, 2]) sql(`insert into conta (email, nome, senha_hash, trocar_senha) values ('codigo.${n}@example.com', 'Conta de Prova', crypt('senha-antiga-1', gen_salt('bf', 4)), false) on conflict do nothing`);
antes = contagem(); vagas(1);
const cods = await Promise.all([1, 2].map((n) => sessao(`${cab(n)}select senha_codigo_pedir('codigo.${n}@example.com');`)));
ok(contagem() - antes === 1 && cods.every((x) => x.s.at(-1) === '{"ok": true}'), `2 pedidos de código, 1 vaga: saiu ${contagem() - antes}, com a mesma resposta nos 2`, !novo);
sql(`update email_parametro set total_dia = ${total}`);

// o mesmo final do link em 2 candidaturas
if (banco >= 83) {
  const acessos = [1, 2].map((n) => {
    const token = randomBytes(32).toString('hex');
    return { token, id: sql(`with c as (insert into campanha (nome, nome_urna, cargo, eleicao_ano, ufs, slug) values ('Simultanea ${n}', 'Simultanea ${n}', 'governador', 2030, '{SP}', 'simultanea-${n}') returning id) select id from c`) };
  }).map((a, i) => {
    sql(`insert into sessao (token_hash, conta_id, expira_em) select '${createHash('sha256').update(a.token).digest('hex')}', id, now() + interval '1 day' from conta where email = 'codigo.${i + 1}@example.com'`);
    return { token: a.token, campanha: a.id, acesso: sql(`insert into membro (usuario, campanha_id, perfil_id) select (select id from conta where email = 'codigo.${i + 1}@example.com'), '${a.id}', id from perfil where campanha_id = '${a.id}' and tipo = 'acesso_total' returning id`) };
  });
  const r1 = sessao(`${cab(11, acessos[0].token)}begin; select link_final_mudar('${acessos[0].acesso}', 'final-disputado') ->> 'slug'; select pg_sleep(1.5) is null; commit;`);
  await espera(500);
  const r2 = await sessao(`${cab(12, acessos[1].token)}select link_final_mudar('${acessos[1].acesso}', 'final-disputado') ->> 'slug';`), r = await r1;
  ok(r.s.includes('final-disputado') && /slug_ja_usado/.test(r2.e) && sql("select count(*) from campanha where slug = 'final-disputado'") === '1' && sql("select slug from campanha where slug = 'simultanea-2'") === 'simultanea-2', 'o mesmo final em 2 candidaturas: 1 fica, a outra recebe slug_ja_usado e segue com o seu');
}
console.log(`Pedidos ao mesmo tempo, banco ${banco}: ${falhas} falhas, ${conhecidos} defeitos conhecidos.`);
process.exit(falhas ? 1 : 0);
