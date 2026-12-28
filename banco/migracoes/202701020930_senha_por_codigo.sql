-- Multiplica 77: "Esqueci a senha" por código, sem login.
-- senha_codigo_pedir manda 6 números ao e-mail da conta. senha_codigo_usar confere os números e grava a senha nova.
-- O banco guarda só o resumo do código, com sal: 1 código por conta, o último. Vale 15 minutos, 5 tentativas e 1 uso.
-- A senha antiga vale até o código ser usado. Usado o código, as sessões abertas da conta terminam.
-- A tela nunca fica sabendo se o e-mail tem conta: a resposta é a mesma, o trabalho pesado (o resumo com sal) roda sempre
-- e a resposta do pedido sai no mesmo tempo mínimo. Conta inativa ou bloqueada não recebe e responde igual.

create table multiplica.senha_codigo (
  conta_id uuid primary key references multiplica.conta (id),
  codigo_hash text not null check (codigo_hash ~ '^\$2[abxy]\$[0-9]{2}\$'),
  tentativas smallint not null default 0 check (tentativas between 0 and 5),
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);
alter table multiplica.senha_codigo enable row level security;
revoke all on multiplica.senha_codigo from public, anon, authenticated;

create or replace function multiplica.senha_codigo_pedir(p_email text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  inicio timestamptz := clock_timestamp();
  h text := origem_hash();
  co conta;
  b bytea := extensions.gen_random_bytes(6);
  codigo text;
  resumo text;
  v_situacao text;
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
  if co.id is not null then
    v_situacao := email_enviar('senha_codigo', co.email, codigo);
    if v_situacao = 'pedido' then
      insert into senha_codigo as s (conta_id, codigo_hash) values (co.id, resumo)
      on conflict (conta_id) do update set codigo_hash = excluded.codigo_hash, tentativas = 0, criado_em = now(), usado_em = null;
    end if;
  end if;
  perform auditar_conta(null, 'senha_codigo_pedir', co.id, jsonb_build_object('situacao', coalesce(v_situacao, 'sem_conta')));
  perform pg_sleep(greatest(0, 0.6 - extract(epoch from clock_timestamp() - inicio)));
  return jsonb_build_object('ok', true);
end $$;

create or replace function multiplica.senha_codigo_usar(p_email text, p_codigo text, p_nova text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  h text := origem_hash();
  eh text := email_hash(p_email);
  s senha_codigo;
  certo boolean;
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
  certo := coalesce(s.codigo_hash = extensions.crypt(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g'), coalesce(s.codigo_hash, '$2a$10$MultiplicaEntrarFixo12')), false);
  if not certo or s.usado_em is not null or s.tentativas >= 5 or s.criado_em <= now() - interval '15 minutes' then
    update senha_codigo set tentativas = least(5, tentativas + 1) where conta_id = s.conta_id;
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

revoke execute on function multiplica.senha_codigo_pedir(text),
  multiplica.senha_codigo_usar(text, text, text)
  from public;
grant execute on function multiplica.senha_codigo_pedir(text),
  multiplica.senha_codigo_usar(text, text, text)
  to anon, authenticated;

notify pgrst, 'reload schema';
