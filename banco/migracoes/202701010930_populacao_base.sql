-- Multiplica 70: a base da população dos municípios, num lugar só. populacao_base diz o ano, a fonte e a soma oficial; a linha do
-- maior ano é a que está em uso, e municipio.populacao traz os valores dela. A troca anual é banco/cargas/populacao_anual.py.
-- populacao_listar entrega à tela o ano, a fonte e a população dos municípios de 1 UF.

create table multiplica.populacao_base (
  ano smallint primary key check (ano between 2022 and 2100),
  publicada_em date not null,
  fonte text not null check (length(fonte) between 3 and 120),
  endereco text not null check (length(endereco) <= 300),
  municipios integer not null check (municipios > 0),
  soma bigint not null check (soma > 0)
);
alter table multiplica.populacao_base enable row level security;
revoke all on multiplica.populacao_base from public, anon, authenticated;

create function multiplica.populacao_listar(p_acesso uuid, p_uf text) returns jsonb
 language plpgsql volatile security definer
 set search_path to 'multiplica', 'extensions', 'pg_temp'
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  if not exists (select 1 from uf where sigla = upper(btrim(p_uf))) then
    perform erro('uf_invalida', 'Escolha o estado na lista.');
  end if;
  return (select jsonb_build_object('ano', b.ano, 'fonte', b.fonte, 'endereco', b.endereco, 'publicada_em', b.publicada_em, 'uf', upper(btrim(p_uf)),
                   'municipios', (select jsonb_object_agg(m.cod_ibge, m.populacao) from municipio m where m.uf = upper(btrim(p_uf))))
            from populacao_base b order by b.ano desc limit 1);
end $$;
revoke execute on function multiplica.populacao_listar(uuid, text) from public;
grant execute on function multiplica.populacao_listar(uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
