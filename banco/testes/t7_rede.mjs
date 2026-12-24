// Prova 8: rede. caminho, nível e fonte inicial certos em 6 níveis; troca de indicador recalcula a sub-rede.
import { bancoCompleto, placar, como, chamar, erroDe } from './base.mjs'

const db = await bancoCompleto({ exemplo: true })
const p = placar()
const q = async (sql, args) => (await db.query(sql, args)).rows

// Confere caminho, nível e fonte de todas as pessoas pela outra via: o pai em indicado_por.
async function coerencia(rotulo) {
  const r = (await q(`
    select count(*) filter (where f.indicado_por is null and (f.caminho::text <> f.seq::text or f.nivel <> 0 or f.fonte_inicial <> f.id)) raiz_errada,
           count(*) filter (where f.indicado_por is not null and (f.caminho::text <> pai.caminho::text || '.' || f.seq or f.nivel <> pai.nivel + 1)) filho_errado,
           count(*) filter (where f.indicado_por is not null and f.fonte_inicial <> case when pai.nivel = 0 and pai.papel = 'candidato' then f.id else pai.fonte_inicial end) fonte_errada,
           count(*) total
      from multiplica.pessoa f left join multiplica.pessoa pai on pai.id = f.indicado_por`))[0]
  p.ok('coerência da rede', Number(r.raiz_errada) + Number(r.filho_errado) + Number(r.fonte_errada) === 0,
    `${rotulo}: ${r.total} pessoas; raiz errada ${r.raiz_errada}, caminho ou nível errado ${r.filho_errado}, fonte errada ${r.fonte_errada}`)
}
await coerencia('exemplo com 3.000 pessoas')
const niveis = (await q(`select nivel, count(*)::int n from multiplica.pessoa group by 1 order by 1`)).map((r) => `${r.nivel}:${r.n}`)
p.ok('6 níveis', niveis.length === 7, `pessoas por nível no exemplo: ${niveis.join(' ')}`)

// Rede montada à mão: candidato C; A1 a A6 em cadeia; B1 e B2; R (raiz sem candidato) e R1.
await db.exec(`insert into multiplica.campanha (nome, nome_urna, cargo, partido_sigla, eleicao_ano, ufs, slug)
  values ('Campanha Teste Rede', 'Rede', 'depfed', 'PEXA', 2026, array['SP'], 'teste-rede')`)
const cid = (await q(`select id from multiplica.campanha where slug = 'teste-rede'`))[0].id
const ids = {}
let tel = 100
const EXTENSO = { Cand: 'Candidato', A1: 'Ana Um', A2: 'Ana Dois', A3: 'Ana Tres', A4: 'Ana Quatro', A5: 'Ana Cinco', A6: 'Ana Seis',
  B1: 'Bia Um', B2: 'Bia Dois', R: 'Rui Raiz', R1: 'Rui Um' }
async function entra(chave, pai, papel = 'apoiador') {
  const nome = EXTENSO[chave] + ' Teste Rede'
  const r = await q(`insert into multiplica.pessoa (campanha_id, nome, celular_e164, municipio_cod, papel, indicado_por)
    values ($1, $2, $3, '3550308', $4, $5) returning id, seq, caminho::text, nivel, fonte_inicial`, [cid, nome, '119000' + String(tel++).padStart(5, '0'), papel, pai ? ids[pai].id : null])
  ids[chave] = r[0]
  return r[0]
}
await entra('Cand', null, 'candidato')
let pai = 'Cand'
for (let i = 1; i <= 6; i++) { await entra(`A${i}`, pai); pai = `A${i}` }
await entra('B1', 'Cand')
await entra('B2', 'B1')
await entra('R', null)
await entra('R1', 'R')

