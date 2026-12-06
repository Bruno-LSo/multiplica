-- Volta da 19. Devolve no_escopo como estava na migração 11.
create or replace function multiplica.no_escopo(c multiplica.contexto, p_pessoa uuid)
returns boolean language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select p_pessoa = c.pessoa_id
      or exists (select 1 from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
                  where x.id = p_pessoa)
$$;
