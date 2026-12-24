-- Multiplica 44: origem que o cliente não escolhe, espera por origem na senha errada e sessão vencida apagada.
-- 1. Origem: vale o cf-connecting-ip, que a Cloudflare grava com o endereço de quem ligou. O 1º item de x-forwarded-for
--    deixa de valer: a Cloudflare mantém o que o cliente mandou e acrescenta o endereço real no fim. Sem cf-connecting-ip,
--    vale o último item. IPv6 conta por rede /64, porque 1 cliente tem a /64 inteira. IPv4 mantém o hash de antes.
-- 2. Senha errada: 15 minutos por conta deixavam qualquer um trancar o dono do lado de fora. Agora a espera é do par
--    origem e e-mail: do 5º erro seguido em diante, 1, 2, 4, 8 e até 15 minutos. Outra origem entra normalmente.
--    E-mail que não existe responde e espera igual. conta.falhas e conta.bloqueada_ate ficam sem uso.
-- 3. Sessão sem uso há mais de 12 horas não vale mais (vencida, encerrada ou parada). Cada entrada apaga até 1.000.

create table multiplica.entrada_espera (
  origem_hash text not null check (origem_hash ~ '^[0-9a-f]{64}$'),
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  falhas integer not null default 1 check (falhas > 0),
  ate timestamptz,
  quando timestamptz not null default now(),
  primary key (origem_hash, email_hash)
);
create index entrada_espera_email_idx on multiplica.entrada_espera (email_hash);
create index entrada_espera_quando_idx on multiplica.entrada_espera (quando);
alter table multiplica.entrada_espera enable row level security;
revoke all on multiplica.entrada_espera from public, anon, authenticated;
create index sessao_usada_idx on multiplica.sessao (usada_em);

create or replace function multiplica.email_hash(p_email text)
returns text language sql immutable
set search_path = pg_catalog
as $$ select encode(extensions.digest('multiplica|email|' || lower(btrim(coalesce(p_email, ''))), 'sha256'), 'hex') $$;

-- Soma 1 erro ao par origem e e-mail e devolve até quando ele espera. 1 dia sem erro zera a conta.
create or replace function multiplica.entrada_errou(p_origem text, p_email_hash text)
returns timestamptz language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
declare
  n integer;
  fim timestamptz;
begin
  insert into entrada_espera as e (origem_hash, email_hash) values (p_origem, p_email_hash)
  on conflict (origem_hash, email_hash) do update
     set falhas = case when e.quando < now() - interval '1 day' then 1 else e.falhas + 1 end, quando = now()
  returning e.falhas into n;
  if n >= 5 then
    fim := now() + least(15, power(2, least(n - 5, 4))) * interval '1 minute';
  end if;
  update entrada_espera set ate = fim where origem_hash = p_origem and email_hash = p_email_hash;
  if random() < 0.01 then
    delete from entrada_espera where quando < now() - interval '1 day';
  end if;
  return fim;
end $$;

CREATE OR REPLACE FUNCTION multiplica.senha_nova_gravar(p_conta uuid, p_por uuid, p_membro uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid, p_organizacao uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  s text := senha_inicial();
begin
  update conta set senha_hash = extensions.crypt(s, extensions.gen_salt('bf', 10)), trocar_senha = true
   where id = p_conta;
  -- Quem recebe a senha nova entra na hora, mesmo da origem que errou.
  delete from entrada_espera where email_hash = (select email_hash(c.email) from conta c where c.id = p_conta);
  update sessao set encerrada_em = now() where conta_id = p_conta and encerrada_em is null;
  perform auditar_conta(p_por, 'senha_nova', p_conta, '{}', p_membro, p_campanha, p_organizacao);
  return s;
end $function$;

create or replace function multiplica.origem_hash()
returns text language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  h jsonb;
  ip text;
  r inet;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  ip := coalesce(nullif(btrim(h ->> 'cf-connecting-ip'), ''),
                 nullif(btrim(regexp_replace(h ->> 'x-forwarded-for', '^.*,', '')), ''),
                 'sem-origem');
  begin
    r := ip::inet;
    if family(r) = 6 then
      ip := network(set_masklen(r, 64))::text;
    end if;
  exception when others then
    null;
  end;
  return encode(extensions.digest('multiplica|' || ip, 'sha256'), 'hex');
end $$;

create or replace function multiplica.entrar(p_email text, p_senha text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  e text := lower(btrim(coalesce(p_email, '')));
  eh text := email_hash(p_email);
  h text := origem_hash();
  co conta;
  certo boolean;
  tok text;
  fim timestamptz;
  recusa jsonb := falha('entrada_recusada',
    'E-mail ou senha não conferem. Depois de 5 erros, espere 1 minuto. A espera dobra a cada erro, até 15 minutos.');
begin
  if not limite('entrar', 30) then
    return falha_muitas();
  end if;
  select * into co from conta where email = e;
  -- A conta do hash roda sempre: o tempo da resposta não diz se o e-mail existe nem se há espera.
  certo := coalesce(co.senha_hash = extensions.crypt(coalesce(p_senha, ''), coalesce(co.senha_hash, '$2a$10$MultiplicaEntrarFixo12')), false);
  select w.ate into fim from entrada_espera w where w.origem_hash = h and w.email_hash = eh;
  if fim > now() then
    perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo', 'bloqueada'));
    return recusa || jsonb_build_object('espere_segundos', ceil(extract(epoch from fim - now()))::int);
  end if;
  if not certo or not co.ativo then
    fim := entrada_errou(h, eh);
    if fim is not null and co.id is not null then
      perform auditar_conta(co.id, 'conta_bloqueio', co.id, jsonb_build_object('ate', fim, 'so_esta_origem', true));
    else
      perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo',
        case when co.id is null then 'sem_conta' when not co.ativo then 'conta_inativa' else 'senha' end));
    end if;
    return recusa || case when fim is null then '{}' else jsonb_build_object('espere_segundos', ceil(extract(epoch from fim - now()))::int) end;
  end if;

  delete from entrada_espera where origem_hash = h and email_hash = eh;
  delete from sessao where token_hash in (select s.token_hash from sessao s where s.usada_em < now() - interval '12 hours' limit 1000);
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into sessao (token_hash, conta_id, expira_em, origem_hash)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), co.id, now() + interval '7 days', h);
  update conta set ultimo_acesso = now() where id = co.id;
  perform auditar_conta(co.id, 'entrar', co.id);
  return jsonb_build_object('ok', true, 'token', tok, 'expira_em', now() + interval '7 days',
                            'trocar_senha', co.trocar_senha, 'nome', nome_mostrar(co.nome, co.nome_exibicao),
                            'plataforma', exists (select 1 from plataforma_admin where conta_id = co.id));
end $$;

revoke execute on function multiplica.email_hash(text),
  multiplica.entrada_errou(text, text)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
