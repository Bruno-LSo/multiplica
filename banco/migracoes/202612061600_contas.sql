-- Multiplica 14: login próprio (PROJETO.md, seção 8). Tabelas conta, sessao, plataforma_admin e palavra_senha.
-- membro.usuario passa a apontar para conta.id. A troca só roda com membro vazia (em produção está vazia).
-- A organização passa a enxergar tudo (seção 8.6): o Acesso total dela vê dado pessoal, edita e vê gastos;
-- a organização pode ter perfis próprios; o perfil fixo "Organização (só números)" segue sem dado pessoal.

do $$
begin
  if exists (select 1 from multiplica.membro) then
    raise exception 'membro_nao_vazio'
      using detail = 'multiplica.membro tem linhas ligadas a auth.users. A troca para conta só roda com a tabela vazia.';
  end if;
end $$;

-- Conta de login da Multiplica. Senha com crypt e gen_salt('bf', 10). O hash nunca sai em função nenhuma.
create table multiplica.conta (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and length(email) between 6 and 120),
  nome text not null check (length(nome) between 5 and 80),
  senha_hash text not null check (senha_hash ~ '^\$2[abxy]\$[0-9]{2}\$'),
  trocar_senha boolean not null default true,
  ativo boolean not null default true,
  falhas smallint not null default 0 check (falhas between 0 and 5),
  bloqueada_ate timestamptz,
  ultimo_acesso timestamptz,
  criada_por uuid references multiplica.conta (id),
  criada_em timestamptz not null default now()
);

-- Sessão: o banco guarda só o hash sha256 do token. Vale 12 horas sem uso e 7 dias no total.
create table multiplica.sessao (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  conta_id uuid not null references multiplica.conta (id),
  criada_em timestamptz not null default now(),
  usada_em timestamptz not null default now(),
  expira_em timestamptz not null,
  encerrada_em timestamptz,
  origem_hash text check (origem_hash ~ '^[0-9a-f]{64}$'),
  constraint sessao_7_dias check (expira_em <= criada_em + interval '7 days')
);
create index sessao_conta_idx on multiplica.sessao (conta_id) where encerrada_em is null;

-- Administrador da plataforma inteira (decisão D16: números e histórico de tudo).
create table multiplica.plataforma_admin (
  conta_id uuid primary key references multiplica.conta (id),
  criada_em timestamptz not null default now(),
  criada_por uuid references multiplica.conta (id)
);

-- Lista de palavras da senha inicial. Carga em cargas/0400_palavra_senha.sql. ordem vai de 1 ao total, sem buraco.
create table multiplica.palavra_senha (
  ordem integer primary key check (ordem > 0),
  palavra text not null unique check (palavra ~ '^[a-z]{4,7}$')
);

-- Histórico de login: a conta que fez a ação (entrada, falha, bloqueio, troca e senha nova). Nunca a senha.
alter table multiplica.auditoria add column conta_id uuid references multiplica.conta (id);
create index auditoria_conta_idx on multiplica.auditoria (conta_id, quando desc) where conta_id is not null;

alter table multiplica.membro drop constraint membro_usuario_fkey;
alter table multiplica.membro add constraint membro_usuario_fkey foreign key (usuario) references multiplica.conta (id);

-- Perfis da organização: Acesso total vê tudo; perfis próprios seguem ver_dados_pessoais, editar e financeiro;
-- "Organização (só números)" nunca recebe dado pessoal. Perfil de organização não prende a rede nem a região.
alter table multiplica.perfil drop constraint perfil_organizacao_so_numeros;
update multiplica.perfil set ver_dados_pessoais = true, editar = true, financeiro = true
 where organizacao_id is not null and tipo = 'acesso_total';
update multiplica.perfil set nome = 'Organização (só números)'
 where organizacao_id is not null and tipo = 'organizacao' and fixo;
alter table multiplica.perfil add constraint perfil_organizacao_regras check (
  organizacao_id is null or (
    tipo in ('acesso_total', 'organizacao', 'personalizado') and not so_propria_rede and not preso_a_regiao
    and (tipo <> 'acesso_total' or (ver_dados_pessoais and editar and financeiro))
    and (tipo <> 'organizacao' or not (ver_dados_pessoais or editar or financeiro))));

create or replace function multiplica.organizacao_criada()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  insert into link (slug, organizacao_id, tipo, rotulo) values (new.slug, new.id, 'candidatura', 'Convite de candidatura');
  insert into perfil (organizacao_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, fixo) values
    (new.id, 'Acesso total', 'acesso_total', array['candidaturas', 'convites', 'acessos', 'marca', 'historico'], true, true, true, true),
    (new.id, 'Organização (só números)', 'organizacao', array['candidaturas'], false, false, false, true);
  return new;
end $$;

-- Contexto do login: a conta que chama e, quando a organização abre uma candidatura dela, a organização.
alter type multiplica.contexto add attribute via_organizacao uuid;
alter type multiplica.contexto add attribute conta_id uuid;
