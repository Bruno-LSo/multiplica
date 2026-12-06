-- Multiplica 02: tabelas de referência. Os dados entram pelas cargas em banco/cargas,
-- salvo rede_social, que é regra de formato e entra aqui.

create table multiplica.uf (
  sigla text primary key check (sigla ~ '^[A-Z]{2}$'),
  cod_ibge text not null unique check (cod_ibge ~ '^[1-5][0-9]$'),
  nome text not null,
  regiao text not null check (regiao in ('Norte', 'Nordeste', 'Sudeste', 'Sul', 'Centro-Oeste'))
);

create table multiplica.ddd (
  ddd text primary key check (ddd ~ '^[1-9][1-9]$'),
  uf text not null references multiplica.uf (sigla)
);

create table multiplica.municipio (
  cod_ibge text primary key check (cod_ibge ~ '^[1-5][0-9]{6}$'),
  nome text not null,
  nome_busca text generated always as (multiplica.sem_acento(nome)) stored,
  uf text not null references multiplica.uf (sigla),
  populacao integer check (populacao >= 0),
  regiao_imediata text,
  regiao_intermediaria text
);
create index municipio_uf_idx on multiplica.municipio (uf);
create index municipio_busca_trgm_idx on multiplica.municipio using gin (nome_busca extensions.gin_trgm_ops);
create index municipio_busca_prefixo_idx on multiplica.municipio (nome_busca text_pattern_ops);

create table multiplica.pais (
  iso2 text primary key check (iso2 ~ '^[A-Z]{2}$'),
  nome text not null,
  ddi text not null check (ddi ~ '^[1-9][0-9]{0,2}$'),
  digitos_min smallint not null,
  digitos_max smallint not null,
  ordem smallint not null,
  check (digitos_min >= 4 and digitos_min <= digitos_max),
  check (length(ddi) + digitos_max <= 15) -- E.164: até 15 dígitos com o código do país
);

create table multiplica.rede_social (
  chave text primary key check (chave ~ '^[a-z]+$'),
  nome text not null,
  prefixo text not null default '',          -- como a tela mostra o identificador (ex.: @)
  padrao text not null,                      -- regex do identificador já normalizado
  minusculo boolean not null default true,
  url_modelo text not null check (url_modelo like '%{id}%'),
  url_regex text not null,                   -- tira o identificador de um link da própria rede (grupo 1)
  dominios text[] not null,                  -- domínios da rede, para reconhecer link de outra rede
  regra_texto text not null,                 -- mensagem quando o formato não confere
  dica text not null,
  exemplo text not null,
  fonte_regra text not null,
  ordem smallint not null,
  ativa boolean not null default true
);

insert into multiplica.rede_social
  (chave, nome, prefixo, padrao, minusculo, url_modelo, url_regex, dominios, regra_texto, dica, exemplo, fonte_regra, ordem)
