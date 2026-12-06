-- Multiplica 04: pessoas e rede. Cadastro por campanha: uma campanha nunca vê a outra.

create table multiplica.pessoa (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,  -- rótulo curto do nó no caminho
  campanha_id uuid not null references multiplica.campanha (id),
  nome text not null,
  nome_busca text not null,
  pais_iso2 text not null default 'BR' references multiplica.pais (iso2),
  celular_e164 text check (celular_e164 ~ '^\+[1-9][0-9]{3,14}$'),  -- E.164: 5 a 15 dígitos; nulo só na pessoa anonimizada
  celular_confirmado_em timestamptz,
  email text check (length(email) <= 120),
  cpf_cifrado bytea,
  cpf_hash text check (cpf_hash ~ '^[0-9a-f]{64}$'),
  nascimento date,
  segmento text references multiplica.segmento (chave),
  cep text check (cep ~ '^[0-9]{8}$'),
  logradouro text check (length(logradouro) <= 120),
  numero text check (numero ~ '^[0-9]{1,6}$'),
  sem_numero boolean not null default false,
  complemento text check (length(complemento) <= 40),
  bairro text check (length(bairro) <= 80),
  municipio_cod text not null references multiplica.municipio (cod_ibge),
  uf text not null references multiplica.uf (sigla),
  titulo_eleitor text check (titulo_eleitor ~ '^[0-9]{12}$'),
  zona text check (zona ~ '^[0-9]{1,4}$'),
  secao text check (secao ~ '^[0-9]{1,4}$'),
  papel text not null default 'apoiador' check (papel in ('candidato', 'coordenacao', 'lideranca', 'apoiador')),
  indicado_por uuid references multiplica.pessoa (id),
  caminho extensions.ltree not null,
  nivel smallint not null check (nivel >= 0),
  fonte_inicial uuid references multiplica.pessoa (id),
  canal text references multiplica.canal (chave),
  link_slug text,                                -- chave estrangeira criada com a tabela link
  situacao text not null default 'pendente' check (situacao in ('pendente', 'confirmado')),
  entrada_em timestamptz not null default now(),
  removido_em timestamptz,
  constraint pessoa_celular_ou_anonimizada check (celular_e164 is not null or (removido_em is not null and nome = 'Pessoa removida')),
  constraint pessoa_cpf_par check ((cpf_cifrado is null) = (cpf_hash is null)),
  constraint pessoa_numero_ou_sem check (not (sem_numero and numero is not null)),
  constraint pessoa_nao_se_indica check (indicado_por is null or indicado_por <> id),
  constraint pessoa_celular_unico unique (campanha_id, celular_e164),
  constraint pessoa_email_unico unique (campanha_id, email),
  constraint pessoa_cpf_unico unique (campanha_id, cpf_hash)
);
create index pessoa_caminho_gist on multiplica.pessoa using gist (caminho);
create index pessoa_campanha_entrada_idx on multiplica.pessoa (campanha_id, entrada_em desc);
create index pessoa_campanha_municipio_idx on multiplica.pessoa (campanha_id, municipio_cod);
create index pessoa_indicado_por_idx on multiplica.pessoa (indicado_por);
create index pessoa_fonte_idx on multiplica.pessoa (fonte_inicial);
create index pessoa_busca_trgm_idx on multiplica.pessoa using gin (nome_busca extensions.gin_trgm_ops);

create table multiplica.pessoa_rede (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  pessoa_id uuid not null references multiplica.pessoa (id),
  rede text not null references multiplica.rede_social (chave),
  identificador text not null,
  criado_em timestamptz not null default now(),
  constraint pessoa_rede_unica unique (campanha_id, rede, identificador),
  constraint pessoa_rede_uma_por_rede unique (pessoa_id, rede)
);

create table multiplica.consentimento (
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references multiplica.pessoa (id),
  tipo text not null check (tipo in ('cadastro', 'mensagens', 'organizacao')),
  termo_versao smallint not null,
  aceito_em timestamptz not null default now(),
  link_slug text,
  origem_hash text check (origem_hash ~ '^[0-9a-f]{64}$'),
  revogado_em timestamptz,
  foreign key (tipo, termo_versao) references multiplica.termo (tipo, versao)
);
create unique index consentimento_vigente_unico on multiplica.consentimento (pessoa_id, tipo) where revogado_em is null;
