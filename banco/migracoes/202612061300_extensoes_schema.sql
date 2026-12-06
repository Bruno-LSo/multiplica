-- Multiplica 01: extensões e schema próprio.
-- No Arquivologia, pgcrypto, unaccent e pg_trgm já estão em "extensions". ltree entra agora.
create extension if not exists ltree with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create schema if not exists multiplica;
comment on schema multiplica is 'Multiplica: rede de apoio de campanhas. Acesso só por funções.';

-- Ninguém de fora cria nada no schema. O acesso às funções é dado na migração de permissões.
revoke all on schema multiplica from public;
grant usage on schema multiplica to anon, authenticated, service_role;

-- Erro com código estável. A mensagem em português vai no "detail".
-- Volátil de propósito: imutável com argumento fixo seria calculada pelo planejador antes da hora.
create or replace function multiplica.erro(p_codigo text, p_mensagem text)
returns void language plpgsql volatile
set search_path = pg_catalog
as $$
begin
  raise exception using errcode = 'P0001', message = p_codigo, detail = p_mensagem;
end $$;

-- Maiúsculo e minúsculo por tabela própria: o resultado não depende do locale do banco.
create or replace function multiplica.minusculo(p text)
returns text language sql immutable parallel safe
set search_path = pg_catalog
as $$
  select translate(p,
    'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞ',
    'abcdefghijklmnopqrstuvwxyzàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþ')
$$;

create or replace function multiplica.maiusculo(p text)
returns text language sql immutable parallel safe
set search_path = pg_catalog
as $$
  select translate(p,
    'abcdefghijklmnopqrstuvwxyzàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþ',
    'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞ')
$$;

-- Texto de busca: sem acento e minúsculo. unaccent com dicionário fixo para poder ser imutável.
create or replace function multiplica.sem_acento(p text)
returns text language sql immutable parallel safe
set search_path = pg_catalog
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, '')))
$$;
