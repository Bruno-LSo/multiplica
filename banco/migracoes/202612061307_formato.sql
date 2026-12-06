-- Multiplica 08: regras de formato. Uma função por regra. Os gatilhos chamam as funções antes de gravar,
-- então o banco nunca grava dado fora do formato. Erro: código estável na mensagem, texto em português no detail.

create or replace function multiplica.digitos(p text)
returns text language sql immutable parallel safe
set search_path = pg_catalog
as $$ select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') $$;

-- Nome: 2 palavras ou mais; letras, espaço, apóstrofo e hífen; de 5 a 80 caracteres;
-- iniciais maiúsculas e preposição minúscula.
create or replace function multiplica.norm_nome(p text)
returns text language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  letras constant text := 'A-Za-zÀ-ÖØ-öø-ÿĀ-ſ';
  ligacao constant text[] := array['da', 'das', 'de', 'des', 'di', 'do', 'dos', 'du', 'e', 'em',
                                   'na', 'no', 'nas', 'nos', 'van', 'von', 'der', 'del', 'la', 'le'];
  v text;
  partes text[];
  saida text[] := '{}';
  w text;
begin
  v := regexp_replace(btrim(coalesce(p, '')), '[’`´]', '''', 'g');
  v := regexp_replace(v, '\s+', ' ', 'g');
  if v = '' then
    perform erro('nome_vazio', 'Digite o seu nome.');
  end if;
  if v !~ ('^[' || letras || ''' -]+$') then
    perform erro('nome_caractere', 'Use só letras, espaço, apóstrofo e hífen no nome.');
  end if;
  partes := string_to_array(minusculo(v), ' ');
  if cardinality(partes) < 2 then
    perform erro('nome_incompleto', 'Digite nome e sobrenome.');
  end if;
  for i in 1 .. cardinality(partes) loop
    w := partes[i];
    if w !~ ('[' || letras || ']') then
      perform erro('nome_caractere', 'Use só letras, espaço, apóstrofo e hífen no nome.');
    end if;
    if i > 1 and w = any (ligacao) then
      saida := saida || w;
    else
      saida := saida || (select string_agg(maiusculo(left(x, 1)) || substr(x, 2), '-' order by n)
                           from unnest(string_to_array(w, '-')) with ordinality as t (x, n));
    end if;
  end loop;
  v := array_to_string(saida, ' ');
  if length(v) not between 5 and 80 then
    perform erro('nome_tamanho', 'O nome tem de 5 a 80 caracteres.');
  end if;
  return v;
end $$;

-- Celular. Brasil: DDD da tabela ddd, depois 9 e mais 8 dígitos; grava +55DDDNÚMERO.
-- Outro país: regra do padrão E.164 da UIT. Só dígitos; número nacional com 4 dígitos ou mais;
-- DDI mais número com até 15 dígitos. Número com + ou 00 na frente vem com o DDI, que tem de ser o do país.
create or replace function multiplica.norm_celular(p_pais text, p_numero text)
returns text language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  pa pais;
  d text := digitos(p_numero);
