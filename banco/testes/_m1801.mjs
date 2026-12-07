// Gera migracoes/202612061801_exibicao_organizacao.sql e a volta. Ferramenta temporária, fora do git.
import { troca, original, gravar } from './_gerar_a5.mjs'
const D = '_dump'

const mudadas = {
  apresentacao: [[`      jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo, 'sigla', o.partido_sigla));`,
    `      case when o.exibicao = 'nada' then null
           else jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo, 'sigla', o.partido_sigla) end);`]],
  quem_ve: [[`when o.tipo = 'partido' and not frente then o.marca_nome`,
    `when o.tipo = 'partido' and not frente and o.exibicao <> 'nada' then o.marca_nome`]],
  organizacao_ajustar: [[`  if o.tipo = 'partido' and p_dados ? 'exibicao' and p_dados ->> 'exibicao' <> 'marca' then
    perform erro('partido_exibe_marca', 'O Partido aparece sempre com a marca.');`,
    `  if o.tipo = 'partido' and p_dados ? 'exibicao' and coalesce(p_dados ->> 'exibicao', '') not in ('marca', 'nada') then
    perform erro('partido_exibe_marca', 'O Partido aparece com a marca ou não aparece. Escolha a marca ou nada.');`]],
  plataforma_organizacao_criar: [[`case when d ->> 'tipo' = 'partido' then 'marca' else coalesce(nullif(d ->> 'exibicao', ''), 'marca') end,`,
    `coalesce(nullif(d ->> 'exibicao', ''), case when d ->> 'tipo' = 'partido' then 'marca' else 'nada' end),`]],
  organizacao_resumo: [[`    'organizacao', apresentacao(null, c.organizacao_id, null),`,
    `    'organizacao', apresentacao(null, c.organizacao_id, null),
    'organizacao_nome', (select o.nome from organizacao o where o.id = c.organizacao_id),
    'exibicao', (select o.exibicao from organizacao o where o.id = c.organizacao_id),`]],
}

const cabeca = `-- Multiplica 27: a organização escolhe aparecer ou não (decisões D21 e D23). Onda A5.
-- O Partido passa a aceitar a marca ou nada; a Frente segue com a marca, o nome do responsável ou nada.
-- Só o Acesso total da organização muda a escolha (organizacao_ajustar). Frente criada sem exibição nasce com nada;
-- Partido criado sem exibição nasce com a marca.
-- Com nada, apresentacao e quem_ve não trazem nome, marca nem logo da organização. quem_ve continua dizendo, sem o nome,
-- que a coordenação da candidatura vê o cadastro (decisão D19). O partido do candidato continua na candidatura
-- (fora da Frente). Quem é membro da organização vê o nome dela em organizacao_resumo (organizacao_nome e exibicao).

alter table multiplica.organizacao drop constraint organizacao_regra_partido_frente;
-- Partido: sigla obrigatória e exibe a marca ou nada (nunca o responsável). Frente: nunca tem sigla.
alter table multiplica.organizacao add constraint organizacao_regra_partido_frente_exibicao check (
  (tipo = 'partido' and partido_sigla is not null and exibicao in ('marca', 'nada'))
  or (tipo = 'frente' and partido_sigla is null)
);
`
const partes = [cabeca]
for (const [f, pares] of Object.entries(mudadas)) partes.push(troca(D, f, pares))
gravar('../migracoes/202612061801_exibicao_organizacao.sql', partes)

const volta = [`-- Volta da 27. Para com partido_com_nada se algum Partido escolheu não aparecer: a volta não mostra de novo
-- quem escolheu não aparecer. Devolve a restrição e as funções com o texto exato da versão 4.

do $$
begin
  if exists (select 1 from multiplica.organizacao where tipo = 'partido' and exibicao <> 'marca') then
    raise exception using message = 'partido_com_nada',
      detail = 'Há Partido que escolheu não aparecer. Troque a exibição dele para a marca antes de voltar esta migração.';
  end if;
end $$;

alter table multiplica.organizacao drop constraint organizacao_regra_partido_frente_exibicao;
alter table multiplica.organizacao add constraint organizacao_regra_partido_frente check (
  (tipo = 'partido' and partido_sigla is not null and exibicao = 'marca')
  or (tipo = 'frente' and partido_sigla is null)
);
`]
for (const f of Object.keys(mudadas)) volta.push(original(D, f))
gravar('../voltas/202612061801_exibicao_organizacao.sql', volta)
console.log('1801 gerada:', Object.keys(mudadas).length, 'funções mudadas')
