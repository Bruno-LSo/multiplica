-- Volta da 14. Só roda sem acesso em membro e sem perfil próprio de organização: a volta não apaga dado de campanha.
-- O histórico de login (auditoria.conta_id), as contas, as sessões e a lista de palavras saem.
do $$
begin
  if exists (select 1 from multiplica.membro) then
    raise exception 'membro_nao_vazio'
      using detail = 'multiplica.membro tem linhas ligadas a conta. A volta só roda com a tabela vazia.';
  end if;
  if exists (select 1 from multiplica.perfil where organizacao_id is not null and tipo = 'personalizado') then
    raise exception 'perfil_de_organizacao'
      using detail = 'Há perfil próprio de organização. A regra antiga não aceita: tire os perfis antes da volta.';
  end if;
end $$;

alter type multiplica.contexto drop attribute conta_id;
alter type multiplica.contexto drop attribute via_organizacao;

create or replace function multiplica.organizacao_criada()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  insert into link (slug, organizacao_id, tipo, rotulo) values (new.slug, new.id, 'candidatura', 'Convite de candidatura');
  insert into perfil (organizacao_id, nome, tipo, destinos, fixo) values
    (new.id, 'Acesso total', 'acesso_total', array['candidaturas', 'convites', 'acessos', 'marca', 'historico'], true),
    (new.id, 'Organização', 'organizacao', array['candidaturas'], true);
  return new;
end $$;

alter table multiplica.perfil drop constraint perfil_organizacao_regras;
update multiplica.perfil set ver_dados_pessoais = false, editar = false, financeiro = false
 where organizacao_id is not null and tipo = 'acesso_total';
update multiplica.perfil set nome = 'Organização'
 where organizacao_id is not null and tipo = 'organizacao' and fixo;
alter table multiplica.perfil add constraint perfil_organizacao_so_numeros check (
    organizacao_id is null or (tipo in ('acesso_total', 'organizacao') and not ver_dados_pessoais and not financeiro)
  );

alter table multiplica.membro drop constraint membro_usuario_fkey;
alter table multiplica.membro add constraint membro_usuario_fkey foreign key (usuario) references auth.users (id);

drop index if exists multiplica.auditoria_conta_idx;
alter table multiplica.auditoria drop column conta_id;

drop table multiplica.palavra_senha;
drop table multiplica.plataforma_admin;
drop table multiplica.sessao;
drop table multiplica.conta;
