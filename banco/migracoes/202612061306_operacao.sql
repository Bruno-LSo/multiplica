-- Multiplica 07: operação. Meta, gasto, pagamento, simulação, resumo diário, auditoria e limite de tentativas.

create table multiplica.meta (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  alvo_tipo text not null check (alvo_tipo in ('campanha', 'regiao', 'municipio', 'pessoa')),
  alvo_id text,
  pessoas integer not null check (pessoas > 0),
  ate date,
  check ((alvo_tipo = 'campanha') = (alvo_id is null))
);
create index meta_campanha_idx on multiplica.meta (campanha_id);

create table multiplica.gasto (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  pessoa_id uuid references multiplica.pessoa (id),
  tipo_gasto text not null references multiplica.tipo_gasto (chave),
  valor_combinado numeric(12, 2) not null check (valor_combinado >= 0),
  contrato_arquivo text check (length(contrato_arquivo) <= 300),
  lancado_spce boolean not null default false,
  registrado_por uuid not null references multiplica.membro (id),
  aprovado_por uuid references multiplica.membro (id),
  aprovado_em timestamptz,
  criado_em timestamptz not null default now(),
  constraint gasto_quem_registra_nao_aprova check (aprovado_por is null or aprovado_por <> registrado_por),
  constraint gasto_aprovacao_completa check ((aprovado_por is null) = (aprovado_em is null))
);
create index gasto_campanha_idx on multiplica.gasto (campanha_id);

create table multiplica.pagamento (
  id uuid primary key default gen_random_uuid(),
  gasto_id uuid not null references multiplica.gasto (id),
  data date not null,
  valor numeric(12, 2) not null check (valor > 0),
  forma text not null check (forma in ('pix', 'transferencia', 'boleto', 'cheque', 'especie')),
  comprovante_arquivo text check (length(comprovante_arquivo) <= 300),
  registrado_por uuid references multiplica.membro (id),
  criado_em timestamptz not null default now()
);
create index pagamento_gasto_idx on multiplica.pagamento (gasto_id);

-- Simular votos: aliados e cenários, como no protótipo.
create table multiplica.aliado (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  nome text not null check (length(nome) between 3 and 80),
  cargo text check (length(cargo) <= 40),
  municipio_cod text references multiplica.municipio (cod_ibge),
  base integer not null default 0 check (base >= 0),
  forca text not null check (forca in ('forte', 'media', 'fraca')),
  relacao text not null check (relacao in ('mesmo_partido', 'federacao', 'outro_partido', 'sem_partido')),
  criado_em timestamptz not null default now()
);

create table multiplica.cenario (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  tipo text not null check (tipo in ('quociente', 'aliancas', 'dobradinha', 'meta')),
  nome text not null check (length(nome) between 3 and 60),
  parametros jsonb not null default '{}',
  criado_por uuid references multiplica.membro (id),
  criado_em timestamptz not null default now()
);

-- Pessoas ativas por dia de entrada e município. Mantida por gatilho.
create table multiplica.resumo_dia (
  campanha_id uuid not null references multiplica.campanha (id),
  dia date not null,
  municipio_cod text not null references multiplica.municipio (cod_ibge),
  entradas integer not null default 0 check (entradas >= 0),
  confirmados integer not null default 0 check (confirmados >= 0),
  primary key (campanha_id, dia, municipio_cod),
  check (confirmados <= entradas)
);

-- Só inclusão. Gatilho recusa alteração, exclusão e truncate.
create table multiplica.auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  membro uuid references multiplica.membro (id),
  campanha_id uuid references multiplica.campanha (id),
  organizacao_id uuid references multiplica.organizacao (id),
  acao text not null,
  alvo_tipo text,
  alvo_id text,
  detalhe jsonb not null default '{}'
);
create index auditoria_campanha_idx on multiplica.auditoria (campanha_id, quando desc);
create index auditoria_organizacao_idx on multiplica.auditoria (organizacao_id, quando desc);

create or replace function multiplica.auditoria_recusa()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  perform multiplica.erro('auditoria_so_inclusao', 'O histórico só aceita inclusão. Nada é alterado nem apagado.');
  return null;
end $$;

create trigger auditoria_sem_alteracao before update or delete on multiplica.auditoria
  for each row execute function multiplica.auditoria_recusa();
create trigger auditoria_sem_truncate before truncate on multiplica.auditoria
  for each statement execute function multiplica.auditoria_recusa();

-- Limite das funções públicas, por origem (só o hash) e janela de 10 minutos.
create table multiplica.tentativa (
  origem_hash text not null check (origem_hash ~ '^[0-9a-f]{64}$'),
  funcao text not null,
  janela timestamptz not null,
  quantas integer not null default 1,
  primary key (origem_hash, funcao, janela)
);
create index tentativa_janela_idx on multiplica.tentativa (janela);

-- Pedido do titular (LGPD, art. 18; Resolução TSE 23.610, arts. 10 e 33). Prazo de atendimento: 48 horas.
-- parar_mensagens e revogar_organizacao valem na hora e entram já atendidos (atendido_por nulo: atendimento automático).
-- excluir fica aberto até a campanha atender: a pessoa é anonimizada e o nó fica na rede.
-- Só inclusão e o registro do atendimento. Gatilho recusa outra alteração, exclusão e truncate.
create table multiplica.pedido_titular (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references multiplica.campanha (id),
  pessoa_id uuid not null references multiplica.pessoa (id),
  tipo text not null check (tipo in ('excluir', 'parar_mensagens', 'revogar_organizacao')),
  pedido_em timestamptz not null default now(),
  prazo_em timestamptz not null,
  atendido_em timestamptz,
  atendido_por uuid references multiplica.membro (id),
  origem_hash text check (origem_hash ~ '^[0-9a-f]{64}$'),
  constraint pedido_prazo_48h check (prazo_em = pedido_em + interval '48 hours'),
  constraint pedido_atendido_por_com_data check (atendido_por is null or atendido_em is not null)
);
create index pedido_titular_aberto_idx on multiplica.pedido_titular (campanha_id, prazo_em) where atendido_em is null;
create index pedido_titular_pessoa_idx on multiplica.pedido_titular (pessoa_id);

create or replace function multiplica.pedido_titular_regras()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.pedido_em := coalesce(new.pedido_em, now());
    new.prazo_em := new.pedido_em + interval '48 hours';
    return new;
  end if;
  if tg_op = 'UPDATE' and old.atendido_em is null and new.atendido_em is not null
     and (new.id, new.campanha_id, new.pessoa_id, new.tipo, new.pedido_em, new.prazo_em, new.origem_hash)
         is not distinct from (old.id, old.campanha_id, old.pessoa_id, old.tipo, old.pedido_em, old.prazo_em, old.origem_hash) then
    return new;
  end if;
  perform multiplica.erro('pedido_so_inclusao', 'O pedido do titular só aceita inclusão e o registro do atendimento.');
  return null;
end $$;

create trigger pedido_titular_regras before insert or update or delete on multiplica.pedido_titular
  for each row execute function multiplica.pedido_titular_regras();
create trigger pedido_titular_sem_truncate before truncate on multiplica.pedido_titular
  for each statement execute function multiplica.pedido_titular_regras();