begin
  select * into pa from pais where iso2 = upper(coalesce(nullif(btrim(p_pais), ''), 'BR'));
  if not found then
    perform erro('pais_invalido', 'Escolha o país do celular na lista.');
  end if;
  if d = '' then
    perform erro('celular_vazio', 'Digite o DDD e o celular.');
  end if;
  if pa.iso2 = 'BR' then
    d := ltrim(d, '0');
    if length(d) = 13 and left(d, 2) = '55' then
      d := substr(d, 3);
    end if;
    if length(d) = 10 and substr(d, 3, 1) between '2' and '5' then
      perform erro('celular_fixo', 'Este número é de telefone fixo. Digite um celular: DDD, 9 e mais 8 números.');
    end if;
    if length(d) = 10 then
      perform erro('celular_sem_nove', 'Falta o 9 do celular. Digite o DDD, o 9 e mais 8 números.');
    end if;
    if length(d) <> 11 then
      perform erro('celular_tamanho', 'Digite o DDD e o celular: 11 números, por exemplo (11) 91234-5678.');
    end if;
    if not exists (select 1 from ddd where ddd.ddd = left(d, 2)) then
      perform erro('ddd_invalido', 'O DDD ' || left(d, 2) || ' não existe. Confira o código da sua cidade.');
    end if;
    if substr(d, 3, 1) <> '9' then
      perform erro('celular_fixo', 'Celular no Brasil começa com 9 depois do DDD.');
    end if;
    return '+55' || d;
  end if;
  if p_numero ~ '[^0-9 ().+/-]' then
    perform erro('celular_so_digitos', 'Digite só os números do celular.');
  end if;
  if btrim(p_numero) ~ '^(\+|00)' then
    d := regexp_replace(d, '^00', '');
    if left(d, length(pa.ddi)) <> pa.ddi then
      perform erro('celular_ddi_diferente', format('O número começa com outro código de país. O código de %s é +%s.',
                   pa.nome, pa.ddi));
    end if;
    d := substr(d, length(pa.ddi) + 1);
  end if;
  if length(d) < 4 or length(pa.ddi) + length(d) > 15 then
    perform erro('celular_tamanho_pais', format('Para %s, digite o número sem o código +%s: de 4 a %s dígitos.',
                 pa.nome, pa.ddi, 15 - length(pa.ddi)));
  end if;
  return '+' || pa.ddi || d;
end $$;

-- E-mail: minúsculo, 1 arroba, domínio com ponto, até 120 caracteres. Vazio vira nulo.
create or replace function multiplica.norm_email(p text)
returns text language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  v text := lower(btrim(coalesce(p, '')));
begin
  if v = '' then
    return null;
  end if;
  if length(v) > 120 then
    perform erro('email_tamanho', 'O e-mail tem até 120 caracteres.');
  end if;
  if v !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' then
    perform erro('email_invalido', 'E-mail incompleto. Confira o @ e o domínio, por exemplo maria@gmail.com.');
  end if;
  return v;
end $$;

-- CPF: 11 dígitos, 2 verificadores, recusa repetidos. Vazio vira nulo. Devolve só os dígitos.
create or replace function multiplica.norm_cpf(p text)
returns text language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  d text := digitos(p);
  s int;
  r int;
begin
  if d = '' then
    return null;
  end if;
  if length(d) <> 11 then
    perform erro('cpf_tamanho', 'O CPF tem 11 números. Você digitou ' || length(d) || '.');
  end if;
  if d ~ '^(\d)\1{10}$' then
    perform erro('cpf_invalido', 'CPF inválido.');
  end if;
  for k in 9 .. 10 loop
    s := 0;
    for i in 1 .. k loop
      s := s + substr(d, i, 1)::int * (k + 2 - i);
    end loop;
    r := (s * 10) % 11;
    if r = 10 then r := 0; end if;
    if r <> substr(d, k + 1, 1)::int then
      perform erro('cpf_invalido', 'CPF inválido: os dígitos finais não conferem.');
    end if;
  end loop;
  return d;
end $$;

-- CPF guardado: cifrado com pgcrypto e com hash HMAC para a unicidade. A chave vem do Vault (multiplica_cpf).
create or replace function multiplica.cpf_proteger(p text, out cifrado bytea, out hash text)
language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
declare
  d text := norm_cpf(p);
  k text;
begin
  if d is null then
    return;
  end if;
  select s.decrypted_secret into k from vault.decrypted_secrets s where s.name = 'multiplica_cpf';
  if k is null or k = '' then
    perform erro('chave_cpf_ausente', 'O CPF não pode ser gravado agora. A chave de proteção não está configurada.');
  end if;
  cifrado := extensions.pgp_sym_encrypt(d, k);
  hash := encode(extensions.hmac(d, k, 'sha256'), 'hex');
end $$;

-- CEP: 8 dígitos. Vazio vira nulo.
create or replace function multiplica.norm_cep(p text)
returns text language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  d text := digitos(p);
begin
  if d = '' then
    return null;
  end if;
  if length(d) <> 8 or d = '00000000' then
    perform erro('cep_invalido', 'O CEP tem 8 números.');
  end if;
  return d;
