-- Migração 87 (onda B22), de acréscimo. "Esqueci a senha": pedido vindo de fora não gasta os códigos da pessoa.
-- Defeito: 2 ou mais origens juntas gastavam os 3 códigos por hora de outra conta.
-- 1. conta_origem guarda, por conta, o resumo das origens que já entraram com a senha. sessao não serve: some com 12 horas parada.
--    Nunca guarda o endereço de rede. Origem sem uso há 180 dias sai na próxima entrada da conta.
-- 2. Origem que nunca entrou na conta tem 2 limites: o dela (2 por hora e 3 por dia, codigo_cabe_na_origem) e um teto por conta,
--    de todas as origens novas juntas (6 por dia, email_parametro.origem_nova_por_dia). Não conta no limite da pessoa.
-- 3. Origem conhecida segue com 3 por hora e 6 por dia, sem contar os pedidos de fora. O total de 80 e-mails por dia não muda.
-- A resposta da tela é a mesma em todos os casos.

create table multiplica.conta_origem (
  conta_id uuid not null references multiplica.conta (id) on delete cascade,
  origem_hash text not null check (origem_hash ~ '^[0-9a-f]{64}$'),
  vista_em timestamptz not null default now(),
  primary key (conta_id, origem_hash)
);
alter table multiplica.conta_origem enable row level security;
revoke all on multiplica.conta_origem from public, anon, authenticated;
insert into multiplica.conta_origem (conta_id, origem_hash, vista_em)
select s.conta_id, s.origem_hash, max(s.criada_em) from multiplica.sessao s where s.origem_hash is not null group by 1, 2;

create function multiplica.origem_entrou()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  insert into conta_origem as x (conta_id, origem_hash) values (new.conta_id, new.origem_hash)
  on conflict (conta_id, origem_hash) do update set vista_em = now();
  delete from conta_origem where conta_id = new.conta_id and vista_em < now() - interval '180 days';
  return null;
end $$;
create trigger sessao_origem after insert on multiplica.sessao
  for each row when (new.origem_hash is not null) execute function multiplica.origem_entrou();

alter table multiplica.email_parametro add column origem_nova_por_dia integer not null default 6 check (origem_nova_por_dia > 0);
alter table multiplica.email_envio add column origem_nova boolean not null default false;  -- pedido de código vindo de origem que nunca entrou na conta

drop function multiplica.email_enviar(text, text, text, text);
CREATE FUNCTION multiplica.email_enviar(p_tipo text, p_para text, p_codigo text DEFAULT NULL::text, p_acesso text DEFAULT NULL::text, p_origem_nova boolean DEFAULT false)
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
  elsif (select case when p_origem_nova then count(*) >= p.origem_nova_por_dia
                     else count(*) filter (where e.quando > now() - interval '1 hour') >= p.por_hora or count(*) >= p.por_dia end
           from email_envio e where e.situacao = 'pedido' and e.para_hash = h and e.origem_nova = p_origem_nova and e.quando > now() - interval '1 day')
     or (select count(*) >= p.total_dia from email_envio e where e.situacao = 'pedido' and e.quando > now() - interval '1 day') then
    v_situacao := 'recusado_limite';
  else
    begin
      m := email_modelo(p_tipo, p_codigo, p.site, p_acesso);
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
  insert into email_envio (envio, tipo, para_hash, situacao, pedido_net, motivo, origem_nova)
  values (gen_random_uuid(), p_tipo, h, v_situacao, v_pedido, v_motivo, p_origem_nova);
  return v_situacao;
exception when others then
  raise warning 'multiplica.email_enviar: sem registro, código %', sqlstate;
  return 'falhou';
end $function$;

revoke execute on function multiplica.email_enviar(text, text, text, text, boolean), multiplica.origem_entrou() from public, anon, authenticated;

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
      insert into senha_codigo as s (conta_id, codigo_hash) values (co.id, resumo)
      on conflict (conta_id) do update set codigo_hash = excluded.codigo_hash, tentativas = 0, criado_em = now(), usado_em = null;
    end if;
  end if;
  perform auditar_conta(null, 'senha_codigo_pedir', co.id, jsonb_build_object('situacao', coalesce(v_situacao, 'sem_conta')));
  perform pg_sleep(greatest(0, 0.05 - extract(epoch from clock_timestamp() - v_trava)));
  return jsonb_build_object('ok', true);
end $function$;

notify pgrst, 'reload schema';