const seqs = ['Cand', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6'].map((k) => ids[k].seq)
for (let i = 1; i <= 6; i++) {
  const a = ids[`A${i}`]
  const esperado = seqs.slice(0, i + 1).join('.')
  p.ok('6 níveis', a.caminho === esperado && a.nivel === i && a.fonte_inicial === ids.A1.id,
    `A${i}: caminho ${a.caminho} (esperado ${esperado}), nível ${a.nivel}, fonte = A1: ${a.fonte_inicial === ids.A1.id}`)
}
p.ok('fonte inicial', ids.Cand.fonte_inicial === ids.Cand.id && ids.B2.fonte_inicial === ids.B1.id, 'candidato é a própria fonte; abaixo dele, a fonte é a pessoa do nível 1')
p.ok('fonte inicial', ids.R1.fonte_inicial === ids.R.id, 'raiz sem candidato é a fonte de quem está abaixo')

// Logins: coordenação (Acesso total) e uma liderança ligada a B1.
await db.exec(`insert into multiplica.conta (id, email, nome, senha_hash, trocar_senha) values
  ('22222222-2222-2222-2222-222222222222', 'coord.rede@example.com', 'Conta de teste coord', extensions.crypt('x', extensions.gen_salt('bf', 4)), false),
  ('33333333-3333-3333-3333-333333333333', 'lid.rede@example.com', 'Conta de teste lid', extensions.crypt('x', extensions.gen_salt('bf', 4)), false)`)
await db.query(`insert into multiplica.membro (id, usuario, campanha_id, perfil_id, pessoa_id) values
  ('22222222-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', $1, (select id from multiplica.perfil where campanha_id = $1 and tipo = 'acesso_total'), $2),
  ('33333333-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', $1, (select id from multiplica.perfil where campanha_id = $1 and tipo = 'lideranca'), $3)`,
  [cid, ids.Cand.id, ids.B1.id])
const coord = { id: '22222222-0000-0000-0000-000000000001', usuario: '22222222-2222-2222-2222-222222222222' }
const lid = { id: '33333333-0000-0000-0000-000000000001', usuario: '33333333-3333-3333-3333-333333333333' }

// rede_abrir da liderança B1: diretas e números da sub-rede.
const rb = await chamar(db, lid, 'select multiplica.rede_abrir($1) r')
p.ok('rede_abrir', rb.diretas.length === 1 && Number(rb.numeros.rede) === 1 && rb.trilha.length === 0, `B1 vê 1 direta e rede de 1; trilha acima dela fica oculta (${JSON.stringify(rb.numeros)})`)

// Troca de indicador: A3 (com A4, A5 e A6) passa para baixo de B2.
const totalDaRede = async () => Number((await chamar(db, coord, 'select multiplica.inicio($1) r')).numeros.find((n) => n.chave === 'rede_total').valor)
const resumoAntes = await totalDaRede()
const t = await chamar(db, coord, 'select multiplica.pessoa_trocar_indicador($1, $2, $3) r', [ids.A3.id, ids.B2.id])
p.ok('troca de indicador', t.afetadas === 4, `troca move a pessoa e a sub-rede (${t.afetadas} pessoas)`)
const porId = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v.id, k]))
const depois = Object.fromEntries((await q(`select id, caminho::text, nivel, fonte_inicial, indicado_por from multiplica.pessoa where campanha_id = $1`, [cid])).map((r) => [porId[r.id], r]))
const baseB = [ids.Cand.seq, ids.B1.seq, ids.B2.seq]
for (const [k, i] of [['A3', 3], ['A4', 4], ['A5', 5], ['A6', 6]]) {
  const esperado = [...baseB, ...['A3', 'A4', 'A5', 'A6'].slice(0, i - 2).map((x) => ids[x].seq)].join('.')
  p.ok('troca de indicador', depois[k].caminho === esperado && depois[k].nivel === i && depois[k].fonte_inicial === ids.B1.id,
    `${k}: caminho ${depois[k].caminho} (esperado ${esperado}), nível ${depois[k].nivel}, fonte = B1: ${depois[k].fonte_inicial === ids.B1.id}`)
}
p.ok('troca de indicador', depois.A3.indicado_por === ids.B2.id && depois.A2.caminho === ids.A2.caminho, 'A3 aponta para B2; A2 não muda')
const aud = (await q(`select detalhe from multiplica.auditoria where acao = 'pessoa_trocar_indicador' and alvo_id = $1`, [ids.A3.id]))[0]
p.ok('troca de indicador', aud && aud.detalhe.de === ids.A2.id && aud.detalhe.para === ids.B2.id && aud.detalhe.afetadas === 4, 'histórico grava de quem, para quem e quantas pessoas')
const resumoDepois = await totalDaRede()
p.ok('troca de indicador', resumoAntes === resumoDepois && resumoAntes === 10, 'a troca não muda o total da rede')
const rb2 = await chamar(db, lid, 'select multiplica.rede_abrir($1) r')
p.ok('troca de indicador', Number(rb2.numeros.rede) === 5, `sub-rede de B1 passa de 1 para 5 pessoas (${rb2.numeros.rede})`)

// Troca para outra fonte: R1 (fonte R) passa para baixo de A6; fonte vira B1.
await chamar(db, coord, 'select multiplica.pessoa_trocar_indicador($1, $2, $3) r', [ids.R1.id, ids.A6.id])
const r1 = (await q(`select nivel, fonte_inicial from multiplica.pessoa where id = $1`, [ids.R1.id]))[0]
p.ok('troca de indicador', r1.nivel === 7 && r1.fonte_inicial === ids.B1.id, `R1 sob A6: nível ${r1.nivel}, fonte = B1: ${r1.fonte_inicial === ids.B1.id}`)

// Recusas.
p.ok('recusas', (await erroDe(chamar(db, coord, 'select multiplica.pessoa_trocar_indicador($1, $2, $3) r', [ids.B1.id, ids.A6.id]))) === 'indicador_ciclo', 'pessoa não fica abaixo da própria sub-rede')
p.ok('recusas', (await erroDe(chamar(db, lid, 'select multiplica.pessoa_trocar_indicador($1, $2, $3) r', [ids.A3.id, ids.B1.id]))) === 'sem_permissao', 'liderança não troca indicador')
p.ok('recusas', (await erroDe(q(`update multiplica.pessoa set indicado_por = $1 where id = $2`, [ids.Cand.id, ids.A6.id]))) === 'indicador_fixo', 'update direto do indicador é recusado')
p.ok('recusas', (await erroDe(q(`update multiplica.pessoa set caminho = '1'::extensions.ltree where id = $1`, [ids.A6.id]))) === 'indicador_fixo', 'update direto do caminho é recusado')
await coerencia('depois das trocas')

process.exit(p.imprimir('Prova 8: rede') ? 1 : 0)