end $$;

-- Rede social: aceita @, usuário ou link da própria rede. Tira prefixo e parâmetros, aplica minúsculo,
-- confere o padrão e devolve o identificador e o link. Recusa link de outra rede.
create or replace function multiplica.norm_rede(p_rede text, p_entrada text)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  r rede_social;
  v text := btrim(coalesce(p_entrada, ''));
  m text[];
  host text;
begin
  select * into r from rede_social where chave = lower(btrim(coalesce(p_rede, ''))) and ativa;
  if not found then
    perform erro('rede_invalida', 'Escolha a rede social na lista.');
  end if;
  if v = '' then
    perform erro('rede_vazia', 'Preencha a conta da rede social.');
  end if;
  m := regexp_match(v, r.url_regex, 'i');
  if m is not null then
    if r.chave = 'facebook' and m[1] is not null then
      v := 'id:' || m[1];
    else
      v := coalesce(m[1], m[2]);
    end if;
  elsif v ~* '^https?://' or v ~* '^(www\.)?([a-z0-9-]+\.)+[a-z]{2,}/' then
    host := lower(substring(v from '^(?:[A-Za-z]+://)?([^/?#]+)'));
    if exists (select 1 from unnest(r.dominios) dm where host = dm or host like '%.' || dm) then
      perform erro('rede_link_formato', format('Cole o link do perfil no formato %s.', replace(r.url_modelo, '{id}', 'usuario')));
    end if;
    perform erro('rede_link_outra', format('O link não é do %s. Confira a rede escolhida.', r.nome));
  end if;
  v := regexp_replace(v, '^@', '');
  if v not like 'id:%' then
    v := regexp_replace(v, '[/?#].*$', '');
  end if;
  if r.minusculo then
    v := lower(v);
  end if;
  if v !~ r.padrao then
    perform erro('rede_formato', r.regra_texto);
  end if;
  return jsonb_build_object(
    'rede', r.chave,
    'identificador', v,
    'exibir', case when v like 'id:%' then v else r.prefixo || v end,
    'link', case when v like 'id:%' then 'https://www.facebook.com/profile.php?id=' || substr(v, 4)
                 else replace(r.url_modelo, '{id}', v) end);
end $$;

-- Slug: a-z, 0-9 e hífen, de 3 a 40, começa e termina com letra ou número, sem hífen duplo, fora da lista reservada.
create or replace function multiplica.norm_slug(p text)
returns text language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  v text := lower(btrim(coalesce(p, '')));
begin
  if v !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or v like '%--%' then
    perform erro('slug_invalido', 'Use de 3 a 40 letras sem acento, números ou hífen, sem espaço. Comece e termine com letra ou número.');
  end if;
  if exists (select 1 from palavra_reservada where palavra = v) then
    perform erro('slug_reservado', 'Este endereço é reservado. Escolha outro.');
  end if;
  return v;
end $$;

-- Base do slug a partir do nome: "Paula de Souza" vira "paula-de-souza". Até 34 caracteres, cortado na palavra.
create or replace function multiplica.slug_de_nome(p text)
returns text language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  v text := btrim(regexp_replace(sem_acento(p), '[^a-z0-9]+', '-', 'g'), '-');
begin
  if length(v) > 34 then
    v := left(v, 35);
    v := case when v like '%-%' then regexp_replace(v, '-[^-]*$', '') else left(v, 34) end;
  end if;
  if length(v) < 3 then
    v := btrim('pessoa-' || v, '-');
  end if;
  return v;
end $$;

-- Primeiro slug livre a partir de uma base: base, base-2, base-3...
create or replace function multiplica.slug_disponivel(p_base text)
returns text language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
declare
  n int;
  c text;
