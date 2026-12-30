// Prova 48 (onda B7): tempo do Histórico antes (migração 64) e depois (65), com as pessoas do exemplo e 6.000 ações por perfil.
// 2 bancos com os mesmos dados, o velho sem a migração 65, em pares de chamadas alternados. Até a onda B16 era 1 banco só, com
// cada lado medido num bloco: a carga da máquina que mudava entre os blocos virava diferença, e a prova oscilava.
// Critério: até 20% ou 1 ms acima, sobre a mediana das razões das rodadas, como na prova 26. O Histórico do perfil restrito tem
// teto próprio: ele confere cada pessoa citada em cada linha, trabalho que não existia. Na tela, 1 página de 50 linhas, até
// 10 ms a mais. Na planilha, até o tempo da mesma planilha, com as mesmas 6.000 linhas, de quem tem Acesso total, medida em
// pares com ela. As 6.000 ações são o pior caso: 3 de cada 4 citam de 1 a 3 pessoas. O tempo com 30.000 pessoas, no
// Postgres 17, está no LEIA-ME, seção 13. Uso: node t48_medicao_b7.mjs [rodadas, padrão 7]
import { novoBanco, aplicar, arquivos, acessoDe, como, novoAcesso, placar, medirPares, pioraPlantada } from './base.mjs'

const RODADAS = Number(process.argv[2] || 7), PARES = (s) => (s.includes('planilha(') ? 1 : 9) // a planilha é lenta e varia pouco
const p = placar(), t0 = performance.now()
const novas = arquivos('migracoes').filter((f) => f > '202612300000' && f < '202612310000')
const ate = async (corte) => { const x = await novoBanco(); await aplicar(x, 'migracoes', arquivos('migracoes').filter((f) => f < corte)); await aplicar(x, 'cargas'); await aplicar(x, 'exemplo'); return x }
const velho = await ate('202612300000'), db = await ate('202612310000')
const coord = await acessoDe(db, 'coordenacao.c1@example.com'), lider = await acessoDe(db, 'lideranca1.c1@example.com')
const n = Number((await db.query('select count(*) n from multiplica.pessoa where removido_em is null')).rows[0].n)
p.ok('massa', novas.length === 1 && n >= 1000, `${novas.length} migrações, ${n} pessoas`)
const [{ c: c1 }] = (await db.query('select campanha_id c from multiplica.membro where id = $1', [coord.id])).rows
const [{ id: regiao }] = (await db.query(`select id from multiplica.regiao where campanha_id = $1 and nome = 'Interior'`, [c1])).rows
const destinos = ['inicio', 'pessoas', 'planilhas', 'equipe', 'historico']
const povoar = async (x) => {
  const preso = await novoAcesso(x, { campanha: c1 }, { destinos, ver: true, preso: true }, { regiao })
  const daRede = await novoAcesso(x, { campanha: c1 }, { destinos, ver: true, so_rede: true }, { pessoa: (await x.query('select pessoa_id p from multiplica.membro where id = $1', [lider.id])).rows[0].p })
  // 6.000 ações de cada um: contato com 3 pessoas, troca de quem trouxe, convite e planilha, com gente de dentro e de fora
  for (const a of [coord, preso, daRede]) {
    await x.query(`with g as (select array_agg(p.id order by p.id) i, array_agg(l.slug order by p.id) s from multiplica.pessoa p join multiplica.link l on l.dono_pessoa = p.id and l.tipo = 'pessoal' where p.campanha_id = $2)
      insert into multiplica.auditoria (membro, campanha_id, quando, acao, alvo_tipo, alvo_id, detalhe)
      select $1, $2, now() - k * interval '1 minute', (array['pessoa_registrar_contato', 'pessoa_trocar_indicador', 'link_mudar', 'planilha'])[k % 4 + 1], (array['pessoa', 'pessoa', 'link', 'planilha'])[k % 4 + 1],
             case k % 4 when 1 then g.i[k % 1000 + 1]::text when 2 then g.s[k % 1000 + 1] when 3 then 'pessoas' end,
             case k % 4 when 0 then jsonb_build_object('pessoas', jsonb_build_array(g.i[k % 999 + 1], g.i[k % 998 + 1], g.i[k % 997 + 1])) when 1 then jsonb_build_object('de', g.i[k % 996 + 1], 'para', g.i[k % 995 + 1])
               when 2 then '{"antes": {"rotulo": "Feira"}}' else '{"filtro": {"uf": "SP"}, "linhas": 9}'::jsonb end
        from generate_series(1, 6000) k, g`, [a.id, c1])
  }
  await x.exec('analyze')
  return [coord, preso, daRede]
}
const antigos = await povoar(velho), atuais = await povoar(db)
const casos = []
for (const [i, quem] of ['Acesso total', 'Preso à região', 'Só a própria rede'].entries()) for (const s of ['historico_listar($1)', `planilha($1, 'historico')`, 'planilhas_contar($1)', 'gestao_resumo($1)']) casos.push([quem, antigos[i], atuais[i], s])
const fmt = (x) => x.toFixed(1).replace('.', ',')
const uma = async (base, a, s) => { const t = performance.now(); await como(base, 'anon', a.usuario, (tx) => tx.query(`select multiplica.${s}`, [a.id])); return performance.now() - t }
console.log(`\n${n} pessoas. Mediana de ${RODADAS} rodadas de ${PARES('')} pares alternados, ${PARES('planilha(')} na planilha, ms`)
for (const [quem, antigo, atual, s] of casos) {
  const { antes: x, depois: y, piorou } = await medirPares(() => uma(velho, antigo, s), () => uma(db, atual, s), { rodadas: RODADAS, pares: PARES(s) })
  let certo = !piorou, nota = ''
  if (piorou && quem !== 'Acesso total') {
    if (s.includes('historico_listar')) certo = y - x <= 10
    if (s.includes('planilha(')) {
      const t = await medirPares(() => uma(db, atuais[0], s), () => uma(db, atual, s), { rodadas: RODADAS, pares: PARES(s) })
      certo = t.razao <= 1
      nota = `, ${fmt(t.razao * 100)}% do tempo de quem tem Acesso total`
    }
  }
  console.log(`  ${`${quem}: ${s}`.slice(0, 74).padEnd(76)}${fmt(x).padStart(8)}${fmt(y).padStart(8)}${nota}`)
  p.ok('antes e depois', x > 0 && certo, `${quem}, ${s}: ${fmt(x)} antes, ${fmt(y)} depois${nota}`)
}
const plantada = await pioraPlantada(db, coord, 'historico_listar($1)')
p.ok('a medida acusa', !plantada.igual.piorou && plantada.pior.piorou, `a chamada contra ela mesma dá ${fmt((plantada.igual.razao - 1) * 100)}%, e com 35% plantados dá ${fmt((plantada.pior.razao - 1) * 100)}%`)
console.log(`  piora plantada de 35%: medida ${fmt((plantada.pior.razao - 1) * 100)}%; sem piora: ${fmt((plantada.igual.razao - 1) * 100)}%`)
console.log(`tempo total: ${fmt((performance.now() - t0) / 1000)} s`)
process.exit(p.imprimir('Prova 48: tempo antes e depois da onda B7') ? 1 : 0)
