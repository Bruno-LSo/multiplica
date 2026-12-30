-- Volta da 81. O total por dia volta a contar sem trava, e a mesma origem volta a poder gastar todos os códigos de um e-mail.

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
end $function$;

drop function multiplica.codigo_cabe_na_origem(text);
alter table multiplica.email_parametro drop column origem_por_hora, drop column origem_por_dia;
delete from multiplica.tentativa where funcao like 'senha_codigo|%';

notify pgrst, 'reload schema';
