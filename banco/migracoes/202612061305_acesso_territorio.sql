-- Multiplica 06: acesso (perfil e membro), território (região) e contato feito.

create table multiplica.perfil (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid references multiplica.campanha (id),
  organizacao_id uuid references multiplica.organizacao (id),
  nome text not null check (length(nome) between 3 and 40),
  tipo text not null check (tipo in ('acesso_total', 'lideranca', 'organizacao', 'personalizado')),
  destinos text[] not null default '{}',
  ver_dados_pessoais boolean not null default false,
  editar boolean not null default false,
  financeiro boolean not null default false,
  so_propria_rede boolean not null default false,
  preso_a_regiao boolean not null default false,
  fixo boolean not null default false,
  constraint perfil_dono_unico check ((campanha_id is null) <> (organizacao_id is null)),
  constraint perfil_organizacao_so_numeros check (
    organizacao_id is null or (tipo in ('acesso_total', 'organizacao') and not ver_dados_pessoais and not financeiro)
  ),
  constraint perfil_destinos_validos check (destinos <@ array[
    'inicio', 'pessoas', 'mapa', 'convites', 'minha_rede', 'equipe', 'gastos', 'simular',
    'planilhas', 'historico', 'ajustes', 'candidaturas', 'acessos', 'marca']::text[])
);
create unique index perfil_nome_campanha on multiplica.perfil (campanha_id, nome) where campanha_id is not null;
create unique index perfil_nome_organizacao on multiplica.perfil (organizacao_id, nome) where organizacao_id is not null;

create table multiplica.regiao (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  nome text not null check (length(nome) between 2 and 60),
  nivel smallint not null check (nivel between 0 and 2),
  pai uuid references multiplica.regiao (id),
  cor text check (cor ~ '^#[0-9a-f]{6}$'),
  check ((nivel = 0) = (pai is null))
);
create index regiao_campanha_idx on multiplica.regiao (campanha_id);

create table multiplica.regiao_municipio (
  regiao_id uuid not null references multiplica.regiao (id),
  municipio_cod text not null references multiplica.municipio (cod_ibge),
  excecao boolean not null default false,
  primary key (regiao_id, municipio_cod)
);

create table multiplica.membro (
  id uuid primary key default gen_random_uuid(),
  usuario uuid not null references auth.users (id),
  campanha_id uuid references multiplica.campanha (id),
  organizacao_id uuid references multiplica.organizacao (id),
  perfil_id uuid not null references multiplica.perfil (id),
  regiao_id uuid references multiplica.regiao (id),
  pessoa_id uuid references multiplica.pessoa (id),
  criado_por uuid references multiplica.membro (id),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  constraint membro_dono_unico check ((campanha_id is null) <> (organizacao_id is null)),
  constraint membro_organizacao_sem_pessoa check (organizacao_id is null or (pessoa_id is null and regiao_id is null))
);
create unique index membro_usuario_campanha on multiplica.membro (usuario, campanha_id) where campanha_id is not null;
create unique index membro_usuario_organizacao on multiplica.membro (usuario, organizacao_id) where organizacao_id is not null;
create index membro_usuario_idx on multiplica.membro (usuario);

alter table multiplica.link
  add constraint link_perfil_fk foreign key (perfil_id) references multiplica.perfil (id),
  add constraint link_criado_por_fk foreign key (criado_por) references multiplica.membro (id);

create table multiplica.contato_feito (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  pessoa_id uuid not null references multiplica.pessoa (id),
  por_membro uuid not null references multiplica.membro (id),
  tipo text not null check (tipo in ('mensagem', 'ligacao', 'visita', 'evento')),
  resultado text not null check (resultado in ('respondeu', 'sem_resposta', 'confirmou_apoio', 'numero_errado', 'pediu_para_sair')),
  quando timestamptz not null default now()
);
create index contato_feito_pessoa_idx on multiplica.contato_feito (pessoa_id);
create index contato_feito_campanha_idx on multiplica.contato_feito (campanha_id, quando desc);
