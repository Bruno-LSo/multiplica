-- integracao/base.sql
-- O que o Supabase já traz e a Multiplica usa: papéis, limites de tempo, schemas extensions, auth e vault.
-- Papéis e limites copiados de supabase/postgres (migrations/db), lidos em 24/12/2026. Só para o banco local.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'postgres') then
    create role postgres nosuperuser createdb createrole login replication bypassrls;
    create role anon nologin noinherit;
    create role authenticated nologin noinherit;
    create role service_role nologin noinherit bypassrls;
    create role authenticator login noinherit;
    grant anon, authenticated, service_role to authenticator;
    grant anon, authenticated, service_role to postgres;
    alter role anon set statement_timeout = '3s';
    alter role authenticated set statement_timeout = '8s';
    alter role authenticator set statement_timeout = '8s';
    alter role authenticator set lock_timeout = '8s';
    alter role postgres set search_path = public, extensions;
  end if;
end $$;
create schema extensions authorization postgres;
create schema auth;
create schema vault;
grant usage on schema extensions, auth to anon, authenticated, service_role;
grant usage on schema auth, vault to postgres;
create extension pgcrypto schema extensions;
create extension unaccent schema extensions;
create extension pg_trgm schema extensions;
create table auth.users (id uuid primary key, email text unique);
grant all on auth.users to postgres;
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant execute on function auth.uid() to postgres, anon, authenticated, service_role;
-- a chave do CPF de teste, no lugar do Vault
create table vault.decrypted_secrets (name text primary key, decrypted_secret text not null);
insert into vault.decrypted_secrets values ('multiplica_cpf', 'chave-de-teste-local-nao-usar-em-producao');
grant select on vault.decrypted_secrets to postgres;
