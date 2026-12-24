// Prova 7: para cada chave de metricas(), o número é igual ao total da lista e igual a uma segunda conta,
// escrita aqui por outro caminho (SQL direto, sub-rede por indicado_por recursivo em vez de ltree).
import { bancoCompleto, placar, acessoDe, chamar, como, erroDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows
const camp = Object.fromEntries((await q(`select slug, id from multiplica.campanha`)).map((r) => [r.slug.split('-')[0], r.id]))

// Mexe nos dados antes de contar: confirma, remove e registra contato pelas funções.
const coordC1 = await acessoDe(db, 'coordenacao.c1@example.com')
const pend = (await q(`select id from multiplica.pessoa where campanha_id = $1 and situacao = 'pendente' and papel <> 'candidato' order by seq limit 10`, [camp.ana])).map((r) => r.id)
await chamar(db, coordC1, `select multiplica.pessoa_acao($1, $2::uuid[], 'marcar_confirmado') r`, [pend])
const rem = (await q(`select id from multiplica.pessoa where campanha_id = $1 and nivel = 3 order by seq limit 3`, [camp.ana])).map((r) => r.id)
await chamar(db, coordC1, `select multiplica.pessoa_acao($1, $2::uuid[], 'remover') r`, [rem])
await chamar(db, coordC1, `select multiplica.pessoa_acao($1, $2::uuid[], 'registrar_contato', '{"tipo":"ligacao","resultado":"respondeu"}') r`, [pend.slice(0, 5)])
await chamar(db, coordC1, `select multiplica.pessoa_acao($1, $2::uuid[], 'mudar_papel', '{"papel":"lideranca"}') r`, [pend.slice(5, 7)])

// Pedidos do titular: 3 de exclusão (2 abertos e 1 atendido) e 1 de parar mensagens, que entra já atendido.
const titulares = await q(`select l.slug, p.celular_e164 from multiplica.pessoa p join multiplica.link l on l.dono_pessoa = p.id and l.tipo = 'pessoal'
  where p.campanha_id = $1 and p.removido_em is null and p.papel = 'apoiador' order by p.seq desc limit 4`, [camp.ana])
const pedirT = (slug, celular, tipo, i) => como(db, 'anon', null, async (tx) => (await tx.query(`select multiplica.titular_pedir($1, 'BR', $2, $3) r`, [slug, celular, tipo])).rows[0].r, `192.0.2.${i + 1}`)
for (const [i, t] of titulares.slice(0, 3).entries()) await pedirT(t.slug, t.celular_e164, 'excluir', i)
await pedirT(titulares[3].slug, titulares[3].celular_e164, 'parar_mensagens', 3)
const primeiro = (await chamar(db, coordC1, 'select multiplica.titular_listar($1) r')).linhas[0].pedido
await chamar(db, coordC1, 'select multiplica.titular_atender($1, $2) r', [primeiro])

// Segunda conta, por outro caminho.
async function direto(campanha, raiz, eu, chave) {
  const escopo = raiz
    ? `with recursive d as (select id from multiplica.pessoa where indicado_por = '${raiz}'
         union all select x.id from multiplica.pessoa x join d on x.indicado_por = d.id),
       b as (select * from multiplica.pessoa where id in (select id from d) and removido_em is null)`
    : `with recursive b as (select * from multiplica.pessoa where campanha_id = '${campanha}' and removido_em is null and papel <> 'candidato')`
  const lider = `(b.papel = 'lideranca' or b.id in (select indicado_por from multiplica.pessoa where removido_em is null and indicado_por is not null
                  group by indicado_por having count(*) >= 3)) and b.papel <> 'candidato'`
  const pred = {
    rede_total: 'true',
    confirmados: `b.situacao = 'confirmado'`,
    pendentes: `b.situacao <> 'confirmado'`,
    // Dia do calendário de São Paulo, com hoje (onda B1): a conta é por data, não por limite de hora.
    novos_7d: `(b.entrada_em at time zone 'America/Sao_Paulo')::date > (now() at time zone 'America/Sao_Paulo')::date - 7`,
    novos_14d: `(b.entrada_em at time zone 'America/Sao_Paulo')::date > (now() at time zone 'America/Sao_Paulo')::date - 14`,
    diretas: `b.indicado_por = '${eu}'`,
    liderancas: lider,
    liderancas_ativas: `${lider} and exists (
       with recursive desc_ as (select id, entrada_em, removido_em from multiplica.pessoa where indicado_por = b.id
         union all select x.id, x.entrada_em, x.removido_em from multiplica.pessoa x join desc_ on x.indicado_por = desc_.id)
       select 1 from desc_ where desc_.removido_em is null and (desc_.entrada_em at time zone 'America/Sao_Paulo')::date > (now() at time zone 'America/Sao_Paulo')::date - 14)`,
    sem_contato: `b.id not in (select pessoa_id from multiplica.contato_feito)`,
  }
  if (chave === 'pedidos_abertos') {
    return (await q(`select count(*)::int n from multiplica.pedido_titular t where t.campanha_id = $1 and t.atendido_em is null`, [campanha]))[0].n
  }
  const sql = chave === 'cidades'
    ? `${escopo} select count(distinct b.municipio_cod)::int n from b`
    : `${escopo} select count(*)::int n from b where ${pred[chave]}`
  return (await q(sql))[0].n
}

const registro = await como(db, 'anon', coordC1.usuario, async (tx) => (await tx.query(`select multiplica.metricas() r`)).rows[0].r)
const chavesConferidas = new Set()

async function conferir(rotulo, acesso, campanha, raiz, eu, organizacao = false) {
  const numeros = organizacao
    ? (await chamar(db, acesso, 'select multiplica.organizacao_resumo($1) r')).candidaturas.find((c) => c.campanha_id === campanha).numeros
    : (await chamar(db, acesso, 'select multiplica.inicio($1) r')).numeros
  for (const n of numeros) {
    const v = Number(n.valor)
    const d = await direto(campanha, raiz, eu, n.chave)
    if (n.lista === 'pedidos') {
      // O número abre a lista de pedidos do titular, não a de pessoas nem o mapa.
      const lista = await chamar(db, acesso, 'select multiplica.titular_listar($1) r')
      const recusa = await erroDe(chamar(db, acesso, `select multiplica.pessoas_listar($1, $2::jsonb, 1) r`, [{ chave: n.chave }]))
      chavesConferidas.add(n.chave)
      p.ok(rotulo, v === d && v === lista.total && v === lista.linhas.length && recusa === 'chave_de_outra_lista',
        `${n.chave}: número ${v}, lista ${lista.total}, SQL direto ${d}, pessoas_listar ${recusa}`)
      if (process.env.MOSTRAR) console.log(`  ${rotulo.padEnd(28)} ${n.chave.padEnd(18)} número ${v}  lista ${lista.total}  SQL ${d}`)
      continue
    }
    const mapa = await chamar(db, acesso, `select multiplica.mapa_dados($1, $2, $3) r`, [n.chave, organizacao ? campanha : null])
    let lista
    if (n.lista === 'municipios') lista = mapa.municipios.length
    else if (!organizacao) lista = Number((await chamar(db, acesso, `select multiplica.pessoas_listar($1, $2::jsonb, 1) r`, [{ chave: n.chave }])).total)
    else lista = mapa.municipios.reduce((s, m) => s + Number(m.valor), 0)
    let planilha = lista
    if (!organizacao && n.lista === 'pessoas') planilha = (await chamar(db, acesso, `select multiplica.planilha($1, 'pessoas', $2::jsonb) r`, [{ chave: n.chave }])).linhas.length
    const ok = v === d && v === lista && v === Number(mapa.total) && v === planilha
    chavesConferidas.add(n.chave)
    p.ok(rotulo, ok, `${n.chave}: número ${v}, lista ${lista}, mapa ${mapa.total}, planilha ${planilha}, SQL direto ${d}`)
    if (process.env.MOSTRAR) console.log(`  ${rotulo.padEnd(28)} ${n.chave.padEnd(18)} número ${v}  lista ${lista}  SQL ${d}`)
  }
  return numeros
}

const nC1 = await conferir('Acesso total c1', coordC1, camp.ana, null, (await q(`select pessoa_id from multiplica.membro where id = $1`, [coordC1.id]))[0].pessoa_id)
for (const [email, c] of [['coordenacao.c2@example.com', camp.bruno], ['coordenacao.c3@example.com', camp.carla], ['coordenacao.c4@example.com', camp.diego]]) {
  const a = await acessoDe(db, email)
  await conferir('Acesso total ' + email.split('.')[1].slice(0, 2), a, c, null, null)
}
for (const email of ['lideranca1.c1@example.com', 'lideranca2.c1@example.com', 'lideranca1.c3@example.com']) {
  const a = await acessoDe(db, email)
  const eu = (await q(`select pessoa_id from multiplica.membro where id = $1`, [a.id]))[0].pessoa_id
  await conferir('Liderança ' + email.split('@')[0], a, email.includes('c1') ? camp.ana : camp.carla, eu, eu)
}
const part = await acessoDe(db, 'partido-admin@example.com')
for (const c of [camp.ana, camp.bruno]) await conferir('Partido', part, c, null, null, true)
const fr = await acessoDe(db, 'frente-numeros@example.com')
for (const c of [camp.bruno, camp.carla]) await conferir('Frente', fr, c, null, null, true)

// Toda chave do registro foi conferida em algum contexto.
const faltam = registro.map((m) => m.chave).filter((k) => !chavesConferidas.has(k))
p.ok('registro de métricas', faltam.length === 0 && registro.every((m) => m.chave && m.rotulo && m.medida && m.filtro?.chave === m.chave),
  `cada chave tem rótulo, medida e filtro e foi conferida (faltam: ${faltam.join(', ') || 'nenhuma'})`)

// resumo_dia deixou de ser gravada (onda B1): 1 fonte só para o gráfico, a tabela pessoa.
const parada = (await q(`select count(*)::int n from multiplica.resumo_dia`))[0].n
p.ok('resumo_dia parada', parada === 0, `cadastro, confirmação e remoção não gravam em resumo_dia (${parada} linhas)`)
for (const [slug, id] of Object.entries(camp)) {
  const cresc = (await chamar(db, slug === 'ana' ? coordC1 : await acessoDe(db, `coordenacao.${{ bruno: 'c2', carla: 'c3', diego: 'c4' }[slug]}@example.com`), 'select multiplica.inicio($1) r')).crescimento
  const d = (await q(`select count(*)::int n from multiplica.pessoa b where campanha_id = $1 and removido_em is null and papel <> 'candidato'
    and (b.entrada_em at time zone 'America/Sao_Paulo')::date > (now() at time zone 'America/Sao_Paulo')::date - 30`, [id]))[0].n
  p.ok('resumo_dia parada', cresc.reduce((s, x) => s + Number(x.entradas), 0) === d, `${slug}: gráfico soma ${d} entradas em 30 dias, igual à tabela pessoa`)
}
const rt = Number(nC1.find((n) => n.chave === 'rede_total').valor)
p.ok('resumo_dia parada', rt === 1499 - 4, `rede da c1 caiu 4 depois de remover 3 pessoas e anonimizar 1 (${rt})`)

process.exit(p.imprimir('Prova 7: números') ? 1 : 0)
