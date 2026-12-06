-- Multiplica 05: links de convite. O slug é único em toda a plataforma.
-- O slug muda em cascata: a exclusão a pedido do titular troca o slug pessoal, que sai do nome.

create table multiplica.link (
  slug text primary key,
  campanha_id uuid references multiplica.campanha (id),
  organizacao_id uuid references multiplica.organizacao (id),
  dono_pessoa uuid references multiplica.pessoa (id),
  tipo text not null check (tipo in ('pessoal', 'nomeado', 'equipe', 'candidatura')),
  rotulo text check (length(rotulo) between 2 and 60),
  perfil_id uuid,                                 -- chave estrangeira criada com a tabela perfil
  validade timestamptz,
  ativo boolean not null default true,
  criado_por uuid,                                -- membro; chave estrangeira criada com a tabela membro
  criado_em timestamptz not null default now(),
  constraint link_campanha_obrigatoria check (tipo = 'candidatura' or campanha_id is not null),
  constraint link_pessoal_tem_dono check (tipo <> 'pessoal' or dono_pessoa is not null),
  constraint link_candidatura_tem_organizacao check (tipo <> 'candidatura' or (organizacao_id is not null and campanha_id is null)),
  constraint link_equipe_tem_perfil check (tipo <> 'equipe' or perfil_id is not null)
);
create unique index link_pessoal_unico on multiplica.link (dono_pessoa) where tipo = 'pessoal';
create index link_campanha_idx on multiplica.link (campanha_id);

alter table multiplica.pessoa
  add constraint pessoa_link_slug_fk foreign key (link_slug) references multiplica.link (slug) on update cascade;
alter table multiplica.consentimento
  add constraint consentimento_link_slug_fk foreign key (link_slug) references multiplica.link (slug) on update cascade;

-- Uma linha por link por dia. Conta sem guardar quem visitou.
create table multiplica.link_dia (
  slug text not null references multiplica.link (slug) on update cascade,
  dia date not null,
  visitas integer not null default 0 check (visitas >= 0),
  cadastros integer not null default 0 check (cadastros >= 0),
  primary key (slug, dia)
);
