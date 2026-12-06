-- Multiplica 03: quem comanda. Organização (Partido ou Frente), campanha e o vínculo entre as duas.

create table multiplica.organizacao (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('partido', 'frente')),
  nome text not null check (length(nome) between 3 and 80),
  partido_sigla text references multiplica.partido (sigla),
  exibicao text not null check (exibicao in ('marca', 'responsavel', 'nada')),
  marca_nome text check (length(marca_nome) between 2 and 80),
  marca_logo text check (length(marca_logo) <= 300),
  responsavel_nome text check (length(responsavel_nome) between 5 and 80),
  slug text not null unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  -- Partido: sigla obrigatória e exibe a marca. Frente: nunca tem sigla.
  constraint organizacao_regra_partido_frente check (
    (tipo = 'partido' and partido_sigla is not null and exibicao = 'marca')
    or (tipo = 'frente' and partido_sigla is null)
  ),
  constraint organizacao_marca_tem_nome check (exibicao <> 'marca' or marca_nome is not null),
  constraint organizacao_responsavel_tem_nome check (exibicao <> 'responsavel' or responsavel_nome is not null)
);

create table multiplica.campanha (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 5 and 80),
  nome_urna text not null check (length(nome_urna) between 2 and 30),
  cargo text not null references multiplica.cargo (chave),
  numero text check (numero ~ '^[0-9]{2,5}$'),
  partido_sigla text references multiplica.partido (sigla),
  eleicao_ano smallint not null check (eleicao_ano between 2024 and 2100),
  ufs text[] not null default '{}',
  municipio_cod text references multiplica.municipio (cod_ibge),
  slug text not null unique,
  meta_pessoas integer check (meta_pessoas > 0),
  niveis_regiao text[] not null default array['Região', 'Sub-região', 'Polo'],
  campos_cadastro text[] not null default '{}',
  situacao text not null default 'ativa' check (situacao in ('ativa', 'suspensa', 'encerrada')),
  criado_em timestamptz not null default now(),
  check (cardinality(niveis_regiao) between 1 and 3),
  check (campos_cadastro <@ array['email', 'cpf', 'nascimento', 'segmento', 'endereco', 'titulo', 'redes']::text[])
);

create table multiplica.organizacao_campanha (
  organizacao_id uuid not null references multiplica.organizacao (id),
  campanha_id uuid not null references multiplica.campanha (id),
  desde date not null default current_date,
  ate date,
  situacao text not null default 'ativa' check (situacao in ('ativa', 'encerrada')),
  primary key (organizacao_id, campanha_id),
  check (ate is null or ate >= desde)
);
create index organizacao_campanha_campanha_idx on multiplica.organizacao_campanha (campanha_id);
