-- Multiplica 19: no_escopo nunca devolve nulo.
-- Antes, com acesso sem pessoa ligada (pessoa_id nulo), "p_pessoa = c.pessoa_id" dava nulo; com a pessoa fora da
-- área, o resultado era nulo, e exigir_escopo deixava passar ("if not nulo" não entra). Achado na prova 12:
-- um acesso sem pessoa ligada abria a ficha de pessoa de outra campanha pelo id.
create or replace function multiplica.no_escopo(c multiplica.contexto, p_pessoa uuid)
returns boolean language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select coalesce(p_pessoa = c.pessoa_id, false)
      or exists (select 1 from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
                  where x.id = p_pessoa)
$$;