values
  ('instagram', 'Instagram', '@', '^[a-z0-9._]{1,30}$', true,
   'https://www.instagram.com/{id}/', '^(?:https?://)?(?:www\.|m\.)?instagram\.com/([^/?#]+)',
   array['instagram.com'], 'Use até 30 letras, números, ponto ou sublinhado.',
   'Nome de usuário, com ou sem @, ou o link do perfil.', '@maria.silva', 'Regra conferida pelo cérebro em 06/12/2026', 1),
  ('facebook', 'Facebook', '', '^([a-z0-9.]{5,50}|id:[0-9]{5,20})$', true,
   'https://www.facebook.com/{id}', '^(?:https?://)?(?:www\.|m\.|web\.)?(?:facebook|fb)\.com/(?:profile\.php\?id=([0-9]+)|([^/?#]+))',
   array['facebook.com', 'fb.com'], 'Use 5 ou mais letras, números ou ponto, ou cole o link do perfil.',
   'Copie o link do perfil no aplicativo: Perfil, depois Copiar link.', 'facebook.com/maria.silva', 'Regra conferida pelo cérebro em 06/12/2026', 2),
  ('tiktok', 'TikTok', '@', '^[a-z0-9._]{1,23}[a-z0-9_]$', true,
   'https://www.tiktok.com/@{id}', '^(?:https?://)?(?:www\.|m\.|vm\.)?tiktok\.com/@([^/?#]+)',
   array['tiktok.com'], 'Use de 2 a 24 letras, números, ponto ou sublinhado. Não termine com ponto.',
   'Nome de usuário com @ ou o link do perfil.', '@mariasilva', 'Regra conferida pelo cérebro em 06/12/2026', 3),
  ('x', 'X', '@', '^[a-z0-9_]{4,15}$', true,
   'https://x.com/{id}', '^(?:https?://)?(?:www\.|mobile\.)?(?:x|twitter)\.com/([^/?#]+)',
   array['x.com', 'twitter.com'], 'Use de 4 a 15 letras, números ou sublinhado.',
   'Nome de usuário com @ ou o link do perfil.', '@mariasilva', 'Regra conferida pelo cérebro em 06/12/2026', 4),
  ('youtube', 'YouTube', '@', '^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$', true,
   'https://www.youtube.com/@{id}', '^(?:https?://)?(?:www\.|m\.)?youtube\.com/@([^/?#]+)',
   array['youtube.com', 'youtu.be'], 'Use de 3 a 30 letras, números, ponto, hífen ou sublinhado. Comece e termine com letra ou número.',
   'Identificador do canal, que começa com @.', '@canaldamaria', 'Regra conferida pelo cérebro em 06/12/2026', 5),
  ('linkedin', 'LinkedIn', '', '^[a-z0-9-]{3,100}$', true,
   'https://www.linkedin.com/in/{id}', '^(?:https?://)?(?:[a-z]{2,3}\.)?linkedin\.com/in/([^/?#]+)',
   array['linkedin.com'], 'Use de 3 a 100 letras, números ou hífen.',
   'Link do perfil: linkedin.com/in/seu-nome.', 'linkedin.com/in/maria-silva', 'Regra conferida pelo cérebro em 06/12/2026', 6),
  ('kwai', 'Kwai', '@', '^(?=.*[a-z])[a-z0-9._]{5,20}$', true,
   'https://www.kwai.com/@{id}', '^(?:https?://)?(?:www\.|m\.)?kwai\.com/@([^/?#]+)',
   array['kwai.com', 'kwai.app'], 'Use de 5 a 20 letras, números, ponto ou sublinhado, com pelo menos 1 letra.',
   'Nome de usuário com @ ou o link do perfil.', '@mariasilva', 'Regra conferida pelo cérebro em 06/12/2026', 7),
  ('threads', 'Threads', '@', '^[a-z0-9._]{1,30}$', true,
   'https://www.threads.net/@{id}', '^(?:https?://)?(?:www\.)?threads\.(?:net|com)/@([^/?#]+)',
   array['threads.net', 'threads.com'], 'Use até 30 letras, números, ponto ou sublinhado.',
   'O mesmo usuário do Instagram.', '@maria.silva', 'Regra conferida pelo cérebro em 06/12/2026', 8),
  ('telegram', 'Telegram', '@', '^[a-z0-9_]{5,32}$', true,
   'https://t.me/{id}', '^(?:https?://)?(?:www\.)?(?:t|telegram)\.me/([^/?#]+)',
   array['t.me', 'telegram.me'], 'Use de 5 a 32 letras, números ou sublinhado.',
   'Nome de usuário: Configurações, depois Nome de usuário.', '@mariasilva', 'Regra conferida pelo cérebro em 06/12/2026', 9);

create table multiplica.partido (
  sigla text primary key check (sigla ~ '^[A-Za-zÀ-ÿ0-9 ]{2,20}$'),
  nome text not null,
  numero text not null unique check (numero ~ '^[1-9][0-9]$')
);

create table multiplica.cargo (
  chave text primary key check (chave ~ '^[a-z_]+$'),
  nome text not null,
  abrangencia text not null check (abrangencia in ('pais', 'uf', 'municipio', 'entidade')),
  ordem smallint not null
);

create table multiplica.segmento (
  chave text primary key check (chave ~ '^[a-z_]+$'),
  nome text not null,
  ordem smallint not null
);

create table multiplica.canal (
  chave text primary key check (chave ~ '^[a-z_]+$'),
  nome text not null
);

create table multiplica.tipo_gasto (
  chave text primary key check (chave ~ '^[a-z_]+$'),
  nome text not null,
  ordem smallint not null
);

create table multiplica.palavra_reservada (
  palavra text primary key check (palavra ~ '^[a-z0-9.-]+$')
);

-- Texto do consentimento, versionado por finalidade.
create table multiplica.termo (
  tipo text not null check (tipo in ('cadastro', 'mensagens', 'organizacao')),
  versao smallint not null check (versao >= 1),
  texto text not null,
  situacao text not null default 'a validar com advogado',
  vigente_desde timestamptz not null default now(),
  primary key (tipo, versao)
);
