-- Migração 90 (onda B23), de acréscimo. "Esqueci a senha": estranho não gasta as tentativas de quem pediu o código.
-- Defeito: qualquer origem gastava as 5 tentativas de um código aberto, e o dono tinha de pedir outro.
-- 1. O código guarda o resumo da origem que o pediu. Ela tem 5 tentativas, como antes.
-- 2. As outras origens têm 3 tentativas cada uma e 5 no total. Esgotou: nem o código certo passa por ali.
-- Conta do risco: no máximo 5 + 5 = 10 tentativas contra 1 código de 1 milhão, o dobro das 5 de antes. O código segue valendo 15 minutos.
-- A resposta da tela é a mesma em todos os casos.

alter table multiplica.senha_codigo
  add column origem_hash text check (origem_hash ~ '^[0-9a-f]{64}$'),
  add column tentativas_de_fora jsonb not null default '{}' check (jsonb_typeof(tentativas_de_fora) = 'object');  -- origem -> quantas errou

CREATE OR REPLACE FUNCTION multiplica.senha_codigo_pedir(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  inicio timestamptz := clock_timestamp();
  h text := origem_hash();
  co conta;
  b bytea := extensions.gen_random_bytes(6);
  codigo text;
  resumo text;
  v_situacao text;
  v_trava timestamptz;
  v_cabe boolean;
  v_nova boolean;
begin
  if not limite('senha_codigo_pedir', 10) then
    return falha_muitas();
  end if;
  if chave_repetida(h) then
    return jsonb_build_object('ok', true);
  end if;
  if not email_ligado() then
    perform email_enviar('senha_codigo', p_email);
    return falha('email_nao_configurado', 'Peça uma senha nova a quem administra a sua equipe.');
  end if;
  -- a fila é do e-mail digitado, com ou sem conta
  perform email_travar(email_hash(p_email));
  -- 48 bits sorteados para 1 milhão de códigos: a chance de cada um é a mesma até a 8ª casa
  codigo := lpad((('x' || encode(b, 'hex'))::bit(48)::bigint % 1000000)::text, 6, '0');
  resumo := extensions.crypt(codigo, extensions.gen_salt('bf', 10));
  select * into co from conta c where c.email = lower(btrim(coalesce(p_email, ''))) and c.ativo and coalesce(c.bloqueada_ate <= now(), true);
  v_cabe := codigo_cabe_na_origem(email_hash(p_email));
  v_nova := not exists (select 1 from conta_origem x where x.conta_id = co.id and x.origem_hash = h);
  -- O tempo mínimo vem antes da trava de todos, que fica presa só 50 ms. Com e sem conta, os mesmos passos: a espera de
  -- um pedido não conta a outro se o e-mail tem conta.
  perform pg_sleep(greatest(0, 0.55 - extract(epoch from clock_timestamp() - inicio)));
  perform email_travar('total');
  v_trava := clock_timestamp();
  if co.id is not null and not v_cabe then
    v_situacao := 'recusado_origem';
  elsif co.id is not null then
    v_situacao := email_enviar('senha_codigo', co.email, codigo, null, v_nova);
    if v_situacao = 'pedido' then
      insert into senha_codigo as s (conta_id, codigo_hash, origem_hash) values (co.id, resumo, h)
      on conflict (conta_id) do update set codigo_hash = excluded.codigo_hash, origem_hash = excluded.origem_hash, tentativas = 0, tentativas_de_fora = '{}', criado_em = now(), usado_em = null;
    end if;
  end if;
  perform auditar_conta(null, 'senha_codigo_pedir', co.id, jsonb_build_object('situacao', coalesce(v_situacao, 'sem_conta')));
  perform pg_sleep(greatest(0, 0.05 - extract(epoch from clock_timestamp() - v_trava)));
  return jsonb_build_object('ok', true);
end $function$;

create or replace function multiplica.senha_codigo_usar(p_email text, p_codigo text, p_nova text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  h text := origem_hash();
  eh text := email_hash(p_email);
  s senha_codigo;
  certo boolean;
  de_casa boolean;
  gastou boolean;
  n integer;
  cod text;
  msg text;
begin
  if not limite('senha_codigo_usar', 30) then
    return falha_muitas();
  end if;
  if chave_repetida(h) then
    return falha('gravacao_repetida', 'Esta gravação já foi feita.');
  end if;
  -- a regra da senha vem antes do código: não gasta tentativa e não diz nada sobre a conta
  begin
    perform senha_validar(p_nova, p_email);
  exception when raise_exception then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    perform chave_soltar(h);
    return falha(cod, msg);
  end;
  perform email_travar(eh);
  select x.* into s from senha_codigo x join conta c on c.id = x.conta_id
   where c.email = lower(btrim(coalesce(p_email, ''))) and c.ativo and coalesce(c.bloqueada_ate <= now(), true);
  de_casa := s.origem_hash is null or s.origem_hash = h;  -- código aberto antes da migração 90 não tem origem
  gastou := case when de_casa then s.tentativas >= 5
                 else coalesce((s.tentativas_de_fora ->> h)::integer, 0) >= 3
                      or (select coalesce(sum(x.value::integer), 0) >= 5 from jsonb_each_text(s.tentativas_de_fora) x) end;
  certo := coalesce(s.codigo_hash = extensions.crypt(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g'), coalesce(s.codigo_hash, '$2a$10$MultiplicaEntrarFixo12')), false);
  if not certo or s.usado_em is not null or gastou or s.criado_em <= now() - interval '15 minutes' then
    if not gastou then
      update senha_codigo set tentativas = tentativas + de_casa::integer,
             tentativas_de_fora = case when de_casa then tentativas_de_fora
               else jsonb_set(tentativas_de_fora, array[h], to_jsonb(coalesce((tentativas_de_fora ->> h)::integer, 0) + 1)) end
       where conta_id = s.conta_id;
    end if;
    perform auditar_conta(null, 'senha_codigo_falha', s.conta_id);
    perform chave_soltar(h);
    return falha('codigo_invalido', 'O código não confere ou venceu. Confira os 6 números ou peça outro código.');
  end if;
  update senha_codigo set usado_em = now() where conta_id = s.conta_id;
  update conta set senha_hash = extensions.crypt(p_nova, extensions.gen_salt('bf', 10)), trocar_senha = false where id = s.conta_id;
  -- quem provou que lê o e-mail entra na hora, mesmo da origem que errou a senha
  delete from entrada_espera where email_hash = eh;
  update sessao set encerrada_em = now() where conta_id = s.conta_id and encerrada_em is null;
  get diagnostics n = row_count;
  perform auditar_conta(s.conta_id, 'senha_codigo_usar', s.conta_id, jsonb_build_object('sessoes_encerradas', n));
  return jsonb_build_object('ok', true);
end $$;

notify pgrst, 'reload schema';
