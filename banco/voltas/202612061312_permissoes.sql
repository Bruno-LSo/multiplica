-- Volta da 13. Tira as permissões dadas e desliga o RLS. As funções e tabelas saem nas voltas anteriores.
alter function multiplica.metricas() security invoker;
revoke execute on all functions in schema multiplica from anon, authenticated;
alter default privileges in schema multiplica grant execute on functions to public;

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'multiplica' loop
    execute format('alter table multiplica.%I disable row level security', t.tablename);
  end loop;
end $$;
