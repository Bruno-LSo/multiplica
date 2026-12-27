// Prova 48 (onda B7): tempo do Histórico antes (migração 64) e depois, com as pessoas do exemplo e 6.000 ações por perfil.
// 1 banco só, com os mesmos dados: em cada rodada a migração 65 entra ou sai pela volta, em ordem alternada.
// Critério: mediana até 20% ou 1 ms acima, como na prova 26. O Histórico do perfil restrito tem teto próprio: ele confere
// cada pessoa citada em cada linha, trabalho que não existia. Na tela, 1 página de 50 linhas, até 10 ms a mais. Na planilha,
// até o tempo da mesma planilha, com as mesmas 6.000 linhas, de quem tem Acesso total. As 6.000 ações são o pior caso: 3 de
// cada 4 citam de 1 a 3 pessoas. O tempo com 30.000 pessoas, no Postgres 17, está no LEIA-ME,
// seção 13. Uso: node t48_medicao_b7.mjs [rodadas, padrão 6]
import { bancoCompleto, aplicar, arquivos, acessoDe, chamar, como, novoAcesso, placar } from './base.mjs'

const RODADAS = Number(process.argv[2] || 6), VEZES = (s) => (s.includes('planilha(') ? 2 : 12) // a planilha é lenta e varia pouco
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612300000' && f < '202612310000')
const db = await bancoCompleto({ exemplo: true })
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const n = Number((await db.query('select count(*) n from multiplica.pessoa where removido_em is null')).rows[0].n)
p.ok('massa', novas.length === 1 && n >= 1000, `${novas.length} migrações, ${n} pessoas`)
const [{ c: c1 }] = (await db.query('select campanha_id c from multiplica.membro where id = $1', [coord.id])).rows
const [{ id: regiao }] = (await db.query(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1])).rows
const destinos = ['inicio', 'pessoas', 'planilhas', 'equipe', 'historico']
const preso = await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, preso: true }, { regiao })
const daRede = await novoAcesso(db, { campanha: c1 }, { destinos, ver: true, so_rede: true }, { pessoa: (await db.query('select pessoa_id p from multiplica.membro where id = $1', [lider.id])).rows[0].p })
// 6.000 ações de cada um: contato com 3 pessoas, troca de quem trouxe, convite e planilha, com gente de dentro e de fora
for (const a of [coord, preso, daRede]) {
  await db.query(`with g as (select array_agg(p.id order by p.id) i, array_agg(l.slug order by p.id) s from multiplica.pessoa p join multiplica.link l on l.dono_pessoa = p.id and l.tipo = 'pessoal' where p.campanha_id = $2)
    insert into multiplica.auditoria (membro, campanha_id, quando, acao, alvo_tipo, alvo_id, detalhe)
    select $1, $2, now() - k * interval '1 minute', (array['pessoa_registrar_contato', 'pessoa_trocar_indicador', 'link_mudar', 'planilha'])[k % 4 + 1], (array['pessoa', 'pessoa', 'link', 'planilha'])[k % 4 + 1],
           case k % 4 when 1 then g.i[k % 1000 + 1]::text when 2 then g.s[k % 1000 + 1] when 3 then 'pessoas' end,
           case k % 4 when 0 then jsonb_build_object('pessoas', jsonb_build_array(g.i[k % 999 + 1], g.i[k % 998 + 1], g.i[k % 997 + 1])) when 1 then jsonb_build_object('de', g.i[k % 996 + 1], 'para', g.i[k % 995 + 1])
             when 2 then '{"antes": {"rotulo": "Feira"}}' else '{"filtro": {"uf": "SP"}, "linhas": 9}'::jsonb end
      from generate_series(1, 6000) k, g`, [a.id, c1])
}
const casos = []
for (const [quem, a] of [['Acesso total', coord], ['Preso à região', preso], ['Só a própria rede', daRede]]) casos.push([quem, a, 'historico_listar($1)'], [quem, a, `planilha($1, 'historico')`], [quem, a, 'planilhas_contar($1)'], [quem, a, 'gestao_resumo($1)'])
const med = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)], fmt = (x) => x.toFixed(1).replace('.', ',')
const uma = async (a, s) => { const t = performance.now(); await como(db, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s}`, [a.id])); return performance.now() - t }
await db.exec('analyze')
const m = casos.map(() => ({ antes: [], depois: [] }))
for (let r = 0; r < RODADAS; r++) {
  for (const lado of r % 2 ? ['antes', 'depois'] : ['depois', 'antes']) {
    await aplicar(db, lado === 'antes' ? 'voltas' : 'migracoes', lado === 'antes' ? [...novas].reverse() : novas)
    for (const [i, [, a, s]] of casos.entries()) { await uma(a, s); for (let k = 0; k < VEZES(s); k++) m[i][lado].push(await uma(a, s)) }
    if (lado === 'depois' && r % 2) await aplicar(db, 'voltas', [...novas].reverse()) // a próxima rodada começa pela ida
    if (lado === 'antes' && r % 2 === 0) await aplicar(db, 'migracoes', novas) // e a seguinte, pela volta
  }
}
const teto = med(m[casos.findIndex(([q, , s]) => q === 'Acesso total' && s.includes('planilha('))].depois)
console.log(`\n${n} pessoas. Mediana de ${RODADAS * VEZES('')} chamadas de cada lado, ${RODADAS * VEZES('planilha(')} na planilha, ms`)
for (const [i, [quem, , s]] of casos.entries()) {
  const x = med(m[i].antes), y = med(m[i].depois)
  console.log(`  ${`${quem}: ${s}`.slice(0, 74).padEnd(76)}${fmt(x).padStart(8)}${fmt(y).padStart(8)}`)
  p.ok('antes e depois', x > 0 && (y <= x * 1.2 || y - x < 1 || (quem !== 'Acesso total' && (s.includes('planilha(') ? y <= teto : s.includes('historico_listar') && y - x <= 10))), `${quem}, ${s}: ${fmt(x)} antes, ${fmt(y)} depois`)
}
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 48: tempo antes e depois da onda B7') ? 1 : 0)
