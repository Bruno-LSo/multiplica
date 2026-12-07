-- Volta da 21. Tira as funções de meta, as colunas novas e devolve regiao_listar como estava na migração 12.
-- Antes da 21, nenhuma função gravava em meta: a volta apaga as metas gravadas pelas funções novas
-- (com criado_por ou removido_em). A meta da campanha (campanha.meta_pessoas) fica; meta_ate sai.

drop function if exists multiplica.meta_tirar(uuid, uuid);
drop function if exists multiplica.meta_gravar(uuid, jsonb);
drop function if exists multiplica.meta_listar(uuid);

create or replace function multiplica.regiao_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'nome', r.nome, 'nivel', r.nivel, 'pai', r.pai, 'cor', r.cor,
             'municipios', (select coalesce(jsonb_agg(jsonb_build_object('cod', rm.municipio_cod, 'excecao', rm.excecao)), '[]')
                              from regiao_municipio rm where rm.regiao_id = r.id),
             'pessoas', metrica_valor(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, 'rede_total',
                                      jsonb_build_object('regiao', r.id)))
           order by r.nivel, r.nome)
      from regiao r where r.campanha_id = c.campanha_id), '[]'::jsonb);
end $$;

drop function if exists multiplica.meta_filtro(text, text);
delete from multiplica.meta where criado_por is not null or removido_em is not null;
drop index if exists multiplica.meta_alvo_vigente;
alter table multiplica.meta drop column removido_em;
alter table multiplica.meta drop column criado_em;
alter table multiplica.meta drop column criado_por;
alter table multiplica.campanha drop column meta_ate;