begin
  if not exists (select 1 from link where slug = p_base)
     and not exists (select 1 from palavra_reservada where palavra = p_base) then
    return p_base;
  end if;
  select coalesce(max(substring(slug from '-([0-9]+)$')::int), 1) into n
    from link where slug like p_base || '-%' and slug ~ ('^' || p_base || '-[0-9]+$');
  loop
    n := n + 1;
    c := p_base || '-' || n;
    exit when not exists (select 1 from link where slug = c)
          and not exists (select 1 from palavra_reservada where palavra = c);
  end loop;
  return c;
end $$;

create index link_slug_padrao_idx on multiplica.link (slug text_pattern_ops);

-- ---------- gatilhos de formato ----------

create or replace function multiplica.pessoa_formato()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  -- Pessoa anonimizada a pedido do titular: fica o nome fixo e o município, sem outro dado.
  if new.removido_em is not null and new.celular_e164 is null then
    new.nome := 'Pessoa removida';
    new.nome_busca := sem_acento(new.nome);
    return new;
  end if;
  new.nome := norm_nome(new.nome);
  new.nome_busca := sem_acento(new.nome);
  new.pais_iso2 := upper(coalesce(new.pais_iso2, 'BR'));
  new.celular_e164 := norm_celular(new.pais_iso2, new.celular_e164);
  new.email := norm_email(new.email);
  new.cep := norm_cep(new.cep);
  new.numero := nullif(btrim(coalesce(new.numero, '')), '');
  if new.numero is not null and new.numero !~ '^[0-9]{1,6}$' then
    perform erro('numero_invalido', 'O número do endereço tem só dígitos. Sem número, marque a caixa "sem número".');
  end if;
  new.logradouro := nullif(regexp_replace(btrim(coalesce(new.logradouro, '')), '\s+', ' ', 'g'), '');
  new.bairro := nullif(regexp_replace(btrim(coalesce(new.bairro, '')), '\s+', ' ', 'g'), '');
  new.complemento := nullif(regexp_replace(btrim(coalesce(new.complemento, '')), '\s+', ' ', 'g'), '');
  if length(new.complemento) > 40 then
    perform erro('complemento_tamanho', 'O complemento tem até 40 caracteres.');
  end if;
  new.titulo_eleitor := nullif(digitos(new.titulo_eleitor), '');
  new.zona := nullif(digitos(new.zona), '');
  new.secao := nullif(digitos(new.secao), '');
  select m.uf into new.uf from municipio m where m.cod_ibge = new.municipio_cod;
  if new.uf is null then
    perform erro('municipio_invalido', 'Escolha a cidade na lista.');
  end if;
  if new.nascimento is not null then
    if new.nascimento > (current_date - interval '16 years')::date then
      perform erro('menor_de_16', 'O cadastro é só para quem tem 16 anos ou mais.');
    end if;
    if new.nascimento < date '1900-01-01' then
      perform erro('nascimento_invalido', 'Confira a data de nascimento.');
    end if;
  end if;
  return new;
end $$;

create trigger pessoa_formato
  before insert or update of nome, pais_iso2, celular_e164, email, cep, numero, logradouro, bairro, complemento,
                             titulo_eleitor, zona, secao, municipio_cod, nascimento
  on multiplica.pessoa for each row execute function multiplica.pessoa_formato();

create or replace function multiplica.pessoa_rede_formato()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  new.rede := lower(btrim(new.rede));
  new.identificador := norm_rede(new.rede, new.identificador) ->> 'identificador';
  select p.campanha_id into new.campanha_id from pessoa p where p.id = new.pessoa_id;
  return new;
end $$;

create trigger pessoa_rede_formato before insert or update on multiplica.pessoa_rede
  for each row execute function multiplica.pessoa_rede_formato();

create or replace function multiplica.slug_formato()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  new.slug := norm_slug(new.slug);
  return new;
end $$;

create trigger link_slug_formato before insert or update of slug on multiplica.link
  for each row execute function multiplica.slug_formato();
create trigger campanha_slug_formato before insert or update of slug on multiplica.campanha
  for each row execute function multiplica.slug_formato();
create trigger organizacao_slug_formato before insert or update of slug on multiplica.organizacao
  for each row execute function multiplica.slug_formato();
