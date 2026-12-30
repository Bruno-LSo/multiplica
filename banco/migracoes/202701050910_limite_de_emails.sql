-- Migração 81 (onda B17), de acréscimo. 2 limites do e-mail.
-- 1. O total por dia não passa com pedidos simultâneos: email_enviar conta e registra com 1 trava de todos.
-- 2. "Esqueci a senha": quem sabe o e-mail de outra pessoa não gasta sozinho os códigos dela. Cada origem (a mesma de
--    limite()) pede até 2 códigos por hora e 3 por dia para o mesmo e-mail; a pessoa segue com 3 por hora e 6 por dia.
--    A resposta é a mesma, com e sem conta, dentro e fora do limite. A contagem fica em tentativa, que se apaga em 1 dia.

alter table multiplica.email_parametro
  add column origem_por_hora integer not null default 2 check (origem_por_hora > 0),
  add column origem_por_dia integer not null default 3 check (origem_por_dia > 0);

-- A fila do e-mail já está presa por email_travar: 2 pedidos da mesma origem não contam ao mesmo tempo.
create function multiplica.codigo_cabe_na_origem(p_para_hash text)
returns boolean language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
declare
  o text := origem_hash();
  f text := 'senha_codigo|' || p_para_hash;
  cabe boolean;
begin
  select coalesce(sum(t.quantas) filter (where t.janela > now() - interval '1 hour'), 0) < p.origem_por_hora
         and coalesce(sum(t.quantas), 0) < p.origem_por_dia into cabe
    from email_parametro p
    left join tentativa t on t.origem_hash = o and t.funcao = f and t.janela > now() - interval '1 day'
   group by p.origem_por_hora, p.origem_por_dia;
  if cabe then
    insert into tentativa (origem_hash, funcao, janela) values (o, f, date_trunc('minute', now()))
    on conflict (origem_hash, funcao, janela) do update set quantas = tentativa.quantas + 1;
  end if;
  return cabe;
end $$;
revoke execute on function multiplica.codigo_cabe_na_origem(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION multiplica.email_enviar(p_tipo text, p_para text, p_codigo text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  p email_parametro;
  h text := email_hash(p_para);
  m record;
  v_situacao text;
  v_pedido bigint;
  v_motivo text;
begin
  perform email_travar(h);
  -- a contagem do dia é de todos: 1 envio por vez, até o fim da transação. Sempre depois da trava do destinatário
  perform email_travar('total');
  select * into p from email_parametro;
  if not email_ligado() then
    v_situacao := 'nao_configurado';
  elsif (select count(*) filter (where e.quando > now() - interval '1 hour') >= p.por_hora or count(*) >= p.por_dia
           from email_envio e where e.situacao = 'pedido' and e.para_hash = h and e.quando > now() - interval '1 day')
     or (select count(*) >= p.total_dia from email_envio e where e.situacao = 'pedido' and e.quando > now() - interval '1 day') then
    v_situacao := 'recusado_limite';
  else
    begin
      m := email_modelo(p_tipo, p_codigo, p.site);
      select net.http_post(
          url := p.envio_url,
          headers := jsonb_build_object('Authorization', 'Bearer ' || s.decrypted_secret, 'Content-Type', 'application/json', 'User-Agent', 'multiplique-ai/1.0'),
          body := jsonb_build_object('from', p.remetente, 'to', jsonb_build_array(lower(btrim(p_para))), 'subject', m.assunto, 'text', m.texto, 'html', m.html),
          timeout_milliseconds := 10000)
        into v_pedido from vault.decrypted_secrets s where s.name = 'multiplica_resend_envio';
      v_situacao := 'pedido';
    exception when others then
      -- só o código: o texto do erro poderia citar o pedido
      v_situacao := 'falhou';
      v_motivo := sqlstate;
      raise warning 'multiplica.email_enviar: % falhou com o código %', p_tipo, sqlstate;
    end;
  end if;
  insert into email_envio (envio, tipo, para_hash, situacao, pedido_net, motivo)
  values (gen_random_uuid(), p_tipo, h, v_situacao, v_pedido, v_motivo);
  return v_situacao;
exception when others then
  raise warning 'multiplica.email_enviar: sem registro, código %', sqlstate;
  return 'falhou';
end $function$;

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
  -- O tempo mínimo vem antes da trava de todos, que fica presa só 50 ms. Com e sem conta, os mesmos passos: a espera de
  -- um pedido não conta a outro se o e-mail tem conta.
  perform pg_sleep(greatest(0, 0.55 - extract(epoch from clock_timestamp() - inicio)));
  perform email_travar('total');
  v_trava := clock_timestamp();
  if co.id is not null and not v_cabe then
    v_situacao := 'recusado_origem';
  elsif co.id is not null then
    v_situacao := email_enviar('senha_codigo', co.email, codigo);
    if v_situacao = 'pedido' then
      insert into senha_codigo as s (conta_id, codigo_hash) values (co.id, resumo)
      on conflict (conta_id) do update set codigo_hash = excluded.codigo_hash, tentativas = 0, criado_em = now(), usado_em = null;
    end if;
  end if;
  perform auditar_conta(null, 'senha_codigo_pedir', co.id, jsonb_build_object('situacao', coalesce(v_situacao, 'sem_conta')));
  perform pg_sleep(greatest(0, 0.05 - extract(epoch from clock_timestamp() - v_trava)));
  return jsonb_build_object('ok', true);
end $function$;

notify pgrst, 'reload schema';
